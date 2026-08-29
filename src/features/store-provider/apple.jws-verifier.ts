/**
 * Apple JWS Verifier — Signed Payload Integrity Layer
 *
 * Apple'ın App Store Server API + Server Notifications V2 tarafından gönderilen
 * signed payload'ları imza zinciri doğrulamasıyla decode eder.
 *
 * Kullanıldığı yerler:
 *   • apple.adapter.ts::validatePurchase        (signedTransactionInfo)
 *   • subscription.service.ts::processAppleWebhook (signedPayload + signedTransactionInfo + signedRenewalInfo)
 *
 * Neden gerek var:
 *   • Apple spec'i her signed payload'un x5c cert chain + Apple Root CA karşı
 *     doğrulanmasını gerekli kılıyor (Apple Developer Docs — Receiving App Store Server Notifications V2).
 *   • Doğru doğrulama = doğru transactionId, doğru productId, doğru environment → doğru kullanıcı kredilendirme.
 *   • Doğrulama eksikse gerçek kullanıcıların satın almaları yanlış işlenebilir (iOS client flow OK ama
 *     backend bağımsız bir doğrulama ihtiyacı var).
 *
 * Apple Root CA sertifikaları:
 *   secrets/apple-root-ca/AppleRootCA-G2.cer  (RSA root)
 *   secrets/apple-root-ca/AppleRootCA-G3.cer  (ECC root — StoreKit 2 için kullanılan)
 *   Kaynak: https://www.apple.com/certificateauthority/
 */
import fs from 'fs';
import path from 'path';
import {
  SignedDataVerifier,
  Environment,
  JWSTransactionDecodedPayload,
  JWSRenewalInfoDecodedPayload,
  ResponseBodyV2DecodedPayload,
  VerificationException,
} from '@apple/app-store-server-library';
import logger from '../../core/config/logger';

const BUNDLE_ID = 'com.pcs.cryptohighway';
const ROOT_CA_DIR = path.resolve(__dirname, '../../../secrets/apple-root-ca');
const ROOT_CA_FILES = ['AppleRootCA-G3.cer', 'AppleRootCA-G2.cer'] as const;

function loadRootCertificates(): Buffer[] {
  const certs: Buffer[] = [];
  for (const file of ROOT_CA_FILES) {
    const fullPath = path.join(ROOT_CA_DIR, file);
    if (fs.existsSync(fullPath)) {
      certs.push(fs.readFileSync(fullPath));
    } else {
      logger.warn(`[apple-jws] Apple Root CA dosyası bulunamadı: ${fullPath}`);
    }
  }
  if (certs.length === 0) {
    throw new Error(
      `Apple Root CA sertifikası yok (${ROOT_CA_DIR}). JWS doğrulaması başlatılamaz.`,
    );
  }
  return certs;
}

/**
 * 🔴 G-3 · `APPLE_APP_ID` KATI AYRIŞTIRILIR — `NaN` SESSİZCE GEÇİYORDU
 * (2026-08-30).
 *
 * ═══ RAPORUN İDDİASI TERSİNE ÇIKTI (ağırlık 2) ═══════════════════════════
 * Rapor 08 §4 bunu *"production'da **fail-open** imza parametresi"* diye
 * yazıyordu. **Yanlış.** Apple kütüphanesi kendi kurucusunda **fail-CLOSED**:
 *   `if (environment === PRODUCTION && appAppleId === undefined) throw`
 * Yani değer YOKSA imza baypas edilmez — doğrulayıcı hiç kurulmaz ve TÜM
 * bildirimler düşer. Eski kodumuz yalnız `logger.warn` basıp devam ediyordu;
 * hata bir adım sonra, başka bir cümleyle çıkıyordu.
 *
 * ═══ VE ASIL DELİK BAŞKAYDI: `NaN` ══════════════════════════════════════
 * `parseInt('abc', 10)` → **`NaN`**. Kütüphanenin koruması yalnız
 * `=== undefined` bakıyor ⇒ **`NaN` o kapıdan GEÇER**. Sonra doğrulamada:
 *   `this.appAppleId !== appAppleId`  ⇒  `NaN !== <her şey>` **daima true**
 * ⇒ her bildirim `INVALID_APP_IDENTIFIER` ile reddedilir. Yani bozuk bir env
 * değeri, hatayı **sebebinden çok uzakta** ve Apple'ı suçlar gibi gösterir.
 *
 * ⚠ Ve sağlık probu bunu göremezdi: `!process.env.APPLE_APP_ID` yalnız
 * **varlığa** bakıyor, bozuk değer truthy'dir ⇒ prob "tamam" der
 * ([[feedback_vakum_basari]]: kontrolün şekli, kontrol ettiğini sandığın
 * şeyle aynı olmayabilir). O yarı da bu turda kapatıldı.
 *
 * ⚠ BUGÜN NO-OP: prod `APPLE_IAP=sandbox` ve değer DOLU (ölçüldü, salt-okur).
 * Bu kapı **açılış günü** için var — bayrak `production`a döndüğü an.
 */
