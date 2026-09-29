/**
 * Merge Fall'ın BTC örnekleri — sunucu KENDİ ölçer (M4 · S5-b; not §2.2 · §4.5 · §9 D5).
 *
 * Kaynak: `binance.service` Binance trade akışını 500 ms'de bir
 * `market:ticks:BTC:1s` sıralı kümesine yazar (skor = flush anı ms, değer
 * `"<ms>:<fiyat>"`, 10 dk saklanır). Strike/terminal/arcade ile AYNI küme,
 * AYNI tazelik (`TAZE_MS` 5 sn). Not "Redis `market:price`" diyordu; o adla
 * anahtar yok — canlı fiyatın tek sunucu kaydı bu küme (ölçüldü 2026-09-29).
 *   · `proxy:price:*` DEĞİL (60 sn TTL, akış kapalıyken CoinGecko cron'u yazar).
 *   · İstemcinin hız/oynaklık iddiası HİÇ okunmaz.
 *
 * Okuyucu Redis istemcisini ve anahtarı PARAMETRE alır: testler canlı
 * `market:ticks:*` anahtarına ASLA yazmaz.
 */
import redisClient from '../../core/config/redis';
import { BTC_TIK_ANAHTARI, TAZE_MS, tikCoz, type OlculmusFiyat } from '../sk-onboarding/strike.fiyat';
import type { MfSample } from './replay.rules';

export { TAZE_MS };

/** Kümenin saklama süresi (`binance.service` `TICK_RETENTION['1s']`); daha eskisi okunamaz. */
export const TIK_SAKLAMA_MS = 10 * 60_000;

export interface MergeFallFiyatKaynagi {
  /** `[t - TAZE_MS, t]` aralığındaki SON tik; yoksa null (OFFLINE). */
  olc(t: number): Promise<OlculmusFiyat | null>;
  /** `[from, to]` aralığındaki bütün tikler, saniyede bir (her saniyenin sonuncusu), eskiden yeniye. */
  aralik(from: number, to: number): Promise<MfSample[]>;
}

type ZRangeIstemcisi = Pick<typeof redisClient, 'zRange'>;

/** Saniyede bir örnek: aynı saniyenin son tiki kalır (istemcinin 1 sn örneklemesiyle aynı sıklık). */
export function saniyeyeIndir(ornekler: readonly MfSample[]): MfSample[] {
  const son = new Map<number, MfSample>();
  for (const o of ornekler) son.set(Math.floor(o.t / 1_000), o);
  return [...son.values()].sort((a, b) => a.t - b.t);
}

export function redisMergeFallKaynagi(r: ZRangeIstemcisi = redisClient, anahtar = BTC_TIK_ANAHTARI): MergeFallFiyatKaynagi {
  return {
    async olc(t) {
      const [son] = await r.zRange(anahtar, t, t - TAZE_MS, { BY: 'SCORE', REV: true, LIMIT: { offset: 0, count: 1 } });
      return son ? tikCoz(son) : null;
    },
    async aralik(from, to) {
      if (to < from) return [];
      const ham = await r.zRange(anahtar, from, to, { BY: 'SCORE' });
      const ornekler: MfSample[] = [];
      for (const d of ham) {
        const f = tikCoz(d);
        if (f) ornekler.push({ t: f.at, price: f.price });
      }
      return saniyeyeIndir(ornekler);
    },
  };
}
