/**
 * Kurul satırına klavye kademesi + plus (M4 bağları · S5-c', 2026-10-02)
 *
 * Prototip kurul satırları `tier`/`plus` taşır (`sim/merge-fall.ts:193`,
 * `sim/arena.ts:171`; `Leaderboards.tsx:105,125` ve `:313` KeyboardIcon).
 * `board.reader` (S5-0; S6-c'nin dosyası) satırları `tier: null, plus: null`
 * doğurur — M2 `SkKeyboard` o tabanda yoktu. Artık var: satır sahibinin
 * KUŞANILMIŞ klavyesi (deneme süresi geçmiş / EMBER sayılmaz) okunur ve
 * satıra yazılır. Kuşanılmış klavyesi olmayan oyuncuda iki alan `null`
 * kalır (uydurulmaz). Okuyucunun kendisine dokunulmaz: zenginleştirme uç
 * katmanında, tek sorguyla (`rows` + `you`).
 */
import prisma from '../../core/config/db';
import type { Tier } from '../sk-klavye/keyboard.rules';
import { ENUM_TIER } from '../sk-klavye/klavye.service';
import type { Board } from './board.reader';

type KademeliSatir = { userId: string; tier: Tier | null; plus: number | null };

/** userId → kuşanılmış klavyenin kademesi/plus'ı (yalnız geçerli klavyesi olanlar). */
export async function kusanilmisKademeler(userIds: readonly string[], now: Date): Promise<Map<string, { tier: Tier; plus: number }>> {
  if (userIds.length === 0) return new Map();
  const rows = await prisma.skKeyboard.findMany({
    where: { userId: { in: [...new Set(userIds)] }, equipped: true, status: 'ACTIVE', OR: [{ trialEndsAt: null }, { trialEndsAt: { gt: now } }] },
    select: { userId: true, tier: true, plus: true },
  });
  return new Map(rows.map((r) => [r.userId, { tier: ENUM_TIER[r.tier], plus: r.plus }]));
}

/** Kurulun gösterilen satırlarına ve `you`ya kademe + plus. */
export async function kurulaKademe<R extends KademeliSatir>(b: Board<R>, now: Date): Promise<Board<R>> {
  const m = await kusanilmisKademeler([...b.rows.map((r) => r.userId), ...(b.you ? [b.you.userId] : [])], now);
  const yaz = (r: R): R => {
    const k = m.get(r.userId);
    return { ...r, tier: k?.tier ?? null, plus: k?.plus ?? null };
  };
  return { ...b, rows: b.rows.map(yaz), you: b.you ? yaz(b.you) : null };
}
