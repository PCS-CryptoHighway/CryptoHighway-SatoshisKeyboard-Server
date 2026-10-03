/**
 * board.reader — M4 oyunlarının kurul okuması, GERÇEK satırlardan (M4 · S5-0, 2026-09-29).
 *
 * M4-MIMARI-NOTU §3.7: M3'ün kesim koşucusu (`sk-kesim`, `SkLaneEntry`) M4
 * tablolarını BU arayüzle okur; M4 `SkLaneEntry`ye yazmaz. İmza prototipin
 * `lfaBoard` / `mergeFallBoard` / `arenaBoard` (`sk-prototype/src/sim/{lfa,
 * merge-fall,arena}.ts`) dönüşüyle aynı: `{ rows, you, total }`. Fark:
 *   • Bot YOK (prototipin 1.200 sahte oyuncusu taşınmadı, KARAR "kurgusal
 *     piyasa yapıcı yok"): satırlar yalnız bitmiş (DONE) gerçek koşulardır.
 *     Kimse oynamadıysa `rows: []`, `total: 0` — dürüst boş.
 *   • Satır `userId` taşır (kesim ödülü kişiye yazılır); `tier`/`plus`
 *     klavyenin (M2 `SkKeyboard`). LFK kurulu onları burada doldurur
 *     (`kurul.kademe.kurulaKademe`, 2026-10-02); Merge Fall/Arena aynı
 *     yardımcıyı uç katmanında çağırır. Kuşanılmış klavyesi olmayan → `null`.
 * Puan anlamı prototip `screens/Leaderboards.tsx:103-123` ile aynı:
 *   LFK = günün EN İYİ koşu puanı (LASER + LSA), `runs` = koşu sayısı ·
 *   Merge Fall = EN İYİ skor, `games` · Arena = maç puanlarının TOPLAMI
 *   (düello + royale koltuğu), `matches`.
 * Sıra: puan azalan, eşitlikte o puana ilk ulaşan önde, sonra `userId`.
 */
import prisma from '../../core/config/db';
import { disla } from '../sk-sunum/sunum.kumHavuzu';
import { kurulaKademe } from './kurul.kademe';
import type { Tier } from '../sk-klavye/keyboard.rules';

/** Kurul penceresi: [dayStart, now). */
export type BoardArgs = { dayStart: Date; now: Date; viewerId?: string | null; top?: number };

type Ortak = { rank: number; userId: string; handle: string; tier: Tier | null; plus: number | null; you: boolean };
export type LfkBoardRow = Ortak & { score: number; runs: number };
export type MergeFallBoardRow = Ortak & { score: number; games: number };
export type ArenaBoardRow = Ortak & { points: number; matches: number };
export type Board<R> = { rows: R[]; you: R | null; total: number };

type Ham = { userId: string; deger: number; adet: number; ilkAn: number };

function birlestir(parcalar: Ham[], toplamMi: boolean): Ham[] {
  const m = new Map<string, Ham>();
  for (const p of parcalar) {
    const o = m.get(p.userId);
    if (!o) m.set(p.userId, { ...p });
    else if (toplamMi) m.set(p.userId, { userId: p.userId, deger: o.deger + p.deger, adet: o.adet + p.adet, ilkAn: Math.max(o.ilkAn, p.ilkAn) });
    else {
      const iyi = p.deger > o.deger || (p.deger === o.deger && p.ilkAn < o.ilkAn) ? p : o;
      m.set(p.userId, { userId: p.userId, deger: iyi.deger, adet: o.adet + p.adet, ilkAn: iyi.ilkAn });
    }
  }
  return [...m.values()];
}

