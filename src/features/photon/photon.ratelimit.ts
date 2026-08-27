/**
 * API ANAHTARI HIZ SINIRI — alan VARDI, KİMSE OKUMUYORDU (2026-08-27)
 *
 * ═══ KAPATILAN KUSUR ════════════════════════════════════════════════════
 * `ApiKey.rateLimitPerMin` şemada duruyor, yönetim ucundan yazılabiliyor ve
 * `validateApiKey` içinde **HİÇ OKUNMUYORDU** (ölçüldü: 0 isabet). Yani
 * sınır bir NİYET BEYANIYDI: operatör bir sayı giriyor, sistem onu hiç
 * uygulamıyor ve kimse fark etmiyor.
 *
 * 🔴 Ve bu, P1X BASAN bir uçta: `/photon/.../mine` ödül veriyor. Miktar
 * `usdMultiplier` ile üstten sınırlı (FAZ-0'da kapatıldı, `max(10)`) ama
 * **FREKANS** sınırsızdı — küçük ödülü çok kez almak, büyük ödülü bir kez
 * almakla aynı kapıya çıkar.
 *
 * ═══ NEDEN REDIS, VE REDIS DÜŞERSE NE OLUR ══════════════════════════════
 * Sayaç Redis'te: sunucu çok-instanslı olabilir ve süreç-içi bir sayaç
 * her instansa ayrı bütçe verirdi (N instans = N katı sınır).
 *
 * ⚠ REDIS DÜŞERSE: **süreç-içi sayaca DÜŞÜLÜR**, sınır tamamen kalkmaz.
 * Bu bilinçli bir orta yol ve iki ucu da yazıyorum:
 *   · Tamamen AÇIK bırakmak (fail-open) → Redis kesintisinde sınırsız mint.
 *   · Tamamen KAPATMAK (fail-closed) → Redis kesintisi oyunu durdurur.
 * Süreç-içi düşüş, kesinti sırasında sınırı instans başına düşürür ama
 * SIFIRLAMAZ. Ve düşüş **loglanır** — sessiz bir degradasyon, olmayan bir
 * degradasyondan beterdir.
 *
 * ⚠ `rateLimitPerMin = 0` → SINIR YOK (şema varsayılanı). Bu, mevcut
 * anahtarların davranışını DEĞİŞTİRMEMEK için: sınır bir KARAR'dır ve
 * kararı operatör verir. Sıfırı "hemen engelle" saymak, bugün çalışan her
 * entegrasyonu sessizce kırardı.
 */
import redisClient from '../../core/config/redis';
import logger from '../../core/config/logger';

/** Süreç-içi yedek sayaç — YALNIZ paylaşık sayaç düştüğünde. */
const yedekSayac = new Map<string, { adet: number; pencere: number }>();

/**
 * Paylaşık sayaç arayüzü — ENJEKTE EDİLEBİLİR.
 *
 * 🔴 BU ARAYÜZ BİR ÖLÇÜM KUSURUNDAN DOĞDU (2026-08-27). İlk yazımda Redis
 * doğrudan çağrılıyordu ve testler PROD'DA KOŞMAYAN yolu ölçüyordu: test
 * ortamında Redis kapalı olduğu için her çağrı `catch`e düşüyor, YEDEK
 * sayaç sınanıyordu. Ölçüldü (`kaynak = 'surec'`).
 *
 * Sonuç: iki mutasyon (sınır hiç uygulanmaz · anahtar ayrımı kalkar) süiti
 * YEŞİL bıraktı — çünkü mutasyonlar Redis dalındaydı ve o dal hiç
 * koşmuyordu ([[feedback_mutasyon_yesil_kalirsa]] sebep-3: test o yola
 * ULAŞMIYOR).
 *
 * ⚠ Ve asıl tehlike buydu: PROD'da Redis AÇIK, yani gerçekte çalışan yol
 * sıfır kapsamdaydı.
 */
export type PaylasikSayac = {
  artir(anahtar: string): Promise<number>;
  sureVer(anahtar: string, saniye: number): Promise<void>;
};

const redisSayac: PaylasikSayac = {
  artir: (a) => redisClient.incr(a),
  sureVer: async (a, sn) => {
    await redisClient.expire(a, sn);
  },
};

export type HizSonucu = {
  izin: boolean;
  kalan: number;
  /** Sayaç nereden geldi — "redis" | "surec" (Redis düştü) | "sinirsiz". */
  kaynak: 'redis' | 'surec' | 'sinirsiz';
};

/**
 * Bir anahtarın bu dakikadaki kullanımını say ve sınırı uygula.
 *
 * @param simdiMs Test için dışarıdan verilebilir — `Date.now()` çağrısı
 *   fonksiyonu SAF olmaktan çıkarır ve testi zamana bağlar.
 */
export async function hizSiniriUygula(
  apiKeyId: string,
  rateLimitPerMin: number,
  simdiMs: number = Date.now(),
  sayac: PaylasikSayac = redisSayac,
  /**
   * Sayaç AD ALANI — varsayılan `apikey`, yani mevcut her çağrı BİT-BİREBİR
   * aynı anahtarı üretir.
   *
   * 🔴 NEDEN VAR: birinci-taraf yolu kullanıcı KİMLİĞİYLE sınırlanıyor ve
   * kullanıcı id'si ile API anahtarı id'si aynı ad alanını paylaşsaydı, bir
   * kullanıcının id'si bir anahtarın id'siyle ÇAKIŞTIĞINDA ikisi aynı sayacı
   * yerdi. Uzak bir ihtimal, ama sessiz: kimse 429'un neden geldiğini
   * anlayamazdı.
   */
  adAlani: 'apikey' | 'user' = 'apikey',
): Promise<HizSonucu> {
  // 0 = sınır yok. Mevcut anahtarların davranışı DEĞİŞMEZ.
  if (!rateLimitPerMin || rateLimitPerMin <= 0) {
    return { izin: true, kalan: Number.POSITIVE_INFINITY, kaynak: 'sinirsiz' };
  }

  const pencere = Math.floor(simdiMs / 60_000);
  const anahtar = `${adAlani}:rate:${apiKeyId}:${pencere}`;

  try {
    const adet = await sayac.artir(anahtar);
    if (adet === 1) {
      // ⚠ TTL yalnız İLK artışta kurulur. Her artışta kurmak, sürekli
      // istek gelen bir anahtarın penceresini sonsuza dek uzatırdı.
      await sayac.sureVer(anahtar, 120);
    }
    const kalan = Math.max(0, rateLimitPerMin - adet);
    return { izin: adet <= rateLimitPerMin, kalan, kaynak: 'redis' };
  } catch (err) {
    // ⚠ SESSİZ DEĞİL: degradasyon loglanır.
    logger.warn('apikey.rate.redis_down_fallback', {
      apiKeyId,
      err: String((err as Error)?.message ?? err),
    });
    const mevcut = yedekSayac.get(apiKeyId);
    if (!mevcut || mevcut.pencere !== pencere) {
      yedekSayac.set(apiKeyId, { adet: 1, pencere });
      return { izin: true, kalan: rateLimitPerMin - 1, kaynak: 'surec' };
    }
    mevcut.adet += 1;
    return {
      izin: mevcut.adet <= rateLimitPerMin,
      kalan: Math.max(0, rateLimitPerMin - mevcut.adet),
      kaynak: 'surec',
    };
  }
}

/** Test yardımcısı — süreç-içi yedek sayacı temizler. */
export function yedekSayaciTemizle(): void {
  yedekSayac.clear();
}
