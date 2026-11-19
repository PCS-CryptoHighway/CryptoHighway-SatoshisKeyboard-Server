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
 * 🔴 İKİ ORTAM (2026-09-15 · hüküm 21.266–21.267) — bkz. `ikiOrtamla`:
 *   Doğrulayıcı TEK ortamlıydı ve ortamı `APPLE_IAP` seçiyordu. Oyun
 *   2026-09-15'te App Store'a çıktı; canlı ayar `sandbox`tı ⇒ mağazadan gelen
 *   her GERÇEK satın almanın imzalı yükü `INVALID_ENVIRONMENT` ile reddedilir,
 *   ürün verilmezdi. Ayarı `production`a çevirmek de tek başına çare değildi:
 *   TestFlight'ın ve Apple incelemesinin satın almaları sandbox'tır ve aynı uca
 *   gelir. Artık önce ayardaki ortam denenir; imzası DOĞRULANMIŞ bir yük ortamı
 *   ya da ortama bağlı kimliği yüzünden reddedilirse ÖTEKİ ortamın doğrulayıcısı
 *   dener. Sandbox yükü sandbox kalır: `environment` alanı imzalıdır ve
 *   adaptörün `isTest` damgası onu okur (gelir raporları sandbox'ı saymaz).
 *
 * Apple Root CA sertifikaları (AppleRootCA-G2.cer RSA root · AppleRootCA-G3.cer
 * ECC root — StoreKit 2). Klasör `appleRootCaKlasoru()` (#322) ile çözülür:
 *   (a) `APPLE_ROOT_CA_DIR` · (b) `<SECRETS_DIR>/apple-root-ca` içinde .cer varsa
 *   · (c) repodaki `assets/apple-root-ca` (herkese açık sertifika, SHA-256 nöbetli).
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
  VerificationStatus,
} from '@apple/app-store-server-library';
import logger from '../../core/config/logger';
import { appleRootCaKlasoru } from '../../core/config/apple-root-ca-yolu';

const BUNDLE_ID = 'com.pcs.cryptohighway';
/** #322: APPLE_ROOT_CA_DIR → `<SECRETS_DIR>/apple-root-ca` (.cer varsa) → `assets/apple-root-ca`. */
const ROOT_CA_DIR = appleRootCaKlasoru();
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
 * ⚠ ARTIK NO-OP DEĞİL (2026-09-15): doğrulama iki ortamlı. Sandbox ayarında
 * da App Store (production) satın almasını doğrulamak için production
 * doğrulayıcısı KURULUR ve bu kapıdan geçer. Prod'da değer DOLU (2026-08-30
 * salt-okur ölçümü).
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
let otekiVerifierInstance: SignedDataVerifier | null = null;

/** Ayardaki ortam — doğrulama ÖNCE burada denenir. */
function birincilOrtam(): Environment {
  return process.env.APPLE_IAP === 'sandbox' ? Environment.SANDBOX : Environment.PRODUCTION;
}

/** Öteki ortam — yalnız birincil yükü `OTEKI_ORTAMA_DUSEN` gerekçesiyle reddederse. */
function otekiOrtam(): Environment {
  return birincilOrtam() === Environment.SANDBOX ? Environment.PRODUCTION : Environment.SANDBOX;
}

function dogrulayiciKur(environment: Environment): SignedDataVerifier {
  const rootCerts = loadRootCertificates();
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
  const verifier = new SignedDataVerifier(
    rootCerts,
    /* enableOnlineChecks */ false,
    environment,
    BUNDLE_ID,
    appAppleId,
  );

  logger.info(
    `[apple-jws] Verifier hazır — env=${environment}, bundleId=${BUNDLE_ID}, appAppleId=${appAppleId ?? 'unset'}, rootCerts=${rootCerts.length}`,
  );

  return verifier;
}

function getVerifier(): SignedDataVerifier {
  if (verifierInstance) return verifierInstance;
  verifierInstance = dogrulayiciKur(birincilOrtam());
  return verifierInstance;
}

function getOtekiVerifier(): SignedDataVerifier {
  if (otekiVerifierInstance) return otekiVerifierInstance;
  otekiVerifierInstance = dogrulayiciKur(otekiOrtam());
  return otekiVerifierInstance;
}

/**
 * 🔴 ÖTEKİ ORTAMA HANGİ RED DÜŞER — İKİ DURUM, İKİSİ DE İMZA DOĞRULANDIKTAN SONRA
 *
 * Apple kütüphanesi (`dist/jws_verification.js`) önce imza zincirini doğrular
 * (`verifyJWT`), SONRA kimliğe, EN SON ortama bakar. Yani bu iki durum yalnız
 * Apple'ın imzaladığı bir yük için fırlar:
 *
 *   • `INVALID_ENVIRONMENT` — yük öteki ortamın.
 *   • `INVALID_APP_IDENTIFIER` — PRODUCTION doğrulayıcı bildirimde
 *     `appAppleId`yi de sorar ve bu kontrol ortam kontrolünden ÖNCE gelir.
 *     Apple belgesine göre sandbox bildiriminde o alan yok ⇒ production
 *     ayarında sandbox BİLDİRİMİ ortam hatasıyla değil KİMLİK hatasıyla
 *     reddedilir. Bu dal olmasaydı TestFlight aboneliklerinin yenileme ve iade
 *     bildirimleri sessizce düşerdi. (Sıra kütüphane kodundan okundu — eminim;
 *     alanın sandbox'ta olmadığı belgeye dayanıyor. Alan gelse de bu dal
 *     zararsız: öteki doğrulayıcı `bundleId`yi aynen yeniden sorar.)
 *
 * İmza/sertifika/biçim hataları (`VERIFICATION_FAILURE` · `INVALID_CERTIFICATE`
 * · `INVALID_CHAIN_LENGTH` · `FAILURE`) ortamdan BAĞIMSIZDIR: iki doğrulayıcı
 * aynı kök sertifikalarla aynı hükmü verir. Onları öteki ortama göndermek
 * yalnız sahte bir yükü iki kez denemek olurdu.
 */
