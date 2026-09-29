/**
 * COIN AĞININ CANLI FİYATI — asgari emir eşiği için (KARAR 27 (b), 2026-09-29)
 *
 * Kaynak terminalinkiyle AYNI: `binance.service` Binance trade akışını 500 ms'de
 * bir `market:ticks:<SYM>:1s` sıralı kümesine yazar; burada `[t - TAZE_MS, t]`
 * aralığındaki SON tik okunur (`terminal.fiyat.ts` tazelik kuralı, 5 s).
 * `proxy:price:*` ve `grid-feed` OKUNMAZ (yedek fiyat uydurur, FK6JTC1W).
 * Tik yoksa `null` → çağıran 409 `PRICE_OFFLINE` döner; yedek/önbellek fiyat YOK.
 *
 * Ayrı dosya çünkü `terminal.fiyat.ts` `MarketId` (PAXG'siz) alır ve o dosyaya
 * dokunulmaz; anahtar biçimi ve tazelik oradan gelir (tek sayı, tek anahtar).
 * Okuyucu Redis istemcisini ve önekini PARAMETRE alır: testler canlı
 * `market:ticks:*` anahtarına ASLA yazmaz.
 */
import redisClient from '../../core/config/redis';
import type { IlanEdilenCoin } from '../market/coin-kapsami';
import { CANLI_TIK_ONEKI, TAZE_MS, type OlculmusFiyat } from '../sk-terminal/terminal.fiyat';
import { tikCoz } from '../sk-onboarding/strike.fiyat';

export interface CoinFiyatKaynagi {
  /** `[t - TAZE_MS, t]` aralığındaki SON tik ($/coin); yoksa null (OFFLINE). */
  olc(sembol: IlanEdilenCoin, t: number): Promise<OlculmusFiyat | null>;
}

type ZRangeIstemcisi = Pick<typeof redisClient, 'zRange'>;

export function coinFiyatKaynagi(r: ZRangeIstemcisi = redisClient, onek = CANLI_TIK_ONEKI): CoinFiyatKaynagi {
  return {
    async olc(sembol, t) {
      const [son] = await r.zRange(`${onek}:${sembol}:1s`, t, t - TAZE_MS, {
        BY: 'SCORE',
        REV: true,
        LIMIT: { offset: 0, count: 1 },
      });
      return son ? tikCoz(son) : null;
    },
  };
}
