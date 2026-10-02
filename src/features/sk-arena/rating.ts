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
 *  · LEAGUE · AROUND YOU (S5-c', 2026-10-02; prototip ArenaDuel.tsx:160,
 *    237-246 `leagueLadder` — orada tohumlu sahte adlar): GERÇEK dereceli
 *    oyuncular (`SkArenaRating` satırı olan = en az bir düello bitirmiş),
 *    ELO'na en yakın üstten ve alttan; bot üreticisi yok. Kimse yoksa boş.
 *    Kum havuzu hesabı (presenter) listede yoktur (`disla`, board ile aynı).
 */
import type { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import { disla } from '../sk-sunum/sunum.kumHavuzu';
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

/** Prototip `leagueLadder(seed, elo, size = 7)`: sen + altı komşu. */
export const LIG_KOMSU_SAYISI = 6;

export type LigSatiri = { userId: string; handle: string; elo: number; league: { id: string; name: string }; you: boolean };

/** Kum havuzu payı: komşu sorgusu her yönden bu kadar fazla satır okur, `disla` sonrası yine `n` kalsın. */
const KUM_PAYI = 8;

/**
 * ELO'na en yakın gerçek oyuncular: üstten ve alttan yarı yarıya (biri
 * eksikse öteki tamamlar), ELO azalan sırada, sen dahil. Komşu yoksa
 * `rows: []` (dürüst boş; sen yine `you` alanında). İki indeksli sorgu
 * (`SkArenaRating @@index([elo])`), tablo taranmaz.
 */
export async function ligCevresi(uid: string, n = LIG_KOMSU_SAYISI) {
  const ben = await derece(uid);
  const [ustHam, altHam] = await Promise.all([
    prisma.skArenaRating.findMany({
      where: { userId: { not: uid }, elo: { gte: ben.elo } },
      select: { userId: true, elo: true },
      orderBy: [{ elo: 'asc' }, { userId: 'asc' }],
      take: n + KUM_PAYI,
    }),
    prisma.skArenaRating.findMany({
      where: { userId: { not: uid }, elo: { lt: ben.elo } },
      select: { userId: true, elo: true },
      orderBy: [{ elo: 'desc' }, { userId: 'asc' }],
      take: n + KUM_PAYI,
    }),
  ]);
  const ust = await disla(ustHam); // yakından uzağa
  const alt = await disla(altHam); // yakından uzağa
  const yari = Math.floor(n / 2);
  const ustAl = Math.min(ust.length, Math.max(yari, n - alt.length));
  const altAl = Math.min(alt.length, n - ustAl);
  const secilen = [...ust.slice(0, ustAl), ...alt.slice(0, altAl)];
  const kullanicilar = secilen.length
    ? await prisma.user.findMany({ where: { id: { in: [...secilen.map((r) => r.userId), uid] } }, select: { id: true, username: true } })
    : [];
  const ad = new Map(kullanicilar.map((u) => [u.id, u.username]));
  const satir = (userId: string, elo: number, you: boolean): LigSatiri => {
    const l = leagueOf(elo);
    return { userId, handle: ad.get(userId) ?? '', elo, league: { id: l.id, name: l.name }, you };
  };
  const rows = secilen.length
    ? [...secilen.map((r) => satir(r.userId, r.elo, false)), satir(uid, ben.elo, true)].sort((a, b) => b.elo - a.elo || Number(b.you) - Number(a.you) || a.userId.localeCompare(b.userId))
    : [];
  return { you: { elo: ben.elo, league: { id: ben.league.id, name: ben.league.name }, rated: ben.wins + ben.losses + ben.draws > 0 }, rows };
}
