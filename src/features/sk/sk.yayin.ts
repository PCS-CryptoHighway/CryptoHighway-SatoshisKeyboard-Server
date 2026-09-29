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
  | 'sk:vote'
  // M4 · S5-0 (2026-09-29): maç olayları — `sk:arena {matchId, kind}` ·
  // `sk:lfk {matchId (= SkFocusSession.id), kind}`. Yönlü yayınlanır
  // (aşağıda `skDegisti`).
  | 'sk:arena'
  | 'sk:lfk';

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

// ═══════════════════════════════════════════════════════════════════════════
// M4 · S5-0 (2026-09-29) — MAÇ ODALARI + `sk:change` DÜRTMESİ
//
// M4-MIMARI-NOTU §4.3 `'sk'` konusu + dinamik `skRooms` + Redis `sk:change`
// ister. Konu ve kanal M3 (S4-A) ile ZATEN var → ikinci mekanizma KURULMAZ:
// M4'ün dürtmesi aynı `sk:update` kanalına, aynı kare biçimiyle biner; yalnız
// kanal zarfına bir YÖNLENDİRME (`yon`) eklenir. `wssOnline.ts` `yon`u okur,
// kareden ÇIKARIR ve kareyi yalnız alıcılara iletir. `yon`suz (M3) kareler
// eskisi gibi bütün `sk` abonelerine gider.
//
// Oda `sk:match:<id>` (düello / royale / odak seansı); istemci ekran
// görünürken `subscribe {topics:['sk'], skRooms:[oda]}` ile girer,
// kaybolurken `unsubscribe {skRooms:[oda]}` ile çıkar (iOS F kuralı).
// Kare GİZLİ VERİ TAŞIMAZ (yalnız matchId + kind): odaya kimin girdiği
// yetki sorusu değildir, istemci REST'ten (kimlikli) yeniden okur.
// ═══════════════════════════════════════════════════════════════════════════

export const SK_ODA_ONEKI = 'sk:match:';
const SK_ODA_DESENI = /^sk:match:[A-Za-z0-9_-]{1,64}$/;
/** Bir soketin aynı anda açık tutabileceği oda sayısı (bir ekran bir maç). */
export const SK_SOKET_ODA_SINIRI = 4;

export type SkArenaOlayi = 'queued' | 'matched' | 'tick' | 'ended' | 'royale_lobby' | 'royale_out' | 'royale_cancelled';
export type SkLfkOlayi = 'ended';

/** Kanal zarfındaki yönlendirme: `room` üyelerine VE/VEYA `to` kullanıcılarına. */
export type SkYonlendirme = { room?: string; to?: readonly string[] };

export function skOdasi(matchId: string): string {
  return `${SK_ODA_ONEKI}${matchId}`;
}

export function skOdaGecerliMi(oda: unknown): oda is string {
  return typeof oda === 'string' && SK_ODA_DESENI.test(oda);
}

/**
 * Saf yönlendirme kararı (wssOnline fanout'u bunu çağırır; test edilebilir).
 * `sk` konusuna abone olmayan hiçbir kare almaz. `yon` yoksa bütün `sk`
 * aboneleri alır (M3 davranışı). `yon` varsa: `to` içindeki kullanıcı YA DA
 * `room` üyesi soket alır; ikisi de boşsa kimse almaz (boşluğa yayın
 * herkese yayın DEĞİLDİR).
 */
export function skKaresiAlicisiMi(
  soket: { uid?: string; subscriptions?: ReadonlySet<string>; skRooms?: ReadonlySet<string> },
  yon: SkYonlendirme | undefined,
): boolean {
  if (!soket.subscriptions?.has(SK_WS_KONUSU)) return false;
  if (!yon) return true;
  if (soket.uid && yon.to?.includes(soket.uid)) return true;
  if (yon.room && soket.skRooms?.has(yon.room)) return true;
  return false;
}

/**
 * M4'ün `sk:change` dürtmesi (clash.socket `clash:change` ikizi): servis
 * durum değişince çağırır; istemci kareyi görünce REST'ten yeniden okur.
 * En iyi çaba (`yayinla` ile aynı): Redis kapalıysa iş akışı DURMAZ.
 */
export async function skDegisti(
  tur: 'sk:arena' | 'sk:lfk',
  alanlar: { matchId: string; kind: SkArenaOlayi | SkLfkOlayi } & Record<string, unknown>,
  yon: SkYonlendirme = { room: skOdasi(alanlar.matchId) },
  now: Date = new Date(),
): Promise<void> {
  const kare = { type: SK_WS_KARE_TURU, payload: { ...alanlar, tur, at: now.toISOString() }, yon };
  try {
    if (!publisher.isOpen) return;
    await publisher.publish(SK_YAYIN_KANALI, JSON.stringify(kare));
  } catch (error) {
    logger.warn('sk.yayin.failed', { tur, error: String((error as Error)?.message ?? error) });
  }
}
