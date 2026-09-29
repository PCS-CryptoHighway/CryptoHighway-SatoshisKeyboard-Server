/**
 * ELO ve lig — `SkArenaRating` (M4 · S5-c, 2026-09-29; not §2.3 · §3.2)
 *
 *  · Satır yoksa oyuncu 1200 / `leagueOf(1200)`'dır (prototip `ARENA.eloStart`);
 *    satır ilk sonuçta doğar. Lig sütunu türetilmiştir, her yazımda
 *    `leagueOf(elo).id` ile yeniden hesaplanır (şemanın "copper" varsayılanı
 *    yalnız satırsız kayıt içindir; okuma yolu her zaman `leagueOf`).
 *  · KORUNUM: bir düellonun iki deltası TEK sayıdan türer — `dB = −dA`.
 *    İki bağımsız `eloDelta` çağrısı yalnız tam ½ kesirde ayrışır
 *    (`Math.round(0.5) = 1`, `Math.round(−0.5) = −0`; 1000–1400 tamsayı
 *    ELO'larda ölçüldü: 0 ayrışma). Kabul ölçütü "ELO toplamı 0" yine de
 *    burada, tesadüfe değil koda bağlı.
 *  · Yalnız DÜELLO ELO oynatır (prototip: royale ELO'ya dokunmaz).
 */
import type { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import { ARENA, eloDelta, leagueOf, type ArenaOutcome, type League } from './arena.rules';

export type Derece = { userId: string; elo: number; league: League; wins: number; losses: number; draws: number };

type Tx = Prisma.TransactionClient;

export function varsayilanDerece(userId: string): Derece {
  return { userId, elo: ARENA.eloStart, league: leagueOf(ARENA.eloStart), wins: 0, losses: 0, draws: 0 };
}

export async function derece(userId: string, tx: Tx | typeof prisma = prisma): Promise<Derece> {
  const r = await tx.skArenaRating.findUnique({ where: { userId } });
  if (!r) return varsayilanDerece(userId);
  return { userId, elo: r.elo, league: leagueOf(r.elo), wins: r.wins, losses: r.losses, draws: r.draws };
}

export async function dereceler(userIds: readonly string[]): Promise<Map<string, Derece>> {
  const rows = await prisma.skArenaRating.findMany({ where: { userId: { in: [...userIds] } } });
  const m = new Map(userIds.map((id) => [id, varsayilanDerece(id)]));
  for (const r of rows) m.set(r.userId, { userId: r.userId, elo: r.elo, league: leagueOf(r.elo), wins: r.wins, losses: r.losses, draws: r.draws });
  return m;
}

/** Düello sonucu: A'nın bakışıyla `outcome`; dönen deltalar toplamı SIFIR. */
export function duelloDeltalari(eloA: number, eloB: number, outcomeA: ArenaOutcome): { dA: number; dB: number } {
  const dA = eloDelta(eloA, eloB, outcomeA);
  return { dA, dB: -dA };
}

/** Tek oyuncunun derecesini işler (transaction içinde; `elo` artımsal, lig türetilir). */
export async function dereceYaz(tx: Tx, userId: string, delta: number, outcome: ArenaOutcome): Promise<Derece> {
  const onceki = await derece(userId, tx);
  const elo = onceki.elo + delta;
  const sonuc = outcome === 1 ? { wins: 1 } : outcome === 0 ? { losses: 1 } : { draws: 1 };
  const r = await tx.skArenaRating.upsert({
    where: { userId },
    create: { userId, elo, league: leagueOf(elo).id, wins: sonuc.wins ?? 0, losses: sonuc.losses ?? 0, draws: sonuc.draws ?? 0 },
    update: {
      elo,
      league: leagueOf(elo).id,
      ...(sonuc.wins ? { wins: { increment: 1 } } : {}),
      ...(sonuc.losses ? { losses: { increment: 1 } } : {}),
      ...(sonuc.draws ? { draws: { increment: 1 } } : {}),
    },
  });
  return { userId, elo: r.elo, league: leagueOf(r.elo), wins: r.wins, losses: r.losses, draws: r.draws };
}

export function dereceDto(d: Derece) {
  return { elo: d.elo, league: { id: d.league.id, name: d.league.name, from: d.league.from }, wins: d.wins, losses: d.losses, draws: d.draws };
}
