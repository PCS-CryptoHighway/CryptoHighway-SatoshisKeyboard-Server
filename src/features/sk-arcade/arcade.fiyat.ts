/**
 * Arcade'in çok piyasalı fiyat kaynağı (M3 · S4-A, 2026-09-28)
 *
 * Strike'ın okuyucusu (`sk-onboarding/strike.fiyat.ts`) TEK anahtar okur
 * (`market:ticks:BTC:1s`). Arcade yayındaki havuzlarda yalnız ilan edilen
 * coinleri sorar (BTC · SOL · ETH · JUP · GOLD/PAXG); her
 * piyasa `binance.service` / `coingecko.proxy.job`'un yazdığı
 * `market:ticks:<MARKET>:1s` kümesinden, AYNI tazelik kuralıyla (≤ 5 sn)
 * okunur. Okuyucu piyasa başına bir kez kurulur.
 *
 *  · Anahtarı yazılmayan piyasa (akış o an sunucuda yoksa) `null` döner →
 *    havuz `live:false`, giriş `PRICE_OFFLINE`. Akış geldiği gün havuz
 *    kendiliğinden açılır; burada değişecek bir şey yok.
 *  · Kapsam dışı piyasalar (`SIM:`, hisse/şirket, KEYS · H2O) hiç sorulmaz —
 *    yayında değiller (`arcade-tur.rules` › KAPSAM, 2026-10-01).
 *
 * Testler `strike.fiyat.redisFiyatKaynagi`yi mock'layıp bütün piyasaları
 * kendi test anahtarına yönlendirir; canlı `market:ticks:*` anahtarına
 * yazılmaz.
 */
import redisClient from '../../core/config/redis';
import { redisFiyatKaynagi, type OlculmusFiyat, type StrikeFiyatKaynagi } from '../sk-onboarding/strike.fiyat';
import type { ArcadeMarketId } from './arcade-tur.rules';

export const pazarTikAnahtari = (market: ArcadeMarketId | string) => `market:ticks:${market}:1s`;

export interface ArcadeFiyatKaynagi {
  /** `market`in `t` anındaki fiyatı: `[t - TAZE_MS, t]` aralığındaki son tik; yoksa null. */
  olc(market: ArcadeMarketId, t: number): Promise<OlculmusFiyat | null>;
}

type ZRangeIstemcisi = Parameters<typeof redisFiyatKaynagi>[0];

export function redisArcadeKaynagi(r: ZRangeIstemcisi = redisClient): ArcadeFiyatKaynagi {
  const okuyucular = new Map<string, StrikeFiyatKaynagi>();
  return {
    olc(market, t) {
      let k = okuyucular.get(market);
      if (!k) {
        k = redisFiyatKaynagi(r, pazarTikAnahtari(market));
        okuyucular.set(market, k);
      }
      return k.olc(t);
    },
  };
}
