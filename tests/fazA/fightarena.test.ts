import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  getFightArenaHome,
  startFightArenaRun,
  finishFightArenaRun,
  BAND_REWARD_GOLD,
} from '../../src/features/fightarena/fightarena.service';
import { KATA_CATALOG } from '../../src/features/fightarena/kata.catalog';
import { TapeInput } from '../../src/features/fightarena/kata.sim';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * Faz A (FightArena v2 "DŌJŌ") testleri:
 *  - dark-launch (flag kapalı → available:false; start 404)
 *  - server-authoritative re-sim: perfect tape → S; determinizm; spam
 *    tape'in unmatched cezasıyla değersizleşmesi (anti-cheat bedava)
 *  - günlük slot şeması 1-3 tam / 4-6 yarım / 7+ sıfır; yenilgi (D)
 *    slot yakmaz (bedava rematch ekonomide de doğru)
 *  - çifte finish idempotent (tek mutation); kata merdiveni kilidi
 *  - UTC gün sınırı: yeni günde slotlar taze
 *  - P1X invariantı: mini-oyun mutasyonları deltaP1x=0
 */

const USER_A = 'fightUserA0000000001';
const USER_B = 'fightUserB0000000001';

const T0 = new Date('2026-07-22T10:00:00Z');
const NEXT_DAY = new Date('2026-07-23T10:00:00Z');

const KATA_1 = KATA_CATALOG[0];
const KATA_2 = KATA_CATALOG[1];

/** Chart'ın kendisi = kusursuz tape (her olay tam vaktinde). */
const perfectTape = (kata = KATA_1): TapeInput[] =>
  kata.events.map(e => ({ tMs: e.atMs, verb: e.verb }));

async function setArenaFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'FIGHTARENA_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'FIGHTARENA_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

async function createUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
}

async function playBout(userId: string, kataId: string, tape: TapeInput[], now: Date) {
  const start = await startFightArenaRun(userId, kataId, now);
  return finishFightArenaRun(userId, start.runId, tape, now);
}

beforeAll(async () => {
  await resetDatabase();
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'fight-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  await createUser(USER_A);
  await createUser(USER_B);
});

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await prisma.fightArenaRun.deleteMany();
  await prisma.fightKataProgress.deleteMany();
  await prisma.economyMutation.deleteMany();
  await setArenaFlag(true);
});

