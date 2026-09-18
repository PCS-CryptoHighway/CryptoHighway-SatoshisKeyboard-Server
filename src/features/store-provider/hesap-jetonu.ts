import { createHash } from 'crypto';

/**
 * HESAP JETONU — bir satın almanın HANGİ OYUN HESABINDAN başlatıldığının
 * Apple imzalı kanıtı (21.301 · 2026-09-18).
 *
 * İstemci StoreKit'te `product.purchase(options: [.appAccountToken(uuid)])`
 * ile bu değeri verir; Apple onu imzalı işlem yükünde (`appAccountToken`)
 * AYNEN geri döndürür. Böylece sunucu "bu ödemeyi hangi hesap yaptı" sorusunu
 * çağırana güvenmeden, Apple'ın imzasıyla cevaplar.
 *
 * 🔴 NEDEN TÜRETİLİYOR: Apple bu alan için UUID ister; bizim kullanıcı
 * kimliğimiz Firebase `uid`sidir (28 karakter, UUID DEĞİL). Eski kapı
 * `appAccountToken !== userId` karşılaştırıyordu — iOS alanı göndermeye
 * başladığı AN her satın alma 403 yerdi. Kimlik → UUID dönüşümü İKİ TARAFTA
 * AYNI olmalı; iOS ikizi `CryptoHighway/Service/HesapJetonu.swift`, ortak
 * sınama vektörü `tests/store-provider/hesap-jetonu.test.ts`te.
 *
 * Biçim: SHA-256("chw-hesap-jetonu:v1:" + userId) ilk 16 bayt, RFC 9562
 * sürüm 8 (özel) + varyant bitleri, küçük harf 8-4-4-4-12.
 */
export const HESAP_JETONU_ONEKI = 'chw-hesap-jetonu:v1:';

export function hesapJetonu(userId: string): string {
  const b = createHash('sha256').update(HESAP_JETONU_ONEKI + userId, 'utf8').digest().subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x80; // sürüm 8
  b[8] = (b[8] & 0x3f) | 0x80; // RFC varyantı
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * İmzalı yükteki jeton BU hesabın mı. Jeton yoksa `false` — "kanıt yok",
 * "başkasının" DEĞİL; çağıran iki durumu ayrı ele alır.
 */
export function jetonBuHesabinMi(jeton: string | undefined | null, userId: string): boolean {
  if (!jeton) return false;
  return jeton.toLowerCase() === hesapJetonu(userId);
}
