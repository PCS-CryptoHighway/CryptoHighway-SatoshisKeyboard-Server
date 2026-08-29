import { GoogleStoreAdapter } from './google.adapter';
import { AppleStoreAdapter } from './apple.adapter';
import { MockStoreAdapter } from './mock.adapter';
import { StoreProviderService } from './store-provider.service';
import { IStoreAdapter } from './store-provider.interfaces'; // <-- Arayüzü import et
import logger from '../../core/config/logger';

/**
 * 🔴 K-8 · FAIL-CLOSED ADAPTER SEÇİMİ (2026-08-29)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * Eski kural `NODE_ENV === 'production'` DEĞİLSE mock idi — yani mock'a
 * düşmek için hiçbir şey YAPMAK gerekmiyordu. `staging`, `stage`, `prod`,
 * boş dize, yazım hatası, unutulmuş bir env: hepsi sahte ödeme sağlayıcısına
 * düşüyordu ve `validatePurchase` "fail"/"invalid" içermeyen HER receipt için
 * `isValid: true` dönüyordu.
 *
 * Şiddet: gerçek DB'ye bakan bir staging ya da `NODE_ENV`i yanlış set edilmiş
 * bir prod, her kullanıcıya **bedava sınırsız Gold/pack/abonelik** verir. Ve
 * yanlışın şekli doğrununkiyle aynıdır — satın almalar başarılı görünür.
 *
 * ═══ YENİ KURAL: MOCK AÇIKÇA İSTENİR ════════════════════════════════════
 * Mock yalnız **allowlist'teki** ortamlarda ve yalnız açık bir kapatma
 * anahtarı YOKKEN devreye girer. Tanınmayan/boş her `NODE_ENV` GERÇEK
 * adapter'a düşer: doğrulama anahtarsızsa başarısız olur ve satın alma
 * REDDEDİLİR — sessizce bağışlanmaz.
 *
 * `STORE_PROVIDER_REAL=1` kaçış kapısıdır: development'ta gerçek sağlayıcıya
 * karşı çalışmak isteyen operatör bunu açar.
 */
const MOCK_IZINLI_ORTAMLAR = new Set(['development', 'test']);
const ortam = (process.env.NODE_ENV ?? '').trim();
const gercegiZorla = process.env.STORE_PROVIDER_REAL === '1';
const mockKullan = MOCK_IZINLI_ORTAMLAR.has(ortam) && !gercegiZorla;

let googleAdapter: IStoreAdapter;
let appleAdapter: IStoreAdapter;

if (mockKullan) {
  logger.warn('StoreProvider: MOCK modunda başlatıldı. Tüm ödemeler sahtedir.', {
    ortam,
    not: 'Mock ARTIK FAIL-CLOSED: yalnız tanınmış test receipt desenleri kabul edilir.',
  });
  const mockAdapter = new MockStoreAdapter();
  googleAdapter = mockAdapter;
  appleAdapter = mockAdapter;
} else {
  // Boot logu, hangi kararın verildiğini AÇIKÇA yazar: "production değil ama
  // mock da değil" hâli sessiz kalmamalı — K-8 tam olarak o sessizlikti.
  logger.info('StoreProvider: GERÇEK sağlayıcı modunda başlatıldı.', {
    ortam: ortam || '(boş)',
    neden: gercegiZorla
      ? 'STORE_PROVIDER_REAL=1'
      : MOCK_IZINLI_ORTAMLAR.has(ortam)
        ? 'allowlist'
        : 'ORTAM ALLOWLIST DIŞI — fail-closed',
  });
  googleAdapter = new GoogleStoreAdapter();
  appleAdapter = new AppleStoreAdapter();
}

const storeProviderService = new StoreProviderService(googleAdapter, appleAdapter);

export default storeProviderService;

/**
 * KALKAN §6-6 — consumption cevabı Apple'a ÖZGÜ (arayüz-jenerik değil):
 * prod'da gerçek adapter'ın metodu, mock modunda no-op (dev'de Apple'a
 * istek atılmaz; sahte başarı da İDDİA edilmez → false).
 */
export const sendAppleConsumptionInfo = async (
  transactionId: string,
  body: Record<string, unknown>,
): Promise<boolean> => {
  if (appleAdapter instanceof AppleStoreAdapter) {
    return appleAdapter.sendConsumptionInfo(transactionId, body);
  }
  logger.info('apple.consumption.skipped_mock_adapter', { transactionId });
  return false;
};

export * from './store-provider.interfaces';
