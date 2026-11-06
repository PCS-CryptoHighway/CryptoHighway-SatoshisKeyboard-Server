/**
 * TRAIN · CANLI GİRİŞ FİYATI (TS-1, 2026-10-02) — TRAIN-MIMARI-NOTU §3.6 · §3.7.
 *
 * Kaynak: `binance.service` Binance trade akışını 500 ms'de bir
 * `market:ticks:<TABAN>:1s` sıralı kümesine yazar (skor = flush anı ms, değer
 * `"<ms>:<fiyat>"`). Train YALNIZ bunu okur — `strike.fiyat.ts` ile aynı
 * gerekçe: `proxy:price:*` bayat değer taşır, `grid-feed` boşta fiyat uydurur.
 *
 * Bu dosya TAZELİĞE KARAR VERMEZ: `şimdi`den önceki son örneği (yaşıyla
 * birlikte) döner; bayat mı kararını motor verir (`kalip.arayuz.ts` ›
 * `canliTazeMi`, sınır `strike.fiyat.ts` › `TAZE_MS` — tek sayı). Örnek yoksa
 * `null` → yeni tur 409 `MARKET_OFFLINE`. Sessiz sabit fiyat yok.
 *
 * Sembol Binance paritesidir ("BTCUSDT"; mum hattı aynı adı kullanır). Yalnız
 * ilan edilen kapsam (`coin-kapsami.ts`) + USDT: başka sembolün canlı akışı
 * YOK, o yüzden "fiyat yok" değil "sembol yok" der (`sembolTabani` → null).
 *
 * Okuyucu Redis istemcisini ve öneki PARAMETRE alır: testler canlı
 * `market:ticks:*` anahtarına yazmaz, kendi önekini kullanır.
 */
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { ILAN_EDILEN_COINLER, coinKapsamda } from '../market/coin-kapsami';
import { tikCoz } from '../sk-onboarding/strike.fiyat';
import { canliTazeMi, type CanliFiyat } from './kalip.arayuz';
import { canliOrnegi, type CanliOrnekKaynagi, type FiyatOrnegi } from './mum.service';

export const TIK_ONEKI = 'market:ticks';
const PARITE = 'USDT';

/** "BTCUSDT" → "BTC" (yalnız ilan edilen kapsam + USDT paritesi); değilse null. */
export function sembolTabani(sembol: string): string | null {
  if (typeof sembol !== 'string' || !sembol.endsWith(PARITE)) return null;
  const taban = sembol.slice(0, -PARITE.length);
  return coinKapsamda(taban) ? taban : null;
}

export interface CanliFiyatKaynagi {
  /** `simdiMs` anında ya da öncesindeki SON tik (gelecekten örnek dönmez); yoksa null. */
  son(sembol: string, simdiMs: number): Promise<CanliFiyat | null>;
}

/**
 * `market:ticks:<TABAN>:1s` saklama süresi (`binance.service.ts` › `TICK_RETENTION['1s']`, 10 dk; eşitlik nöbette).
 * Burada ayrı sayı: o modül WS istemcisini yükler, okuyucu yüklemez.
 */
export const SON_ISLEM_OMRU_MS = 10 * 60_000;

/**
 * P10 KUYRUK K3 (2026-11-06) · SON GERÇEK İŞLEM — yalnız GÖSTERİM (P10 önizleme üst satırı; ölçüme ve giriş fiyatına
 * girmez, onlar `canliTazeMi`de kalır).
 *
 * KÖK (ölçüldü 11-06, yerel Redis, 10 dk): yazıcı bir sembolü yalnız o 500 ms içinde İŞLEM gördüyse yazar
 * (`flushPricesToRedis` › `priceBuffer`). Seyrek işlem gören sembolde son tik `TAZE_MS`i aşar: JUP 47 işlem, en uzun
 * boşluk 49,7 sn, sürenin %67'si 5 sn'den eski; PAXG 150 işlem, %28 (BTC/ETH %0). Akış ölü değildir — beş sembol TEK
 * Binance bağlantısındadır (`binance.service.ts` WS adresi = `ILAN_EDILEN_COINLER`, coin-kapsami nöbeti); işlem yoksa
 * Binance'in son fiyatı hâlâ son işlemdir.
 *
 * Kural: sembolün kendi tiki tazeyse o. Değilse bağlantı canlıysa (ilan edilen kümeden en az bir sembolün tiki taze)
 * ve sembolün son işlemi `SON_ISLEM_OMRU_MS` içindeyse o işlem. Fiyat ve zaman GERÇEK işlemindir; yaş bilinir
 * (KARAR 97). Bağlantı ölü, ömür içinde işlem yok ya da okuma hatası → null (dürüst «—»). Uydurma yok, zaman damgası
 * yeniden yazılmaz.
 */
export async function sonIslemFiyati(k: CanliFiyatKaynagi, sembol: string, simdiMs: number, tazeMs: number): Promise<CanliFiyat | null> {
  if (!sembolTabani(sembol)) return null;
  const oku = (s: string) => k.son(s, simdiMs).catch(() => null);
  const c = await oku(sembol);
  if (canliTazeMi(c, simdiMs, tazeMs)) return c;
  if (!canliTazeMi(c, simdiMs, SON_ISLEM_OMRU_MS)) return null;
  const digerleri = await Promise.all(ILAN_EDILEN_COINLER.map((x) => `${x}${PARITE}`).filter((s) => s !== sembol).map(oku));
  return digerleri.some((x) => canliTazeMi(x, simdiMs, tazeMs)) ? c : null;
}

type ZRangeIstemcisi = Pick<typeof redisClient, 'zRange'>;

export function redisCanliFiyat(r: ZRangeIstemcisi = redisClient, onek: string = TIK_ONEKI): CanliFiyatKaynagi {
  return {
    async son(sembol, simdiMs) {
      const taban = sembolTabani(sembol);
      if (!taban) return null;
      const [son] = await r.zRange(`${onek}:${taban}:1s`, simdiMs, '-inf', { BY: 'SCORE', REV: true, LIMIT: { offset: 0, count: 1 } });
      const tik = son ? tikCoz(son) : null;
      return tik ? { sembol, fiyat: tik.price, zamanMs: tik.at } : null;
    },
  };
}

/**
 * Canlı örnek AKIŞI (TS-1b · B8): [basMs, sonMs] içindeki bütün `1s`
 * örnekleri, zaman sırasıyla. Bu küme 10 dk saklanır (`binance.service.ts`
 * › TICK_RETENTION) — daha eskisi yoktur; boşluğu hat Binance aggTrades ile
 * doldurur (KARAR 33). Bozuk üye atlanır (boşluk olarak görünür, uydurulmaz);
 * Redis hatası → null.
 */
type AralikIstemcisi = Pick<typeof redisClient, 'zRange'>;
export function redisCanliOrnekler(r: AralikIstemcisi = redisClient, onek: string = TIK_ONEKI): CanliOrnekKaynagi {
  return {
    async ornekler(sembol, basMs, sonMs) {
      const taban = sembolTabani(sembol);
      if (!taban || sonMs < basMs) return [];
      try {
        const uyeler = await r.zRange(`${onek}:${taban}:1s`, basMs, sonMs, { BY: 'SCORE' });
        return uyeler
          .map(tikCoz)
          .filter((t): t is NonNullable<typeof t> => !!t && t.at >= basMs && t.at <= sonMs)
          .map((t): FiyatOrnegi => canliOrnegi(t.at, t.price))
          .sort((a, b) => a.openTime - b.openTime);
      } catch (error) {
        logger.warn('sk.train.canli_ornek_failed', { sembol, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
  };
}