const OTEKI_ORTAMA_DUSEN: ReadonlySet<VerificationStatus> = new Set<VerificationStatus>([
  VerificationStatus.INVALID_ENVIRONMENT,
  VerificationStatus.INVALID_APP_IDENTIFIER,
]);

function otekiOrtamaDuser(hata: unknown): hata is VerificationException {
  return hata instanceof VerificationException && OTEKI_ORTAMA_DUSEN.has(hata.status);
}

/**
 * Önce ayardaki ortamın doğrulayıcısı; yük `OTEKI_ORTAMA_DUSEN` gerekçesiyle
 * reddedilirse öteki ortamınki.
 *
 * HÜKÜM, YÜKÜN ORTAMINI TUTAN DOĞRULAYICININDIR. Öteki de "yanlış ortam"
 * diyorsa yük birincilin ortamındadır ⇒ birincilin reddi GERÇEK sebeptir
 * (örn. production bildiriminde bozuk `APPLE_APP_ID` → `INVALID_APP_IDENTIFIER`
 * kalır, "yanlış ortam" diye maskelenmez — G-3'ün "hata sebebinden uzakta
 * çıkmasın" kuralı). Öteki başka bir gerekçeyle reddediyorsa yük onun
 * ortamındadır ⇒ onun reddi gerçektir.
 */
async function ikiOrtamla<T>(
  tur: 'bildirim' | 'islem' | 'yenileme',
  dogrula: (verifier: SignedDataVerifier) => Promise<T>,
): Promise<T> {
  try {
    return await dogrula(getVerifier());
  } catch (birincilHata) {
    if (!otekiOrtamaDuser(birincilHata)) throw birincilHata;

    let oteki: SignedDataVerifier;
    try {
      oteki = getOtekiVerifier();
    } catch (kurulumHatasi) {
      // Öteki ortamın doğrulayıcısı kurulamıyorsa (production için
      // `APPLE_APP_ID` yok ya da bozuk) yükün hükmü birincilin reddidir —
      // kurulum hatası yükle ilgili değildir. Ama SUSMAZ: bu hâlde öteki
      // ortamdan gelen her satın alma düşer.
      logger.error('[apple-jws] öteki ortamın doğrulayıcısı KURULAMADI — imzalı yük reddedildi', {
        tur,
        ayardakiOrtam: birincilOrtam(),
        otekiOrtam: otekiOrtam(),
        birincilDurum: birincilHata.status,
        sebep: kurulumHatasi instanceof Error ? kurulumHatasi.message : String(kurulumHatasi),
      });
      throw birincilHata;
    }

    try {
      const sonuc = await dogrula(oteki);
      logger.info('[apple-jws] imzalı yük ÖTEKİ ortamda doğrulandı', {
        tur,
        ortam: otekiOrtam(),
        birincilDurum: birincilHata.status,
      });
      return sonuc;
    } catch (otekiHata) {
      const yukBirincilin =
        otekiHata instanceof VerificationException &&
        otekiHata.status === VerificationStatus.INVALID_ENVIRONMENT;
      logger.warn('[apple-jws] imzalı yük iki ortamda da reddedildi', {
        tur,
        birincilDurum: birincilHata.status,
        otekiDurum: otekiHata instanceof VerificationException ? otekiHata.status : 'hata',
      });
      throw yukBirincilin ? birincilHata : otekiHata;
    }
  }
}

/**
 * App Store Server Notifications V2 webhook payload'ını doğrular ve decode eder.
 * @throws VerificationException — imza, cert chain veya bundle/environment uyumsuzluğu
 */
export async function verifyAndDecodeNotification(
  signedPayload: string,
): Promise<ResponseBodyV2DecodedPayload> {
  return ikiOrtamla('bildirim', v => v.verifyAndDecodeNotification(signedPayload));
}

/**
 * Signed transaction JWS'ini doğrular ve decode eder
 * (App Store Server API'den veya Notification payload'undan gelen signedTransactionInfo).
 * @throws VerificationException
 */
export async function verifyAndDecodeTransaction(
  signedTransactionInfo: string,
): Promise<JWSTransactionDecodedPayload> {
  return ikiOrtamla('islem', v => v.verifyAndDecodeTransaction(signedTransactionInfo));
}

/**
 * Signed subscription renewal info JWS'ini doğrular ve decode eder.
 * @throws VerificationException
 */
export async function verifyAndDecodeRenewalInfo(
  signedRenewalInfo: string,
): Promise<JWSRenewalInfoDecodedPayload> {
  return ikiOrtamla('yenileme', v => v.verifyAndDecodeRenewalInfo(signedRenewalInfo));
}

export { VerificationException };
