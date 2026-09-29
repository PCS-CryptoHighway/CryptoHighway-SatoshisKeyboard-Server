/**
 * M4 · S5-0 SÖZLEŞME NÖBETİ (2026-09-29, dal `sk-m4`) — M4-MIMARI-NOTU §3 · §4.3 · §7.
 *
 *  C1 — göç YALNIZ EKLEME: DROP/RENAME/ALTER COLUMN/UPDATE/DELETE 0; ALTER
 *       TABLE yalnız `ActiveMission` + `Mergefall`a `ADD COLUMN IF NOT EXISTS`;
 *       her CREATE idempotent. VAKUM: kural gerçekten ayırt ediyor.
 *  C2 — DB'de yeni sütunlar boş-olabilir ya da varsayılanlı; dokuz tablo var.
 *  C3 — dört bayrak tohumda, KAPALI doğar; boş tabloda tohum → hepsi kapalı.
 *  C4 — MODULE_BUILT → bayrak: kapalıyken dört M4 modülü kapalı, öteki
 *       modüller etkilenmez; `visiblePath()` prototip paritesi bozulmaz.
 *  C5 — sekiz mutasyon türü (derleme zamanı birliği + sayım).
 *  C6 — DB tur-dönüşü: dokuz tablo + iki sütun yazılır/okunur; varsayılanlar
 *       (ELO 1200 · copper · UNITY_13 · OPEN · LOBBY).
 *  C7 — `board.reader`: gerçek satırlardan sıra, `you`, `total`; VOID
 *       sayılmaz; kimse oynamadıysa dürüst boş.
 *  C8 — `btc-fall.rules.ts`: puan tablosu 1.3 sunucu tablosuyla aynı;
 *       tohumlu zar belirlenimci ve ağırlıklara uyar; güç puanları.
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import { PHASE_FLAG_SEED, seedPhaseFlags } from '../../src/features/configuration/feature-flag.service';
import type { EconomyMutationKind } from '../../src/features/memoryCore/economy.service';
import { MERGEFALL_TIER_SCORES } from '../../src/features/photon/mergefall/mergefall.config';
import { arenaBoard, lfkBoard, mergeFallBoard } from '../../src/features/sk-arena/board.reader';
import {
  BTC_FALL,
  BTC_FALL_TIERS,
  dropTier,
  mergePoints,
  openingTier,
  powerPoints,
  tierPoints,
} from '../../src/features/sk-arena/btc-fall.rules';
import { MODULE_BUILT, MODULE_FLAG, modulAcikMi, type ModuleId } from '../../src/features/sk-cekirdek/sk.config';
import { visiblePath } from '../../src/features/sk-ilerleme/trial.rules';
import { resetDatabase } from '../utils/resetDatabase';

const M4_BAYRAKLARI = ['SK_LFK_ENABLED', 'SK_MERGE_FALL_ENABLED', 'SK_ARENA_ENABLED', 'SK_BTC_FALL_ENABLED'];
const GOC = path.join(process.cwd(), 'prisma/migrations/20261009120000_sk_m4/migration.sql');
const YENI_TABLOLAR = [
  'SkLfkItem', 'SkLfkRun', 'SkFocusSession', 'SkMergeFallGame', 'SkArenaRating',
  'SkArenaQueue', 'SkDuel', 'SkRoyale', 'SkRoyaleSeat',
];

/** Göç metninde add-only ihlali (yorumlar çıkarılır). */
function ihlaller(sql: string): string[] {
  const govde = sql.replace(/^\s*--.*$/gm, '');
  const out: string[] = [];
  if (/\bDROP\b/i.test(govde)) out.push('DROP');
  if (/\bRENAME\b/i.test(govde)) out.push('RENAME');
  if (/ALTER\s+COLUMN/i.test(govde)) out.push('ALTER COLUMN');
  if (/^\s*UPDATE\s/im.test(govde)) out.push('UPDATE');
  if (/DELETE\s+FROM/i.test(govde)) out.push('DELETE');
  if (/\bTRUNCATE\b/i.test(govde)) out.push('TRUNCATE');
  for (const m of govde.matchAll(/ALTER TABLE "(\w+)"\s+(ADD COLUMN IF NOT EXISTS|ADD CONSTRAINT)/g)) {
    if (m[2] === 'ADD COLUMN IF NOT EXISTS' && !['ActiveMission', 'Mergefall'].includes(m[1]!)) out.push(`sütun ${m[1]}`);
  }
  const alterSayisi = (govde.match(/ALTER TABLE/g) ?? []).length;
  const bilinen = (govde.match(/ALTER TABLE "\w+"\s+(ADD COLUMN IF NOT EXISTS|ADD CONSTRAINT)/g) ?? []).length;
  if (alterSayisi !== bilinen) out.push('tanınmayan ALTER TABLE');
  if (/ADD COLUMN(?! IF NOT EXISTS)/.test(govde)) out.push('idempotent olmayan ADD COLUMN');
  if (/CREATE TABLE(?! IF NOT EXISTS)/.test(govde)) out.push('idempotent olmayan CREATE TABLE');
  if (/CREATE (UNIQUE )?INDEX(?! IF NOT EXISTS)/.test(govde)) out.push('idempotent olmayan CREATE INDEX');
  return out;
}

