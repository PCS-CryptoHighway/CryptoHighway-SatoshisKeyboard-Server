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
import redisClient from '../../core/config/redis';
import { coinKapsamda } from '../market/coin-kapsami';
import { tikCoz } from '../sk-onboarding/strike.fiyat';
import type { CanliFiyat } from './kalip.arayuz';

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
