/**
 * Terminalin canlı fiyatı — strike deseni, dört pazar (M1-D S1-b.2, 2026-09-27; not §3.7 · §4.5)
 *
 * Kaynak: `binance.service` Binance trade akışını 500 ms'de bir
 * `market:ticks:<SYM>:1s` sıralı kümesine yazar (skor = flush anı ms, değer
 * `"<ms>:<fiyat>"`). Terminal YALNIZ bunu okur:
 *   · `proxy:price:*` DEĞİL (60 sn TTL, CoinGecko cron'u da yazar).
 *   · `grid-feed.getMidPrice` HİÇ — Redis boşken yedek fiyat uydurur
 *     (`FK6JTC1W`). Fiyat yoksa `null`, uç 409 `PRICE_OFFLINE`.
 *
 * TAZELİK: `TAZE_MS` (5 s) strike ile AYNI sayı (not §4.5 "iki taraf tek
 * sayı"). JUP akışı `jupusdt@trade` ile gelir; akış durursa JUP kendiliğinden
 * OFFLINE olur.
 *
 * Okuyucu Redis istemcisini ve anahtar önekini PARAMETRE alır: testler canlı
 * `market:ticks:*` anahtarına ASLA yazmaz (yerel sunucu aynı Redis'i okur).
 */
import redisClient from '../../core/config/redis';
import type { MarketId } from '../sk-cekirdek/sk.config';
import { TAZE_MS, tikCoz, type OlculmusFiyat } from '../sk-onboarding/strike.fiyat';

export { TAZE_MS, type OlculmusFiyat };

export const CANLI_TIK_ONEKI = 'market:ticks';

export const tikAnahtari = (onek: string, sym: MarketId) => `${onek}:${sym}:1s`;

export interface TerminalFiyatKaynagi {
  /** `[t - TAZE_MS, t]` aralığındaki SON tik; yoksa null (OFFLINE). */
  olc(sym: MarketId, t: number): Promise<OlculmusFiyat | null>;
  /** Yaşına bakmadan en son tik (rozet "son görülen · 12 s" için); yoksa null. */
  son(sym: MarketId): Promise<OlculmusFiyat | null>;
}

type ZRangeIstemcisi = Pick<typeof redisClient, 'zRange'>;

export function terminalFiyatKaynagi(r: ZRangeIstemcisi = redisClient, onek = CANLI_TIK_ONEKI): TerminalFiyatKaynagi {
  return {
    async olc(sym, t) {
      const [son] = await r.zRange(tikAnahtari(onek, sym), t, t - TAZE_MS, {
        BY: 'SCORE',
        REV: true,
        LIMIT: { offset: 0, count: 1 },
      });
      return son ? tikCoz(son) : null;
    },
    async son(sym) {
      const [son] = await r.zRange(tikAnahtari(onek, sym), -1, -1);
      return son ? tikCoz(son) : null;
    },
  };
}