describe('C1 · göç yalnız ekleme', () => {
  const sql = fs.readFileSync(GOC, 'utf-8');

  it('ihlal 0; dokuz CREATE TABLE, iki ALTER TABLE ADD COLUMN', () => {
    expect(ihlaller(sql)).toEqual([]);
    expect((sql.match(/CREATE TABLE IF NOT EXISTS/g) ?? []).length).toBe(9);
    expect([...sql.matchAll(/ALTER TABLE "(\w+)" ADD COLUMN/g)].map((m) => m[1])).toEqual(['ActiveMission', 'Mergefall']);
  });

  it('VAKUM · kural ayırt ediyor', () => {
    expect(ihlaller('ALTER TABLE "User" DROP COLUMN "x";')).toContain('DROP');
    expect(ihlaller('ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "x" TEXT;')).toContain('sütun User');
    expect(ihlaller('ALTER TABLE "Mergefall" ALTER COLUMN "score" TYPE BIGINT;')).toEqual(
      expect.arrayContaining(['ALTER COLUMN', 'tanınmayan ALTER TABLE']),
    );
    expect(ihlaller('UPDATE "Mergefall" SET "score" = 0;')).toContain('UPDATE');
  });
});

describe('DB', () => {
  beforeAll(async () => {
    await resetDatabase();
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('C2 · yeni sütunlar boş-olabilir ya da varsayılanlı; dokuz tablo var', async () => {
    const sutunlar = await prisma.$queryRaw<{ table_name: string; column_name: string; is_nullable: string; column_default: string | null }[]>`
      SELECT table_name, column_name, is_nullable, column_default FROM information_schema.columns
      WHERE (table_name = 'ActiveMission' AND column_name IN ('matchContext', 'matchId'))
         OR (table_name = 'Mergefall' AND column_name IN ('rulesVersion', 'seed', 'eventsJson', 'serverScore', 'voidReason'))
      ORDER BY table_name, column_name`;
    expect(sutunlar).toHaveLength(7);
    for (const s of sutunlar) expect(s.is_nullable === 'YES' || s.column_default !== null).toBe(true);
    expect(sutunlar.find((s) => s.column_name === 'rulesVersion')!.column_default).toContain('UNITY_13');
    const tablolar = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY(${YENI_TABLOLAR})`;
    expect(tablolar.map((t) => t.table_name).sort()).toEqual([...YENI_TABLOLAR].sort());
  });

  it('C3 · dört bayrak tohumda, kapalı doğar', async () => {
    const tohum = PHASE_FLAG_SEED.filter((f) => M4_BAYRAKLARI.includes(f.key));
    expect(tohum.map((f) => f.key)).toEqual(M4_BAYRAKLARI);
    for (const f of tohum) expect(f.description.toLocaleLowerCase('tr')).toContain('kapalı doğar');
    await prisma.featureFlag.deleteMany({});
    await seedPhaseFlags();
    const satirlar = await prisma.featureFlag.findMany({ where: { key: { in: M4_BAYRAKLARI } } });
    expect(satirlar).toHaveLength(4);
    for (const r of satirlar) expect(r.enabled).toBe(false);
  });

  it('C6 · dokuz tablo + iki sütun: yazılır, okunur, varsayılanlar', async () => {
    for (const id of ['m4-u-a', 'm4-u-b', 'm4-u-c']) {
      await prisma.user.create({
        data: {
          id, username: id, email: null, isGuest: true, identities: { anonymous: [id] },
          provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
        },
      });
    }
    const t = (s: string) => new Date(`2026-09-29T${s}Z`);
    await prisma.skLfkItem.create({ data: { userId: 'm4-u-a', baseId: 'lens', rarity: 'rare', roll: 0.25, affixId: 'gold', affixRoll: 0.5, mode: 'REFLEX' } });
    const esya = await prisma.skLfkItem.findFirstOrThrow({ where: { userId: 'm4-u-a' } });
    expect([esya.plus, esya.equipped, esya.roll]).toEqual([0, false, 0.25]);

    // LFK: A iki koşu (en iyi 900), B bir koşu 900 ama daha geç, C VOID.
    await prisma.skLfkRun.createMany({
      data: [
        { userId: 'm4-u-a', seed: 's1', status: 'DONE', points: 400, finishedAt: t('10:00:00') },
        { userId: 'm4-u-a', seed: 's2', status: 'DONE', points: 900, finishedAt: t('10:05:00') },
        { userId: 'm4-u-b', seed: 's3', status: 'DONE', points: 900, finishedAt: t('10:06:00') },
        { userId: 'm4-u-c', seed: 's4', status: 'VOID', points: 5000, finishedAt: t('10:07:00'), voidReason: 'LASER_REPLAY_MISMATCH' },
      ],
    });
    expect((await prisma.skLfkRun.findFirstOrThrow({ where: { seed: 's1' } })).mode).toBe('LASER');
    await prisma.skFocusSession.create({
      data: { userId: 'm4-u-b', durationS: 60, market: 'BTC', bankrollP1x: 100_000, endsAt: t('10:10:00'), status: 'DONE', points: 300 },
    });

    await prisma.skMergeFallGame.createMany({
      data: [
        { userId: 'm4-u-a', seed: 'mf1', status: 'DONE', score: 120, finishedAt: t('11:00:00') },
        { userId: 'm4-u-b', seed: 'mf2', status: 'DONE', score: 480, finishedAt: t('11:01:00') },
        { userId: 'm4-u-b', seed: 'mf3', status: 'OPEN' },
      ],
    });

    await prisma.skArenaRating.create({ data: { userId: 'm4-u-a' } });
    const rating = await prisma.skArenaRating.findUniqueOrThrow({ where: { userId: 'm4-u-a' } });
    expect([rating.elo, rating.league, rating.wins]).toEqual([1200, 'copper', 0]);
    await prisma.skArenaQueue.create({ data: { userId: 'm4-u-c', durationS: 180, elo: 1200 } });

    const duel = await prisma.skDuel.create({
      data: {
        aUserId: 'm4-u-a', bUserId: 'm4-u-b', durationS: 180, market: 'BTC', bankrollP1x: 100_000,
        endsAt: t('12:03:00'), status: 'DONE', outcome: 'A', eloDeltaA: 16, eloDeltaB: -16, pointsA: 100, pointsB: 10, idempotency: 'duel-1',
      },
    });
    expect(duel.eloDeltaA! + duel.eloDeltaB!).toBe(0);
    await expect(
      prisma.skDuel.create({ data: { aUserId: 'm4-u-a', bUserId: 'm4-u-b', durationS: 60, market: 'BTC', bankrollP1x: 1, endsAt: t('12:04:00'), idempotency: 'duel-1' } }),
    ).rejects.toThrow();

    const royale = await prisma.skRoyale.create({
      data: { slotAt: t('13:00:00'), lobbyOpenAt: t('12:55:00'), market: 'ETH', bankrollP1x: 100_000 },
    });
    expect(royale.status).toBe('LOBBY');
    await prisma.skRoyaleSeat.createMany({
      data: [
        { royaleId: royale.id, userId: 'm4-u-b', place: 1, points: 600 },
        { royaleId: royale.id, userId: 'm4-u-c', place: 2, points: 400 },
      ],
    });
    await prisma.skRoyale.update({ where: { id: royale.id }, data: { status: 'DONE', seatCount: 2 } });

    const am = await prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_name = 'ActiveMission' AND column_name IN ('matchContext', 'matchId')`;
    expect(am[0]!.n).toBe(2);
  });

  it('C7 · board.reader gerçek satırlardan; VOID ve OPEN sayılmaz; you + total', async () => {
    const gun = { dayStart: new Date('2026-09-29T00:00:00Z'), now: new Date('2026-09-30T00:00:00Z') };

    const lfk = await lfkBoard({ ...gun, viewerId: 'm4-u-b' });
    expect(lfk.total).toBe(2); // C'nin tek koşusu VOID
    expect(lfk.rows.map((r) => [r.rank, r.userId, r.score, r.runs])).toEqual([
      [1, 'm4-u-a', 900, 2], // 900'e önce ulaştı
      [2, 'm4-u-b', 900, 2], // LASER 900 + LSA 300 → en iyi 900, 2 koşu
    ]);
    expect(lfk.you).toMatchObject({ rank: 2, userId: 'm4-u-b', you: true, handle: 'm4-u-b', tier: null, plus: null });

    const mf = await mergeFallBoard({ ...gun, viewerId: 'm4-u-c' });
    expect(mf.rows.map((r) => [r.userId, r.score, r.games])).toEqual([['m4-u-b', 480, 1], ['m4-u-a', 120, 1]]);
    expect(mf.you).toBeNull();

    const arena = await arenaBoard({ ...gun, top: 2 });
    expect(arena.total).toBe(3);
    expect(arena.rows.map((r) => [r.userId, r.points, r.matches])).toEqual([['m4-u-b', 610, 2], ['m4-u-c', 400, 1]]);

    const bos = await lfkBoard({ dayStart: new Date('2026-01-01T00:00:00Z'), now: new Date('2026-01-02T00:00:00Z'), viewerId: 'm4-u-a' });
    expect(bos).toEqual({ rows: [], you: null, total: 0 });
  });
});

describe('C4 · MODULE_BUILT → bayrak', () => {
  it('bayraklar kapalıyken dört M4 modülü kapalı; öteki modüller etkilenmez', () => {
    for (const id of ['lfa', 'mergeFall', 'duel', 'royale'] as ModuleId[]) {
      expect(M4_BAYRAKLARI).toContain(MODULE_FLAG[id]);
      expect(modulAcikMi(id, {})).toBe(false);
    }
    expect(modulAcikMi('arcade', {})).toBe(true);
    const acik = { SK_ARENA_ENABLED: true };
    expect([modulAcikMi('duel', acik), modulAcikMi('royale', acik), modulAcikMi('lfa', acik)]).toEqual([true, true, false]);
  });

  it('prototip paritesi: MODULE_BUILT aynen, visiblePath() argümansız düello/royale/lfa/merge-fall adımlarını gösterir', () => {
    expect(Object.values(MODULE_BUILT).every(Boolean)).toBe(true);
    expect(visiblePath().map((s) => s.id)).toEqual(expect.arrayContaining(['merge-fall', 'duel', 'lfa', 'royale']));
  });
});

describe('C5 · mutasyon türleri', () => {
  it('sekiz tür birliğe eklendi', () => {
    const turler: EconomyMutationKind[] = [
      'SK_LFK_REWARD', 'SK_FOCUS_STAKE', 'SK_FOCUS_PAYOUT', 'SK_MERGE_FALL_REWARD',
      'SK_ARENA_STAKE', 'SK_ARENA_PAYOUT', 'SK_ARENA_REFUND', 'SK_BTC_FALL_PAYOUT',
    ];
    expect(new Set(turler).size).toBe(8);
    const kaynak = fs.readFileSync(path.join(process.cwd(), 'src/features/memoryCore/economy.service.ts'), 'utf-8');
    for (const t of turler) expect(kaynak).toContain(`| '${t}'`);
  });
});

describe('C8 · btc-fall.rules', () => {
  it('kademe puanı 1.3 sunucu tablosuyla aynı (T2…T9); T1 ve ulaşılmaz T10 → 0', () => {
    for (let k = 2; k <= 9; k++) expect(tierPoints(k)).toBe(MERGEFALL_TIER_SCORES[`TIER_${k}` as keyof typeof MERGEFALL_TIER_SCORES]);
    expect([tierPoints(1), tierPoints(10), tierPoints(2.5)]).toEqual([0, 0, 0]);
    expect(BTC_FALL_TIERS.map((t) => t.tier)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(BTC_FALL_TIERS[8]!.art).toBe('PIX');
    expect([mergePoints(1), mergePoints(8), mergePoints(9)]).toEqual([2, 256, 0]);
  });

  it('Unity sabitleri aynen', () => {
    expect(BTC_FALL.dropWeights).toEqual([5, 3, 2]);
    expect(BTC_FALL.opening).toEqual({ count: 12, weights: [4, 3, 2, 1], stepMs: 20 });
    expect([BTC_FALL.dropIntervalMs, BTC_FALL.dangerGraceMs, BTC_FALL.dangerMs, BTC_FALL.powerCooldownMs]).toEqual([650, 200, 2000, 5000]);
  });

  it('tohumlu zar: aynı tohum aynı dizi, başka tohum başka dizi; aralık ve ağırlık', () => {
    const dizi = (s: string) => Array.from({ length: 50 }, (_, i) => dropTier(s, i));
    expect(dizi('seed-a')).toEqual(dizi('seed-a'));
    expect(dizi('seed-a')).not.toEqual(dizi('seed-b'));
    const N = 20_000;
    const say = [0, 0, 0, 0];
    const acilis = [0, 0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      say[dropTier('dagilim', i)]!++;
      acilis[openingTier('dagilim', i)]!++;
    }
    expect(say[0]).toBe(0);
    expect(say.slice(1).reduce((a, b) => a + b)).toBe(N);
    expect(Math.abs(say[1]! / N - 0.5)).toBeLessThan(0.02);
    expect(Math.abs(say[2]! / N - 0.3)).toBeLessThan(0.02);
    expect(Math.abs(say[3]! / N - 0.2)).toBeLessThan(0.02);
    expect(Math.abs(acilis[1]! / N - 0.4)).toBeLessThan(0.02);
    expect(Math.abs(acilis[4]! / N - 0.1)).toBeLessThan(0.02);
    expect(acilis[0]).toBe(0);
  });

  it('güç puanı: Burn/Pump (k+1) · Sweep n×(k+1) · Swap 0 · tepede 0', () => {
    expect(powerPoints('TOKEN_BURN', 3)).toBe(8);
    expect(powerPoints('PUMP_IT', 1)).toBe(2);
    expect(powerPoints('DUST_SWEEP', 2, 3)).toBe(12);
    expect(powerPoints('P2P_SWAP', 5)).toBe(0);
    expect([powerPoints('TOKEN_BURN', 9), powerPoints('PUMP_IT', 9), powerPoints('DUST_SWEEP', 9, 4)]).toEqual([0, 0, 0]);
  });
});
