/**
 * COIN AĞININ CANLI FİYATI — asgari emir eşiği için (KARAR 27 (b), 2026-09-29)
 *
 * Kaynak terminalinkiyle AYNI: `binance.service` Binance trade akışını 500 ms'de
 * bir `market:ticks:<SYM>:1s` sıralı kümesine yazar; burada `[t - TAZE_MS, t]`
 * aralığındaki SON tik okunur. Tazelik COİN BAŞINA (`COIN_TAZE_MS`, aşağıda).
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

/**
 * COİN BAŞINA TAZELİK EŞİĞİ (Server COIN dilimi, 2026-10-02 · KARAR 33 kalıbı;
 * kaynak izi `SZHA8KGQ` kullanım satırı).
 *
 * Tik kümesine yalnız İŞLEM OLAN flush yazılır (binance.service tamponu her
 * flush'ta boşaltır) ⇒ "son tik yaşı" = Binance'te son işlemden geçen süre.
 * Tek 5 sn kuralı seyrek coinde zamanın yarısından çoğunu OFFLINE yapıyordu
 * (PAXG %52,6 · JUP %57,5 — Kasa 409). Sayı uydurulmadı, ÖLÇÜLDÜ:
 * `tools/kaynak-izi/coin_tazelik_olc.py` → `coin-tazelik-olcum.json`
 * (Binance aggTrades, son 24 tam saatin her saati; ölçüm 2026-10-02 19:07 UTC).
 * Kural: eşik = max(5 sn, p99 işlem aralığı → yukarı tam saniye); 100 işlem
 * aralığından 99'u eşikten kısa. 5 sn tabanı terminal/strike sayısı (`TAZE_MS`).
 *
 *   coin  p99 aralık   eşik    5 sn'de "yok" payı → eşikte
 *   BTC     1,1 sn     5 sn      %0,0 → %0,0
 *   ETH     2,5 sn     5 sn      %0,9 → %0,9
 *   SOL     3,9 sn     5 sn      %1,1 → %1,1
 *   JUP    38,8 sn    39 sn     %57,5 → %5,0
 *   PAXG   32,5 sn    33 sn     %52,6 → %5,9
 *
 * Eşiği geçen sessizlik yine dürüst OFFLINE'dır (yedek fiyat YOK). Literal
 * sayılar ölçüm dosyasıyla `tests/marketplace/coin-tazelik.test.ts`te
 * karşılaştırılır: ölçüm yeniden koşulup sayı değişirse test kırmızı, sessiz
 * güncelleme yok.
 */
export const COIN_TAZE_MS: Readonly<Record<IlanEdilenCoin, number>> = {
  BTC: 5_000,
  ETH: 5_000,
  SOL: 5_000,
  JUP: 39_000,
  PAXG: 33_000,
};

/** Bilinmeyen sembolde terminal tabanı (`TAZE_MS`) — kapsam dışı coin zaten 409. */
export const coinTazeMs = (sembol: IlanEdilenCoin): number => COIN_TAZE_MS[sembol] ?? TAZE_MS;

export interface CoinFiyatKaynagi {
  /** `[t - coinTazeMs(sembol), t]` aralığındaki SON tik ($/coin); yoksa null (OFFLINE). */
  olc(sembol: IlanEdilenCoin, t: number): Promise<OlculmusFiyat | null>;
}

type ZRangeIstemcisi = Pick<typeof redisClient, 'zRange'>;

export function coinFiyatKaynagi(r: ZRangeIstemcisi = redisClient, onek = CANLI_TIK_ONEKI): CoinFiyatKaynagi {
  return {
    async olc(sembol, t) {
      const [son] = await r.zRange(`${onek}:${sembol}:1s`, t, t - coinTazeMs(sembol), {
        BY: 'SCORE',
        REV: true,
        LIMIT: { offset: 0, count: 1 },
      });
      return son ? tikCoz(son) : null;
    },
  };
}