async function kurul<R>(ham: Ham[], args: BoardArgs, satir: (o: Ortak, h: Ham) => R): Promise<Board<R>> {
  const sirali = (await disla(ham)).sort((a, b) => b.deger - a.deger || a.ilkAn - b.ilkAn || a.userId.localeCompare(b.userId)); // M5 · S6-c: kum havuzu yok
  const top = args.top ?? 20;
  const gosterilen = sirali.slice(0, top);
  const benIndeks = args.viewerId ? sirali.findIndex((h) => h.userId === args.viewerId) : -1;
  const adlar = new Set(gosterilen.map((h) => h.userId));
  if (benIndeks >= 0) adlar.add(sirali[benIndeks]!.userId);
  const kullanicilar = adlar.size
    ? await prisma.user.findMany({ where: { id: { in: [...adlar] } }, select: { id: true, username: true } })
    : [];
  const ad = new Map(kullanicilar.map((u) => [u.id, u.username]));
  const yap = (h: Ham, i: number): R =>
    satir({ rank: i + 1, userId: h.userId, handle: ad.get(h.userId) ?? '', tier: null, plus: null, you: h.userId === args.viewerId }, h);
  return {
    rows: gosterilen.map(yap),
    you: benIndeks >= 0 ? yap(sirali[benIndeks]!, benIndeks) : null,
    total: sirali.length,
  };
}

/** LFK kurulu: LASER koşuları (`SkLfkRun`) + LSA seansları (`SkFocusSession`), DONE. */
export async function lfkBoard(args: BoardArgs): Promise<Board<LfkBoardRow>> {
  const pencere = { gte: args.dayStart, lt: args.now };
  const [laser, odak] = await Promise.all([
    prisma.skLfkRun.findMany({ where: { status: 'DONE', finishedAt: pencere }, select: { userId: true, points: true, finishedAt: true } }),
    prisma.skFocusSession.findMany({ where: { status: 'DONE', endsAt: pencere }, select: { userId: true, points: true, endsAt: true } }),
  ]);
  const ham = birlestir(
    [
      ...laser.map((r) => ({ userId: r.userId, deger: r.points ?? 0, adet: 1, ilkAn: r.finishedAt!.getTime() })),
      ...odak.map((r) => ({ userId: r.userId, deger: r.points ?? 0, adet: 1, ilkAn: r.endsAt.getTime() })),
    ],
    false,
  );
  return kurulaKademe(await kurul(ham, args, (o, h) => ({ ...o, score: h.deger, runs: h.adet })), args.now);
}

/** SK Merge Fall kurulu (`SkMergeFallGame`, DONE; VOID sayılmaz). */
export async function mergeFallBoard(args: BoardArgs): Promise<Board<MergeFallBoardRow>> {
  const oyunlar = await prisma.skMergeFallGame.findMany({
    where: { status: 'DONE', finishedAt: { gte: args.dayStart, lt: args.now } },
    select: { userId: true, score: true, finishedAt: true },
  });
  const ham = birlestir(oyunlar.map((g) => ({ userId: g.userId, deger: g.score ?? 0, adet: 1, ilkAn: g.finishedAt!.getTime() })), false);
  return kurul(ham, args, (o, h) => ({ ...o, score: h.deger, games: h.adet }));
}

/** Arena kurulu: biten düellolar (iki taraf) + royale koltukları (DONE royale). */
export async function arenaBoard(args: BoardArgs): Promise<Board<ArenaBoardRow>> {
  const pencere = { gte: args.dayStart, lt: args.now };
  const [dueller, koltuklar] = await Promise.all([
    prisma.skDuel.findMany({
      where: { status: 'DONE', endsAt: pencere },
      select: { aUserId: true, bUserId: true, pointsA: true, pointsB: true, endsAt: true },
    }),
    prisma.skRoyaleSeat.findMany({
      where: { royale: { status: 'DONE', slotAt: pencere } },
      select: { userId: true, points: true, royale: { select: { slotAt: true } } },
    }),
  ]);
  const ham = birlestir(
    [
      ...dueller.flatMap((d) => [
        { userId: d.aUserId, deger: d.pointsA ?? 0, adet: 1, ilkAn: d.endsAt.getTime() },
        { userId: d.bUserId, deger: d.pointsB ?? 0, adet: 1, ilkAn: d.endsAt.getTime() },
      ]),
      ...koltuklar.map((k) => ({ userId: k.userId, deger: k.points ?? 0, adet: 1, ilkAn: k.royale.slotAt.getTime() })),
    ],
    true,
  );
  return kurul(ham, args, (o, h) => ({ ...o, points: h.deger, matches: h.adet }));
}
