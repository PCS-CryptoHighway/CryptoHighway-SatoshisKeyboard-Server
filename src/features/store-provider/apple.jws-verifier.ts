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

let verifierInstance: SignedDataVerifier | null = null;

function getVerifier(): SignedDataVerifier {
  if (verifierInstance) return verifierInstance;

  const rootCerts = loadRootCertificates();
  const environment =
    process.env.APPLE_IAP === 'sandbox' ? Environment.SANDBOX : Environment.PRODUCTION;

  const appAppleIdEnv = process.env.APPLE_APP_ID;
  const appAppleId = appAppleIdEnv ? parseInt(appAppleIdEnv, 10) : undefined;

  if (environment === Environment.PRODUCTION && !appAppleId) {
    logger.warn(
      '[apple-jws] APPLE_APP_ID env değişkeni tanımlı değil — production notification doğrulaması başarısız olabilir',
    );
  }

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