function appAppleIdCoz(environment: Environment): number | undefined {
  const ham = process.env.APPLE_APP_ID;

  if (!ham || ham.trim() === '') {
    if (environment === Environment.PRODUCTION) {
      throw new Error(
        '[apple-jws] APPLE_APP_ID tanımlı değil — production JWS doğrulaması KURULAMAZ ' +
          '(Apple kütüphanesi bunu zorunlu tutar). App Store Server Notification ' +
          'doğrulaması düşer: abonelik yenileme/iade/grace olayları İŞLENMEZ.',
      );
    }
    return undefined; // sandbox'ta Apple istemiyor — eksiklik bulgu DEĞİL.
  }

  // KATI: yalnız pozitif tam sayı. `parseInt` "6501234567abc"i sessizce
  // kabul ederdi; Apple app id'si tamamen sayısaldır.
  if (!/^\d+$/.test(ham.trim())) {
    throw new Error(
      `[apple-jws] APPLE_APP_ID sayısal değil (uzunluk ${ham.trim().length}) — ` +
        'değer basılmadı. `NaN` Apple kütüphanesinin `undefined` kontrolünden GEÇER ' +
        've sonra HER bildirimi INVALID_APP_IDENTIFIER ile reddettirir.',
    );
  }

  const sayi = Number(ham.trim());
  if (!Number.isSafeInteger(sayi) || sayi <= 0) {
    throw new Error(
      `[apple-jws] APPLE_APP_ID geçerli bir kimlik değil (uzunluk ${ham.trim().length}) — değer basılmadı.`,
    );
  }
  return sayi;
}

let verifierInstance: SignedDataVerifier | null = null;

function getVerifier(): SignedDataVerifier {
  if (verifierInstance) return verifierInstance;

  const rootCerts = loadRootCertificates();
  const environment =
    process.env.APPLE_IAP === 'sandbox' ? Environment.SANDBOX : Environment.PRODUCTION;

  const appAppleId = appAppleIdCoz(environment);

  // ─── enableOnlineChecks = false — BİLİNÇLİ TAKAS, YAZIYA GEÇTİ (2026-08-23)
  //
  // Bu bayrak sertifika İPTAL (revocation / OCSP) kontrolünü açar. Kapalı
  // bırakıldı ve iki yanı da burada duruyor ki bir sonraki denetim onu
  // "unutulmuş" sanıp sessizce değiştirmesin:
  //
  //   KAPALI (bugün) — imza zinciri ve Apple Root CA doğrulaması TAM yapılır;
  //     yalnız "bu sertifika sonradan iptal edildi mi" sorusu Apple'ın OCSP
  //     ucuna SORULMAZ. Kazanç: doğrulama tamamen yerel ve deterministik.
  //     Webhook'lar Apple'ın kendi zaman penceresinde yanıt bekler; her
  //     doğrulamaya bir dış ağ çağrısı eklemek, o çağrı yavaşladığında ya da
  //     düştüğünde ÖDEMENİN İŞLENEMEMESİ demektir — yani bir kullanılabilirlik
  //     arızasını bir gelir arızasına çevirir.
  //
  //   AÇIK olsaydı — iptal edilmiş bir ara sertifikayla üretilmiş imza
  //     reddedilirdi. Bu senaryo Apple'ın kendi zincirinin tehlikeye girmesini
  //     gerektirir; gerçekleşirse Apple kök/ara sertifikaları döndürür ve
  //     `secrets/apple-root-ca/` güncellenir — yani asıl savunma ORADADIR.
  //
  // ⚠ DEĞİŞTİRİLECEKSE: `true` yapmak tek satırlık bir iş DEĞİL — dış çağrı
  // hatası ödeme yolunu kesmesin diye zaman aşımı + geri düşme davranışı
  // birlikte tasarlanmalıdır. Nöbet: tests/store-provider/apple-jws-butunlugu.test.ts
  verifierInstance = new SignedDataVerifier(
    rootCerts,
    /* enableOnlineChecks */ false,
    environment,
    BUNDLE_ID,
    appAppleId,
  );

  logger.info(
    `[apple-jws] Verifier hazır — env=${environment}, bundleId=${BUNDLE_ID}, appAppleId=${appAppleId ?? 'unset'}, rootCerts=${rootCerts.length}`,
  );

  return verifierInstance;
}

/**
 * App Store Server Notifications V2 webhook payload'ını doğrular ve decode eder.
 * @throws VerificationException — imza, cert chain veya bundle/environment uyumsuzluğu
 */
export async function verifyAndDecodeNotification(
  signedPayload: string,
): Promise<ResponseBodyV2DecodedPayload> {
  return getVerifier().verifyAndDecodeNotification(signedPayload);
}

/**
 * Signed transaction JWS'ini doğrular ve decode eder
 * (App Store Server API'den veya Notification payload'undan gelen signedTransactionInfo).
 * @throws VerificationException
 */
export async function verifyAndDecodeTransaction(
  signedTransactionInfo: string,
): Promise<JWSTransactionDecodedPayload> {
  return getVerifier().verifyAndDecodeTransaction(signedTransactionInfo);
}

/**
 * Signed subscription renewal info JWS'ini doğrular ve decode eder.
 * @throws VerificationException
 */
export async function verifyAndDecodeRenewalInfo(
  signedRenewalInfo: string,
): Promise<JWSRenewalInfoDecodedPayload> {
  return getVerifier().verifyAndDecodeRenewalInfo(signedRenewalInfo);
}

export { VerificationException };
