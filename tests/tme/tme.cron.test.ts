/**
 * TRUE MIND (TME) FAZ 1a-ii — günlük pencere devri CRON'u.
 *
 * Belge §10 (Cron) + §14 madde 6. Gövde `rollTmeDays`, sarmalayıcı
 * `src/jobs/tme-roll.job.ts` (`processTmeRoll`), kayıt `scheduler.ts`
 * (15 dakikada bir, UTC).
 *
 * Pinlenen değişmezler:
 *   - ADVISORY LOCK: kilit başkasındayken parti hiç satır işlemez (skipped).
 *   - DAR WHERE: `nextRollAt <= now` — vakti gelmemiş oyuncuya DOKUNULMAZ.
 *   - CHUNK: cursor ilerler, chunk boyutundan büyük kümede satır atlanmaz.
 *   - İDEMPOTENT: aynı pencere iki kez kapanmaz (borç iki kez yazılmaz).
 *   - LAZY-ROLL güvenlik ağı korunur: cron hiç koşmasa da `getTmeHome` devreder.
 *   - Cron bir DOĞRULUK bağımlılığı değildir; hatası yutulur.
 */

import { PrismaClient } from '@prisma/client';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  TME_ROLL_ADVISORY_LOCK_KEY,
  getTmeHome,
  rollTmeDays,
} from '../../src/features/tme/tme.service';
import { processTmeRoll } from '../../src/jobs/tme-roll.job';
import { DAY_MS } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

const D0 = new Date('2026-08-02T21:00:00Z'); // Pazar 21:00 → sessionsToday 2
const AFTER_D0 = new Date(D0.getTime() + DAY_MS + 60_000);