describe('dark launch', () => {
  it('flag kapaliyken available:false ve start 404', async () => {
    await setArenaFlag(false);
    const home = await getFightArenaHome(USER_A, T0);
    expect(home.available).toBe(false);
    expect(home.katas).toBeUndefined();
    await expect(startFightArenaRun(USER_A, KATA_1.id, T0)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('flag acikken home 5 kata listeler; yalniz kata_01 acik', async () => {
    const home = await getFightArenaHome(USER_A, T0);
    expect(home.available).toBe(true);
    expect(home.katas).toHaveLength(5);
    expect(home.katas![0].locked).toBe(false);
    expect(home.katas![1].locked).toBe(true);
    expect(home.rewardTable).toEqual({ S: 120, A: 80, B: 50, C: 20 });
    expect(home.daily).toEqual({
      fullSlotsUsed: 0,
      fullSlots: 3,
      halfSlots: 3,
      nextRewardPercent: 100,
    });
  });
});

describe('server-authoritative re-sim', () => {
  it('perfect tape → S band, tam odul, firstClear, merdiven acilir', async () => {
    const result = await playBout(USER_A, KATA_1.id, perfectTape(), T0);
    expect(result.scored).toBe(true);
    expect(result.band).toBe('S');
    expect(result.perfects).toBe(KATA_1.events.length);
    expect(result.rewardGold).toBe(BAND_REWARD_GOLD.S);
    expect(result.rewardSlot).toBe(1);
    expect(result.firstClear).toBe(true);
    expect(result.defeated).toBe(false);

    const mutations = await prisma.economyMutation.findMany({ where: { userId: USER_A } });
    expect(mutations).toHaveLength(1);
    expect(mutations[0].deltaGold).toBe(120);

    const home = await getFightArenaHome(USER_A, T0);
    expect(home.katas![0].bestBand).toBe('S');
    expect(home.katas![1].locked).toBe(false);
  });

  it('ayni tape deterministik ayni skoru uretir', async () => {
    const tape = perfectTape().map(t => ({ ...t, tMs: t.tMs + 40 })); // hepsi PERFECT sinirinda
    const r1 = await playBout(USER_A, KATA_1.id, tape, T0);
    const r2 = await playBout(USER_A, KATA_1.id, tape, T0);
    expect(r1.score).toBe(r2.score);
    expect(r1.band).toBe(r2.band);
    expect(r1.perfects).toBe(r2.perfects);
  });

  it('spam tape unmatched cezasiyla cokertilir (anti-cheat)', async () => {
    // Her 100ms'de STRIKE + PARRY basan tape: tum pencereler yakalanir ama
    // eslesmeyen yuzlerce girdi skoru sifira ceker.
    const spam: TapeInput[] = [];
    for (let t = 0; t <= KATA_1.durationMs; t += 100) {
      spam.push({ tMs: t, verb: 'STRIKE' });
      if (spam.length < 395) spam.push({ tMs: t, verb: 'PARRY' });
      if (spam.length >= 395) break;
    }
    const result = await playBout(USER_A, KATA_1.id, spam, T0);
    expect(result.score).toBe(0);
    expect(result.band).toBe('D');
    expect(result.rewardGold).toBe(0);
  });

  it('bozuk tape 400: fazla girdi / gecersiz fiil', async () => {
    const start = await startFightArenaRun(USER_A, KATA_1.id, T0);
    const tooLong = Array.from({ length: 401 }, (_, i) => ({ tMs: i, verb: 'STRIKE' as const }));
    await expect(finishFightArenaRun(USER_A, start.runId, tooLong, T0)).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(
      finishFightArenaRun(USER_A, start.runId, [{ tMs: 10, verb: 'KICK' }], T0),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('gunluk slot semasi + idempotency', () => {
  it('7 temiz bout: 3 tam, 3 yarim, 7. sifir; home sayaci dogru', async () => {
    const rewards: number[] = [];
    for (let i = 0; i < 7; i += 1) {
      const r = await playBout(USER_B, KATA_1.id, perfectTape(), T0);
      rewards.push(r.rewardGold);
    }
    expect(rewards).toEqual([120, 120, 120, 60, 60, 60, 0]);

    const home = await getFightArenaHome(USER_B, T0);
    expect(home.daily!.fullSlotsUsed).toBe(7);
    expect(home.daily!.nextRewardPercent).toBe(0);
  });

  it('cifte finish idempotent: tek mutation, alreadyScored doner', async () => {
    const start = await startFightArenaRun(USER_A, KATA_1.id, T0);
    const first = await finishFightArenaRun(USER_A, start.runId, perfectTape(), T0);
    expect(first.scored).toBe(true);

    const second = await finishFightArenaRun(USER_A, start.runId, perfectTape(), T0);
    expect(second.scored).toBe(false);
    expect(second.alreadyScored).toBe(true);
    expect(second.rewardGold).toBe(first.rewardGold);

    const mutations = await prisma.economyMutation.findMany({
      where: { idempotencyKey: `fightarena:${USER_A}:${start.runId}` },
    });
    expect(mutations).toHaveLength(1);
  });

  it('yenilgi (D) slot yakmaz; sonraki temiz bout slot 1 alir', async () => {
    const defeat = await playBout(USER_A, KATA_1.id, [], T0);
    expect(defeat.defeated).toBe(true);
    expect(defeat.band).toBe('D');
    expect(defeat.rewardGold).toBe(0);
    expect(defeat.rewardSlot).toBeNull();

    const clear = await playBout(USER_A, KATA_1.id, perfectTape(), T0);
    expect(clear.rewardSlot).toBe(1);
    expect(clear.rewardGold).toBe(120);
  });

  it('UTC gun siniri: yeni gunde slotlar taze', async () => {
    for (let i = 0; i < 3; i += 1) {
      await playBout(USER_A, KATA_1.id, perfectTape(), T0);
    }
    const fourthToday = await playBout(USER_A, KATA_1.id, perfectTape(), T0);
    expect(fourthToday.rewardGold).toBe(60); // slot 4 → %50

    const nextDay = await playBout(USER_A, KATA_1.id, perfectTape(), NEXT_DAY);
    expect(nextDay.rewardSlot).toBe(1);
    expect(nextDay.rewardGold).toBe(120);
  });
});

describe('kata merdiveni + invariantlar', () => {
  it('onceki kata temizlenmeden sonraki baslatilamaz', async () => {
    await expect(startFightArenaRun(USER_B, KATA_2.id, T0)).rejects.toMatchObject({
      statusCode: 400,
    });
    await playBout(USER_B, KATA_1.id, perfectTape(), T0);
    const start = await startFightArenaRun(USER_B, KATA_2.id, T0);
    expect(start.kata.id).toBe(KATA_2.id);
  });

  it('self-ghost: start kendi en iyi tape kaydini doner', async () => {
    const tape = perfectTape();
    await playBout(USER_A, KATA_1.id, tape, T0);
    const start = await startFightArenaRun(USER_A, KATA_1.id, T0);
    expect(start.bestTape).toEqual(tape);
  });

  it('P1X invarianti: mini-oyun mutasyonlari deltaP1x=0', async () => {
    await playBout(USER_A, KATA_1.id, perfectTape(), T0);
    const mutations = await prisma.economyMutation.findMany({ where: { userId: USER_A } });
    expect(mutations.length).toBeGreaterThan(0);
    for (const m of mutations) {
      expect(m.deltaP1x.toString()).toBe('0');
      expect(m.kind).toBe('MINIGAME_REWARD');
      expect(m.source).toBe('GAMEPLAY');
    }
  });
});
