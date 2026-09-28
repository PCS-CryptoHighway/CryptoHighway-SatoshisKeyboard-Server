/**
 * SK CANLI YAYIN — tek kanal, tek WS konusu (M3 · S4-A, 2026-09-28)
 *
 * `leaderboard.channel.ts` emsali: yayıncı (SK servisleri) ile abone
 * (`sockets/wssOnline.ts`) farklı katmanlarda; kanal adı bir yerde durur ki
 * bir gün yayın sessizce boşluğa gitmesin.
 *
 * Sözleşme (M3-MIMARI-NOTU §4.3): istemci WS'de `sk` konusuna abone olur;
 * her kare `{ type: 'sk:update', payload: { tur, ...alanlar, at } }`.
 * Alt türler: `sk:arcade {poolId, roundId, status}` · `sk:event` ·
 * `sk:token {launchId, seq}` · `sk:manip {instrument}` · `sk:flow` ·
 * `sk:cutoff {windowStart}` · `sk:legend` · `sk:vote`. Kare GİZLİ VERİ
 * TAŞIMAZ (bakiye, başkasının girişi yok): istemci REST'ten yeniden okur.
 *
 * Öteki M3 dilimleri `wssOnline.ts`e dokunmaz; yalnız `yayinla()` çağırır.
 *
 * ⚠ Yayın en iyi çabadır: Redis kapalıysa uyarı loglanır, iş akışı
 *   (kilit/uzlaşma/ödeme) DURMAZ — kare bir bildirimdir, defter değil.
 */
import logger from '../../core/config/logger';
import { publisher } from '../../core/config/redis';

export const SK_YAYIN_KANALI = 'sk:update';
export const SK_WS_KONUSU = 'sk';
export const SK_WS_KARE_TURU = 'sk:update';

export type SkYayinTuru =
  | 'sk:arcade'
  | 'sk:event'
  | 'sk:token'
  | 'sk:manip'
  | 'sk:flow'
  | 'sk:cutoff'
  | 'sk:legend'
  | 'sk:vote';

export type SkYayinKaresi = { type: typeof SK_WS_KARE_TURU; payload: { tur: SkYayinTuru; at: string } & Record<string, unknown> };

export async function yayinla(tur: SkYayinTuru, alanlar: Record<string, unknown>, now: Date = new Date()): Promise<void> {
  const kare: SkYayinKaresi = { type: SK_WS_KARE_TURU, payload: { ...alanlar, tur, at: now.toISOString() } };
  try {
    if (!publisher.isOpen) return;
    await publisher.publish(SK_YAYIN_KANALI, JSON.stringify(kare));
  } catch (error) {
    logger.warn('sk.yayin.failed', { tur, error: String((error as Error)?.message ?? error) });
  }
}
