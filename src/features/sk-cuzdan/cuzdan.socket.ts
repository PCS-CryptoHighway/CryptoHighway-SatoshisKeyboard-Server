/**
 * `sk:wallet` DÜRTÜSÜ (M2 · S2-a, `M2-MIMARI-NOTU.md` §4.7)
 *
 * Bir DÜRTMEDİR, yükleme değil (Clash kanalı emsali): bakiye değişti →
 * istemci `GET /sk/wallet`i yeniden okur. Olay bakiye TAŞIMAZ; gerçek tek
 * yerde (REST) kalır, ikinci bir kopya bir gün ayrışmaz.
 *
 * Ateşle-unut: yayın düşerse para akışı durmaz; oyuncu çevrimdışıysa kanal
 * hiçbir şey yapmaz (REST gerçeği taşır). Bayrak kapısı tekrarlanmaz — yalnız
 * bayrak-kapılı yollardan çağrılır.
 */
import { publisher } from '../../core/config/redis';
import logger from '../../core/config/logger';

export const SK_WALLET_CHANNEL = 'sk:wallet';

export type SkCuzdanDurtuSebebi =
  | 'starterPack' // h.34 paketi indi
  | 'starterKit' //  G4 kiti indi
  | 'forge' //       S2-b
  | 'pack' //        S2-c
  | 'streak' //      S2-d
  | 'trial' //       S2-d (kuşanılmış klavye değişti)
  | 'quest' //       S2-d
  | 'topup'; //      S2-e

export type SkCuzdanDurtusu = { userId: string; reason: SkCuzdanDurtuSebebi };

export function skCuzdanDurt(userId: string, reason: SkCuzdanDurtuSebebi): void {
  void publisher
    .publish(SK_WALLET_CHANNEL, JSON.stringify({ type: 'SK_WALLET', payload: { userId, reason } }))
    .catch((e) => logger.warn(`sk:wallet dürtüsü düştü: ${String(e)}`));
}