let seq = 0;
async function mkUser(tag: string): Promise<string> {
  seq += 1;
  const id = `tmec${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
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
  return id;
}

/** Vakti GELMİŞ (nextRollAt = D0 + 24 sa) tek pencerelik oyuncu. */
async function seedDueUser(tag: string, dayKey = D0) {
  const userId = await mkUser(tag);
  await prisma.tmeState.create({
    data: {
      userId,
      dayAnchorHourUtc: dayKey.getUTCHours(),
      currentDayKeyUtc: dayKey,
      nextRollAt: new Date(dayKey.getTime() + DAY_MS),
    },
  });
  await prisma.tmeDay.create({
    data: {
      userId,
      dayKeyUtc: dayKey,
      planVolume: 2,
      sessionsToday: 2,
      sessionTargetSnap: 1,
      extraTargetSnap: 1,
    },
  });
  return userId;
}

async function state(userId: string) {
  const s = await prisma.tmeState.findUnique({ where: { userId } });
  if (!s) throw new Error(`no TmeState for ${userId}`);
  return s;
}

async function setTmeFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'TME_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'TME_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

beforeAll(async () => {
  await resetDatabase();
  await setTmeFlag(true);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

describe('tme cron — pencere devri', () => {
  it('vakti gelen oyuncunun penceresini kapatır: borç yazılır, zincir kırılır', async () => {
    const u = await seedDueUser('due');

    const res = await processTmeRoll(AFTER_D0);
    expect(res.skipped).toBe(false);
    expect(res.processed).toBe(1);

    const day = await prisma.tmeDay.findUnique({
      where: { userId_dayKeyUtc: { userId: u, dayKeyUtc: D0 } },
    });
    expect(day?.closedAt).not.toBeNull();
    expect(day?.planMet).toBe(false);
    expect(day?.debtWritten).toBe(2); // planVolume 2, hareket 0

    const s = await state(u);
    expect(s.debt).toBe(2);
    expect(s.streakDays).toBe(1); // taban 1 — vazgeçme satırı yok
    expect(s.currentDayKeyUtc?.toISOString()).toBe(new Date(D0.getTime() + DAY_MS).toISOString());
  });

  it('İDEMPOTENT: ikinci koşu aynı pencereyi tekrar kapatmaz (borç iki kez yazılmaz)', async () => {
    const u = await seedDueUser('idem');

    await processTmeRoll(AFTER_D0);
    const first = await state(u);
    await processTmeRoll(AFTER_D0);
    await processTmeRoll(AFTER_D0);
    const after = await state(u);

    expect(after.debt).toBe(first.debt);
    expect(after.willDays).toBe(first.willDays);
    expect(after.streakDays).toBe(first.streakDays);
    expect(after.currentDayKeyUtc?.toISOString()).toBe(first.currentDayKeyUtc?.toISOString());
    expect(
      await prisma.tmeDay.count({ where: { userId: u, closedAt: { not: null } } }),
    ).toBe(1);
  });

  it('KAPANMIŞ pencere yeniden yazılmaz — closedAt damgası korunur', async () => {
    const u = await seedDueUser('closed');
    await prisma.tmeDay.updateMany({
      where: { userId: u, dayKeyUtc: D0 },
      data: { closedAt: new Date('2026-08-03T00:00:00Z'), planMet: true, debtWritten: 0 },
    });

    await processTmeRoll(AFTER_D0);

    const day = await prisma.tmeDay.findUnique({
      where: { userId_dayKeyUtc: { userId: u, dayKeyUtc: D0 } },
    });
    expect(day?.closedAt?.toISOString()).toBe('2026-08-03T00:00:00.000Z');
    expect(day?.debtWritten).toBe(0);
    expect((await state(u)).debt).toBe(0); // kapanmış pencere borç YAZMAZ
  });

  it('DAR WHERE: vakti gelmemiş oyuncuya DOKUNULMAZ', async () => {
    const future = await mkUser('fut');
    await prisma.tmeState.create({
      data: {
        userId: future,
        dayAnchorHourUtc: 21,
        currentDayKeyUtc: D0,
        nextRollAt: new Date(D0.getTime() + 10 * DAY_MS),
      },
    });

    const res = await processTmeRoll(AFTER_D0);
    expect(res.processed).toBe(0); // WHERE nextRollAt <= now hiçbir satır seçmedi

    const s = await state(future);
    expect(s.currentDayKeyUtc?.toISOString()).toBe(D0.toISOString());
    expect(s.debt).toBe(0);
  });

  it('CHUNK: chunk boyutu kümeden küçükken bile hiçbir oyuncu atlanmaz', async () => {
    const users = [
      await seedDueUser('c1'),
      await seedDueUser('c2'),
      await seedDueUser('c3'),
      await seedDueUser('c4'),
      await seedDueUser('c5'),
    ];

    const res = await rollTmeDays(AFTER_D0, 2); // chunkSize 2 → 3 tur
    expect(res.skipped).toBe(false);
    expect(res.processed).toBe(users.length);

    for (const u of users) {
      const s = await state(u);
      expect(s.debt).toBe(2);
      expect(s.currentDayKeyUtc?.toISOString()).toBe(
        new Date(D0.getTime() + DAY_MS).toISOString(),
      );
    }
  });

  it('ADVISORY LOCK: kilit başkasındayken parti HİÇ satır işlemez', async () => {
    const u = await seedDueUser('lock');
    const holder = new PrismaClient();
    try {
      const got = await holder.$queryRawUnsafe<Array<{ locked: boolean }>>(
        `SELECT pg_try_advisory_lock(${TME_ROLL_ADVISORY_LOCK_KEY}::bigint) AS locked`,
      );
      expect(got[0].locked).toBe(true);

      const res = await processTmeRoll(AFTER_D0);
      expect(res.skipped).toBe(true);
      expect(res.processed).toBe(0);

      const s = await state(u);
      expect(s.currentDayKeyUtc?.toISOString()).toBe(D0.toISOString()); // devir OLMADI
      expect(s.debt).toBe(0);
    } finally {
      await holder.$disconnect(); // oturum kapanır → kilit serbest
    }

    // Kilit serbest kaldıktan sonra aynı parti işini yapar.
    const after = await processTmeRoll(AFTER_D0);
    expect(after.skipped).toBe(false);
    expect(after.processed).toBeGreaterThanOrEqual(1);
    expect((await state(u)).debt).toBe(2);
  });

  it('LAZY-ROLL güvenlik ağı: cron hiç koşmasa da getTmeHome pencereyi devreder', async () => {
    const u = await seedDueUser('lazy');
    const home = await getTmeHome(u, AFTER_D0);
    expect(home.available).toBe(true);
    expect(home.debt.amount).toBe(2);
    expect(home.dayKey?.toISOString()).toBe(new Date(D0.getTime() + DAY_MS).toISOString());
  });

  it('KARANLIK: hiç TmeState yokken parti boş döner ve satır yaratmaz', async () => {
    await prisma.tmeDay.deleteMany({});
    await prisma.tmeState.deleteMany({});

    const res = await processTmeRoll(AFTER_D0);
    expect(res).toEqual({ processed: 0, skipped: false });
    expect(await prisma.tmeState.count()).toBe(0);
    expect(await prisma.tmeDay.count()).toBe(0);
  });
});
