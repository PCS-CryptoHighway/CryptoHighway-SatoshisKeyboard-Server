/**
 * Events'in canlı fiyatı — strike/arcade ile AYNI okuyucu (`strike.fiyat`),
 * sembol başına kendi anahtarı: `market:ticks:<SYMBOL>:1s` (Binance raw
 * trade akışı, `market/binance.service.ts`, 500 ms flush, ≤ 5 sn taze).
 * Akışı olmayan sembolün anahtarı boştur → fiyat `null` → piyasa KURULMAZ,
 * giriş PRICE_OFFLINE, çözüm VOID + iade. Fiyat uydurulmaz.
 *
 * Testler bu modülü `jest.mock` ile kendi anahtar önekine yönlendirir;
 * canlı `market:ticks:*` anahtarına ASLA yazmaz.
 */
import redisClient from '../../core/config/redis';
import { redisFiyatKaynagi, type StrikeFiyatKaynagi } from '../sk-onboarding/strike.fiyat';

export const tikAnahtari = (symbol: string) => `market:ticks:${symbol}:1s`;

/** Sembol → o sembolün canlı fiyat okuyucusu. */
export type EtkinlikFiyatSecici = (symbol: string) => StrikeFiyatKaynagi;

export function etkinlikFiyatKaynagi(r: Parameters<typeof redisFiyatKaynagi>[0] = redisClient): EtkinlikFiyatSecici {
  return (symbol) => redisFiyatKaynagi(r, tikAnahtari(symbol));
}
