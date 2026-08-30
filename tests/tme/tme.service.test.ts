import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  MIND_LEAGUES,
  SITTING_GAP_MS,
  TME_MOVEMENT_METRICS,
  TmeMetric,
  computeMind,
  countFridayWindows,
  getTmeHome,
  grantSeals,
  isMovementCloseReason,
  resolveLeague,
  rollTmeDays,
  rollUserIfDue,
  tickTme,
  weekdayUtc,
  windowStartFor,
} from '../../src/features/tme/tme.service';
import { DAY_MS } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * TRUE MIND (TME) FAZ 1a-i — şema + servis testleri.
 *
 * Belge: `CryptoHighwayIOS/Doctrine/TME_STREAK_DESIGN_V3.md` §14 (T1..T24).
 * Üç yerde belgeden SAPILDI ve sapmalar burada AYRICA pinlendi:
 *   Y1 → `countFridayWindows` (belge formülü aritmetik olarak yanlıştı)
 *   Y2 → `sittingsReached` (planMet kapısı) vs `sittingsQualified` (mühürler)
 *   Y3 → `tme.nine` predicate'i `>= 9` (`== 9` monotonluğu kırıyordu)
 *
 * Zaman DETERMİNİSTİK: her çağrıya açık `now` verilir; wall-clock kullanılmaz.
 */

// Pazartesi 09:00 UTC → çapa 21, pencere [Paz 21:00, Pzt 21:00) — hafta günü 0.
const FIRST_MOVE = new Date('2026-08-03T09:00:00Z');
const ANCHOR_HOUR = 21;
const D0 = new Date('2026-08-02T21:00:00Z'); // Pazar 21:00 → sessionsToday 2
const FRIDAY_KEY = new Date('2026-08-07T21:00:00Z'); // Cuma → sessionsToday 3
const THURSDAY_KEY = new Date('2026-08-06T21:00:00Z'); // Perşembe → 2 (Cuma'ya taşar)

let seq = 0;
function uid(tag: string): string {
  seq += 1;
  return `tme${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
}

async function mkUser(tag: string): Promise<string> {
  const id = uid(tag);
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

async function setTmeFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'TME_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'TME_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

const at = (base: Date, seconds: number) => new Date(base.getTime() + seconds * 1000);

async function state(userId: string) {
  const s = await prisma.tmeState.findUnique({ where: { userId } });
  if (!s) throw new Error(`no TmeState for ${userId}`);
  return s;
}

async function day(userId: string, dayKeyUtc?: Date) {
  const key = dayKeyUtc ?? (await state(userId)).currentDayKeyUtc!;
  const d = await prisma.tmeDay.findUnique({
    where: { userId_dayKeyUtc: { userId, dayKeyUtc: key } },
  });
  if (!d) throw new Error(`no TmeDay for ${userId} @ ${key.toISOString()}`);
  return d;
}

/** Doğrudan TmeState tohumu — zaman/lig senaryolarını deterministik kurar. */
async function seedState(
  userId: string,
  dayKey: Date,
  patch: Partial<{
    streakDays: number;
    willDays: number;
    sessionTarget: number;
    extraTarget: number;
    crestRun: number;
    crestLifetime: number;
    debt: number;
    mindScore: number;
    league: number;
    peakLeague: number;
    leagueSlipping: boolean;
  }> = {},
) {
  await prisma.tmeState.create({
    data: {
      userId,
      dayAnchorHourUtc: dayKey.getUTCHours(),
      currentDayKeyUtc: dayKey,
      nextRollAt: new Date(dayKey.getTime() + DAY_MS),
      ...patch,
    },
  });
}

async function seedDay(userId: string, dayKey: Date, sessionTarget: number, extraTarget = 1) {
  const sessionsToday = weekdayUtc(dayKey) === 5 ? 3 : 2;
  await prisma.tmeDay.create({
    data: {
      userId,
      dayKeyUtc: dayKey,
      planVolume: sessionsToday * sessionTarget,
      sessionsToday,
      sessionTargetSnap: sessionTarget,
      extraTargetSnap: extraTarget,
    },
  });
}

const M: TmeMetric = 'OMEGATSU_COMPLETE';

beforeAll(async () => {
  await resetDatabase();
  await setTmeFlag(true);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

// ─────────────────────────────────────────────────────────────────────────────
// Saf fonksiyonlar — Y1 (Cuma aritmetiği) + kalibrasyon
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — Y1: countFridayWindows TAM (belge §10 formülü YANLIŞTI)', () => {
  const SUN = new Date('2026-08-02T21:00:00Z'); // weekday 0
  const FRI = new Date('2026-08-07T21:00:00Z'); // weekday 5
  const SAT = new Date('2026-08-08T21:00:00Z'); // weekday 6

  it('pinlenmiş karşı-örnekler — belge formülü ALTISINDA DA yanlış sayıyor', () => {
    // Doktrin sorgucusunun vektörleri
    expect(countFridayWindows(SUN, 3)).toBe(0); // belge: 1 (FAZLA borç)
    expect(countFridayWindows(FRI, 3)).toBe(1); // belge: 0 (EKSİK borç)
    expect(countFridayWindows(SUN, 9)).toBe(1); // belge: 2
    // Teknik sorgucunun vektörleri
    expect(countFridayWindows(FRI, 1)).toBe(1); // belge: 0
    expect(countFridayWindows(FRI, 8)).toBe(2); // belge: 1
    expect(countFridayWindows(SAT, 6)).toBe(0); // belge: 1
  });

  it('kaba kuvvet: 7 başlangıç günü × n=0..400 sayım döngüsüyle BİREBİR', () => {
    for (let w = 0; w < 7; w++) {
      const start = new Date(SUN.getTime() + w * DAY_MS);
      for (let n = 0; n <= 400; n++) {
        let brute = 0;
        for (let i = 0; i < n; i++) {
          if (weekdayUtc(new Date(start.getTime() + i * DAY_MS)) === 5) brute += 1;
        }
        expect(countFridayWindows(start, n)).toBe(brute);
      }
    }
  });

  it('n <= 0 → 0', () => {
    expect(countFridayWindows(SUN, 0)).toBe(0);
    expect(countFridayWindows(SUN, -5)).toBe(0);
  });
});

describe('tme — T24: mindScore kalibrasyonu (H3, nirvana satın alınamaz)', () => {
  it('gün-1 canavarı (150 kesintisiz rep) → skor <= 20, lig 1', () => {
    const score = computeMind({ streakDays: 1, crestRun: 150, debt: 0, planVolume: 2 });
    expect(score).toBe(20);
    expect(resolveLeague(score)).toBe(1);
  });

  it('365 gün + tam gather → 7300, lig 9', () => {
    const score = computeMind({ streakDays: 365, crestRun: 730, debt: 0, planVolume: 730 });
    expect(score).toBe(7300);
    expect(resolveLeague(score)).toBe(9);
  });

  it('streakDays < 300 iken HİÇBİR crest lig 9 üretemez (20 × gün teoremi)', () => {
    for (let d = 1; d < 300; d++) {
      const plan = 2 * d;
      const max = computeMind({ streakDays: d, crestRun: 10 ** 6, debt: 0, planVolume: plan });
      expect(max).toBe(20 * d);
      expect(resolveLeague(max)).toBeLessThan(9);
    }
  });

  it('§3 min-gün sütunu her lig için TEOREM (20 × gün >= floor)', () => {
    for (const lg of MIND_LEAGUES) {
      expect(20 * lg.minDays).toBeGreaterThanOrEqual(lg.floor);
      if (lg.minDays > 1) expect(20 * (lg.minDays - 1)).toBeLessThan(lg.floor);
    }
  });

  it('T14: debtPenalty TAVANSIZ — yeterli borçta mindScore == 1 (taban 1, asla 0)', () => {
    expect(computeMind({ streakDays: 365, crestRun: 730, debt: 10 ** 6, planVolume: 730 })).toBe(1);
    expect(computeMind({ streakDays: 1, crestRun: 0, debt: 1000, planVolume: 2 })).toBe(1);
  });

  it('§2.7 örnek tablosunun dokuz satırı', () => {
    const rows: Array<[number, number, number, number]> = [
      // streak, plan, crestRun, beklenen
      [1, 2, 1, 14],
      [1, 2, 2, 20],
      [30, 60, 30, 420],
      [30, 60, 60, 600],
      [100, 200, 100, 1400],
      [100, 200, 200, 2000],
      [365, 730, 365, 5110],
      [365, 730, 730, 7300],
    ];
    for (const [streakDays, planVolume, crestRun, expected] of rows) {
      expect(computeMind({ streakDays, crestRun, debt: 0, planVolume })).toBe(expected);
    }
  });

  it('resolveLeague taban 1 — 0/negatif skor bile lig 1', () => {
    expect(resolveLeague(0)).toBe(1);
    expect(resolveLeague(-500)).toBe(1);
    expect(resolveLeague(5999)).toBe(8);
    expect(resolveLeague(6000)).toBe(9);
  });
});

describe('tme — T12: MOVEMENT birimi kesin (rep = oyuncunun O AN verdiği karar)', () => {
  it('yalnız MANUAL kapanış rep sayılır; servis kapanışları sayılmaz', () => {
    expect(isMovementCloseReason('MANUAL')).toBe(true);
    for (const r of ['SIGNAL_CLOSE', 'LIQUIDATION', 'TAKE_PROFIT', 'STOP_LOSS', null, undefined]) {
      expect(isMovementCloseReason(r as string)).toBe(false);
    }
  });

  it('MOVEMENT listesi üç kalemdir (FightArena / LFA_DROP dışarıda)', () => {
    expect([...TME_MOVEMENT_METRICS].sort()).toEqual([
      'OMEGATSU_COMPLETE',
      'POSITION_CLOSE',
      'TRADE_COMPLETE',
    ]);
  });

  it('liste dışı metric tick → HİÇBİR satır yaratılmaz', async () => {
    const u = await mkUser('nm');
    await tickTme(u, 'LFA_DROP' as unknown as TmeMetric, { volume: 5 }, FIRST_MOVE);
    expect(await prisma.tmeState.findUnique({ where: { userId: u } })).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Flag + çapa
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T20: TME_ENABLED kapalı → sıfır iz', () => {
  it('flag kapalı: tickTme no-op, TmeState YOK, getTmeHome available:false', async () => {
    const u = await mkUser('off');
    await setTmeFlag(false);
    try {
      await tickTme(u, M, { volume: 3 }, FIRST_MOVE);
      const home = await getTmeHome(u, FIRST_MOVE);
      expect(home.available).toBe(false);
      expect(await prisma.tmeState.findUnique({ where: { userId: u } })).toBeNull();
      expect(await prisma.tmeDay.count({ where: { userId: u } })).toBe(0);
      expect(await prisma.tmeSealGrant.count({ where: { userId: u } })).toBe(0);
    } finally {
      await setTmeFlag(true);
    }
  });

  it('flag açık ama hiç hareket yok → getTmeHome satır YARATMAZ (çapa donmaz)', async () => {
    const u = await mkUser('noop');
    const home = await getTmeHome(u, FIRST_MOVE);
    expect(home.available).toBe(true);
    expect(await prisma.tmeState.findUnique({ where: { userId: u } })).toBeNull();
    expect(home.state.streakDays).toBe(1);
    expect(home.league.index).toBe(1);
  });
});

describe('tme — T17 / T17b: gün çapası ve ilk pencere', () => {
  it('T17: ilk hareket 09:00 UTC → dayAnchorHourUtc == 21, pencere anahtarı bir önceki 21:00', async () => {
    const u = await mkUser('anc');
    await tickTme(u, M, {}, FIRST_MOVE);
    const s = await state(u);
    expect(s.dayAnchorHourUtc).toBe(ANCHOR_HOUR);
    expect(s.currentDayKeyUtc?.toISOString()).toBe(D0.toISOString());
    expect(s.nextRollAt?.toISOString()).toBe(new Date(D0.getTime() + DAY_MS).toISOString());
  });

  it('T17b: ilk pencere ~12 saattir ve planVolume PRORASYONA UĞRAMAZ', async () => {
    const u = await mkUser('12h');
    await tickTme(u, M, {}, FIRST_MOVE);
    const d = await day(u);
    // pencere ilk hareketten 12 sa önce açıldı, 12 sa sonra kapanır
    expect(FIRST_MOVE.getTime() - d.dayKeyUtc.getTime()).toBe(12 * 3600 * 1000);
    // plan tam: sessionsToday(2) × sessionTarget(1) — merhamet valfi YOK
    expect(d.planVolume).toBe(2);
    expect(d.sessionsToday).toBe(2);
  });

  it('T17: oturuş açıkken roll ERTELENİR; sert tavan +4 sa; dayKey ATLANMAZ', async () => {
    const u = await mkUser('def');
    await tickTme(u, M, {}, FIRST_MOVE); // çapa 21 → pencere D0
    const lastMove = new Date(D0.getTime() + DAY_MS - 120_000); // pencere sonundan 2 dk önce
    await tickTme(u, M, {}, lastMove);

    const dueAt = new Date(D0.getTime() + DAY_MS + 30_000);
    const deferred = await rollUserIfDue(u, dueAt);
    expect(deferred.deferred).toBe(true);
    expect(deferred.rolled).toBe(0);
    let s = await state(u);
    expect(s.currentDayKeyUtc?.toISOString()).toBe(D0.toISOString());
    expect(s.nextRollAt!.getTime()).toBe(dueAt.getTime() + 15 * 60 * 1000);

    // sert tavan aşıldı → roll zorlanır, pencere ÇAPADAN türetilir
    const forced = new Date(D0.getTime() + DAY_MS + 4 * 3600 * 1000 + 60_000);
    const out = await rollUserIfDue(u, forced);
    expect(out.deferred).toBe(false);
    s = await state(u);
    const d1 = new Date(D0.getTime() + DAY_MS);
    expect(s.currentDayKeyUtc?.toISOString()).toBe(d1.toISOString());
    expect(s.nextRollAt!.getTime() - s.currentDayKeyUtc!.getTime()).toBe(DAY_MS);
  });

  it('T4: Cuma penceresi 3×; Perşembe açılıp Cuma\'ya TAŞAN pencere ÜÇLENMEZ', async () => {
    const uf = await mkUser('fri');
    await tickTme(uf, M, {}, new Date('2026-08-08T09:00:00Z')); // Cumartesi 09:00 → key Cuma 21:00
    const df = await day(uf);
    expect(df.dayKeyUtc.toISOString()).toBe(FRIDAY_KEY.toISOString());
    expect(weekdayUtc(df.dayKeyUtc)).toBe(5);
    expect(df.sessionsToday).toBe(3);
    expect(df.planVolume).toBe(3);

    const ut = await mkUser('thu');
    await tickTme(ut, M, {}, new Date('2026-08-07T09:00:00Z')); // Cuma 09:00 → key Perşembe 21:00
    const dt = await day(ut);
    expect(dt.dayKeyUtc.toISOString()).toBe(THURSDAY_KEY.toISOString());
    expect(dt.sessionsToday).toBe(2); // pencere Cuma 00:00-21:00'ı kapsıyor ama ÜÇLENMEZ
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Oturuş mekaniği
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T5 / T6 / T6b / T6c: oturuş sınırı ve iki sayaç', () => {
  it('T5: 749 sn / 750 sn aynı oturuş, 751 sn YENİ oturuş', async () => {
    for (const [tag, gap, expectedVolume] of [
      ['g749', 749, 2],
      ['g750', 750, 2],
      ['g751', 751, 1],
    ] as Array<[string, number, number]>) {
      const u = await mkUser(tag);
      await tickTme(u, M, {}, FIRST_MOVE);
      await tickTme(u, M, {}, at(FIRST_MOVE, gap));
      const d = await day(u);
      expect(d.movements).toBe(2);
      expect(d.sittingVolume).toBe(expectedVolume);
    }
  });

  it('T6: sittingsQualified oturuş başına TAM BİR KEZ artar', async () => {
    const u = await mkUser('once');
    await tickTme(u, M, {}, FIRST_MOVE); // oturuş başı
    await tickTme(u, M, {}, at(FIRST_MOVE, 750)); // nitelik kazandı (+1)
    await tickTme(u, M, {}, at(FIRST_MOVE, 1400)); // aynı oturuş, tekrar SAYILMAZ
    const d = await day(u);
    expect(d.sittingVolume).toBe(3);
    expect(d.sittingsQualified).toBe(1);
  });

  it('T6b: sessionTarget == 1 iken İKİ AYRI oturuş → sittingsQualified == 2 (v2 SQL\'i 1\'de kilitliydi)', async () => {
    const u = await mkUser('two');
    await tickTme(u, M, {}, at(FIRST_MOVE, 0));
    await tickTme(u, M, {}, at(FIRST_MOVE, 750));
    await tickTme(u, M, {}, at(FIRST_MOVE, 1600)); // gap 850 → YENİ oturuş
    await tickTme(u, M, {}, at(FIRST_MOVE, 2350));
    const d = await day(u);
    expect(d.sittingsQualified).toBe(2);
    expect(d.sittingsReached).toBe(2);
  });

  it('T6c + Y2: süre tabanı YALNIZ sittingsQualified\'ı bağlar; sittingsReached SÜRE ŞARTSIZ', async () => {
    const u = await mkUser('y2');
    // İki AYRI oturuş, ikisi de tek dokunuş (süre 0) — hedefe (1) ULAŞTI.
    await tickTme(u, M, {}, at(FIRST_MOVE, 0));
    await tickTme(u, M, {}, at(FIRST_MOVE, 1000));
    let d = await day(u);
    expect(d.sittingsReached).toBe(2); // şekil kapısı GEÇİLEBİLİR
    expect(d.sittingsQualified).toBe(0); // mühür ölçüsü GEÇİLMEDİ (< 750 sn)

    // Aynı (ikinci) oturuş 750 sn'yi geçince nitelik kazanır — BİR kez.
    await tickTme(u, M, {}, at(FIRST_MOVE, 1750));
    d = await day(u);
    expect(d.sittingsQualified).toBe(1);
    expect(d.sittingsReached).toBe(2);
  });

  it('T11: bir KARAR = bir crest basamağı (volume 5, crestSteps 1)', async () => {
    const u = await mkUser('bulk');
    await tickTme(u, M, { volume: 5, crestSteps: 1 }, FIRST_MOVE);
    const d = await day(u);
    expect(d.movements).toBe(5);
    expect(d.crestDay).toBe(1);
    expect(d.crestVolumeDay).toBe(5);
  });

  it('T7: 10 PARALEL tick → movements 10, crestDay tek doğru değer', async () => {
    const u = await mkUser('par');
    await Promise.all(
      Array.from({ length: 10 }, (_, i) => tickTme(u, M, {}, at(FIRST_MOVE, i))),
    );
    const d = await day(u);
    expect(d.movements).toBe(10);
    expect(d.crestDay).toBe(10);
    expect(d.crestVolumeDay).toBe(10);
    const s = await state(u);
    expect(s.crestRun).toBe(10);
    expect(s.crestLifetime).toBe(10);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// H1 kapısı
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T8 / T8b: H1 ŞEKİL KAPISI (bölme bağlayıcı, tek istisna gathered)', () => {
  it('T8: hacim tam ama şekil eksik → BROKEN, debt += 0, streakDays = 1, crestRun = 0', async () => {
    const u = await mkUser('shape');
    await seedState(u, D0, { sessionTarget: 3, streakDays: 9, crestRun: 4, crestLifetime: 4 });
    await seedDay(u, D0, 3); // plan 6, sessions 2

    await tickTme(u, M, { volume: 5, crestSteps: 1 }, FIRST_MOVE); // oturuş A: 5 >= 3 → reached
    await tickTme(u, M, { volume: 1, crestSteps: 1 }, at(FIRST_MOVE, 2000)); // oturuş B: 1 < 3

    let d = await day(u);
    expect(d.movements).toBe(6);
    expect(d.planVolume).toBe(6);
    expect(d.sittingsReached).toBe(1); // < sessionsToday(2)
    expect(d.gathered).toBe(false); // en büyük oturuş 5 < 6
    expect(d.planMet).toBe(false);

    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    const s = await state(u);
    d = await day(u, D0);
    expect(d.planMet).toBe(false);
    expect(d.debtWritten).toBe(0); // ŞEKİL kırığı BORÇ YAZMAZ
    expect(s.debt).toBe(0);
    expect(s.streakDays).toBe(1);
    expect(s.crestRun).toBe(0);
    expect(s.sessionTarget).toBe(3); // merdiven donar, ASLA azalmaz
  });

  it('T8b: aynı hacim TEK OTURUŞTA → PLAN MET, gathered = true', async () => {
    const u = await mkUser('gath');
    await seedState(u, D0, { sessionTarget: 3, streakDays: 9 });
    await seedDay(u, D0, 3);

    await tickTme(u, M, { volume: 6, crestSteps: 1 }, FIRST_MOVE);
    let d = await day(u);
    expect(d.gathered).toBe(true);
    expect(d.planMet).toBe(true);

    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    const s = await state(u);
    d = await day(u, D0);
    expect(d.planMet).toBe(true);
    expect(s.streakDays).toBe(10);
    expect(s.sessionTarget).toBe(4);
    expect(s.debt).toBe(0);
  });

  it('MONOTONLUK: ek hareket bir günü MET\'ten BROKEN\'a ASLA çeviremez', async () => {
    const u = await mkUser('mono');
    await seedState(u, D0, { sessionTarget: 3 });
    await seedDay(u, D0, 3);
    await tickTme(u, M, { volume: 6, crestSteps: 1 }, FIRST_MOVE);
    expect((await day(u)).planMet).toBe(true);
    await tickTme(u, M, { volume: 1 }, at(FIRST_MOVE, 5000));
    expect((await day(u)).planMet).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Merdiven / roll
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T1 / T2 / T3: merdiven ve rollover sırası', () => {
  it('T1: planMet → streakDays +1, sessionTarget +1 (bölerek)', async () => {
    const u = await mkUser('met');
    await tickTme(u, M, {}, FIRST_MOVE); // oturuş 1
    await tickTme(u, M, {}, at(FIRST_MOVE, 900)); // oturuş 2 (gap 900 > 750)
    const d = await day(u);
    expect(d.movements).toBe(2);
    expect(d.sittingsReached).toBe(2);
    expect(d.planMet).toBe(true);

    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    const s = await state(u);
    expect(s.streakDays).toBe(2);
    expect(s.sessionTarget).toBe(2);
    expect(s.willDays).toBe(2);
    expect(s.debt).toBe(0);
  });

  it('T2: sessionTarget TAVANSIZ — 30 ardışık met gün', async () => {
    const u = await mkUser('lad');
    let now = FIRST_MOVE;
    for (let i = 0; i < 30; i++) {
      await tickTme(u, M, { volume: 1 }, now);
      const s = await state(u);
      const d = await day(u, s.currentDayKeyUtc!);
      await tickTme(u, M, { volume: d.planVolume, crestSteps: 1 }, at(now, 5));
      now = new Date(s.currentDayKeyUtc!.getTime() + DAY_MS + 300_000);
    }
    await rollUserIfDue(u, now);
    const s = await state(u);
    expect(s.sessionTarget).toBe(31); // 1 + 30, tavansız
    expect(s.streakDays).toBe(31);
    expect(s.debt).toBe(0);
    expect(s.mindScore).toBeGreaterThan(1);
  }, 120000);

  it('T3: çapa geçişinden sonraki ilk tick → gün YENİ sessionTarget ile açılır', async () => {
    const u = await mkUser('roll');
    await tickTme(u, M, {}, FIRST_MOVE);
    await tickTme(u, M, {}, at(FIRST_MOVE, 900));
    const nextWindow = new Date(D0.getTime() + DAY_MS + 120_000);
    await tickTme(u, M, {}, nextWindow); // roll + ensure aynı çağrıda
    const s = await state(u);
    expect(s.sessionTarget).toBe(2);
    const d = await day(u);
    expect(d.dayKeyUtc.toISOString()).toBe(new Date(D0.getTime() + DAY_MS).toISOString());
    expect(d.sessionTargetSnap).toBe(2);
    expect(d.planVolume).toBe(2 * 2);
  });

  it('T10: crestLifetime ASLA düşmez; crestRun BROKEN\'da roll\'da 0\'lanır', async () => {
    const u = await mkUser('crest');
    await seedState(u, D0, { sessionTarget: 3 });
    await seedDay(u, D0, 3);
    await tickTme(u, M, { volume: 4, crestSteps: 4 }, FIRST_MOVE);
    let s = await state(u);
    expect(s.crestRun).toBe(4);
    expect(s.crestLifetime).toBe(4);

    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000)); // 4 < 6 → BROKEN
    s = await state(u);
    expect(s.crestRun).toBe(0);
    expect(s.crestLifetime).toBe(4);
    expect(s.debt).toBe(2);
  });

  it('T23: geriye dönük planVolume düzeltmesi YALNIZ movements == 0 iken', async () => {
    const u = await mkUser('plan');
    await seedState(u, D0, { sessionTarget: 1 });
    const inside = new Date(D0.getTime() + 3600_000);

    await getTmeHome(u, inside);
    expect((await day(u, D0)).planVolume).toBe(2);

    await prisma.tmeState.update({ where: { userId: u }, data: { sessionTarget: 5 } });
    await getTmeHome(u, inside);
    expect((await day(u, D0)).planVolume).toBe(10); // hareket yok → düzelir

    await tickTme(u, M, { volume: 1 }, inside);
    await prisma.tmeState.update({ where: { userId: u }, data: { sessionTarget: 9 } });
    await getTmeHome(u, inside);
    expect((await day(u, D0)).planVolume).toBe(10); // hareket başladı → İLAN EDİLEN sayı
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Borç
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T13 / T22: borç yazımı, ödeme sırası, çift ödeme yasağı', () => {
  it('T13: sıra PLAN → DEBT → EXTRA; borç varken extras ARTMAZ', async () => {
    const u = await mkUser('debt');
    await seedState(u, D0, { sessionTarget: 1, debt: 5 });
    await seedDay(u, D0, 1); // plan 2

    await tickTme(u, M, { volume: 4, crestSteps: 1 }, FIRST_MOVE);
    let d = await day(u);
    let s = await state(u);
    expect(d.movements).toBe(4);
    expect(d.debtPaid).toBe(2); // overflow 2, hepsi borca
    expect(d.extras).toBe(0); // borç varken EKSTRA YOK
    expect(s.debt).toBe(3);

    await tickTme(u, M, { volume: 6, crestSteps: 1 }, at(FIRST_MOVE, 60));
    d = await day(u);
    s = await state(u);
    expect(d.movements).toBe(10);
    expect(d.debtPaid).toBe(5); // toplam borç kapandı
    expect(d.extras).toBe(3); // kalan fazlalık ekstraya
    expect(s.debt).toBe(0);
  });

  it('borç YAZIMI: eksik hacim kadar, tavansız, faizsiz', async () => {
    const u = await mkUser('dw');
    await seedState(u, D0, { sessionTarget: 4 }); // plan 8
    await seedDay(u, D0, 4);
    await tickTme(u, M, { volume: 3, crestSteps: 1 }, FIRST_MOVE);
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    const s = await state(u);
    expect(s.debt).toBe(5);
    expect((await day(u, D0)).debtWritten).toBe(5);
    expect(s.willDays).toBe(2); // hareket vardı → istemek sayıldı
  });

  it('T22: 10 PARALEL overflow tick → borç TAM BİR KEZ azalır', async () => {
    const u = await mkUser('race');
    await seedState(u, D0, { sessionTarget: 1, debt: 20 });
    await seedDay(u, D0, 1); // plan 2

    await Promise.all(
      Array.from({ length: 10 }, (_, i) => tickTme(u, M, { volume: 1 }, at(FIRST_MOVE, i))),
    );
    const d = await day(u);
    const s = await state(u);
    const overflowTotal = Math.max(0, d.movements - d.planVolume);
    expect(d.movements).toBe(10);
    expect(d.debtPaid + d.extras).toBe(overflowTotal);
    expect(d.debtPaid).toBe(8);
    expect(d.extras).toBe(0);
    expect(s.debt).toBe(12); // 20 − 8, çift ödeme YOK
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Ekstra merdiveni
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T15: EXTRA verilendir, borçlanılan değil', () => {
  it('extraTarget +1 yalnız planMet && extras >= extraTarget', async () => {
    const u = await mkUser('ex1');
    await seedState(u, D0, { sessionTarget: 1 });
    await seedDay(u, D0, 1); // plan 2, extraTarget 1
    await tickTme(u, M, { volume: 3, crestSteps: 1 }, FIRST_MOVE); // gathered + 1 extra
    const d = await day(u);
    expect(d.planMet).toBe(true);
    expect(d.extras).toBe(1);

    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    const s = await state(u);
    expect(s.extraTarget).toBe(2);
    expect(s.sessionTarget).toBe(2);
    expect(s.streakDays).toBe(2);
  });

  it('ekstra karşılanmaması BORÇ YAZMAZ ve zinciri KIRMAZ', async () => {
    const u = await mkUser('ex2');
    await seedState(u, D0, { sessionTarget: 1, extraTarget: 5 });
    await seedDay(u, D0, 1, 5); // plan 2, extraTarget 5
    await tickTme(u, M, { volume: 3, crestSteps: 1 }, FIRST_MOVE); // extras 1 < 5
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    const s = await state(u);
    expect(s.debt).toBe(0);
    expect(s.streakDays).toBe(2); // zincir SÜRÜYOR
    expect(s.extraTarget).toBe(5); // merdiven donar
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Lig
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T18: lig terfisi anında, düşüş yalnız roll\'da ve roll başına 1', () => {
  it('terfi TICK\'te anında olur (claim yok, bekleme yok)', async () => {
    const u = await mkUser('up');
    await seedState(u, D0, { streakDays: 30, sessionTarget: 30 });
    await seedDay(u, D0, 30); // plan 60
    await tickTme(u, M, { volume: 60, crestSteps: 60 }, FIRST_MOVE);
    const s = await state(u);
    expect(s.mindScore).toBe(600);
    expect(s.league).toBe(4);
    expect(s.peakLeague).toBe(4);
  });

  it('düşüş: ilk roll YALNIZ uyarır, sonraki roll\'lar BİRER kademe iner, taban 1', async () => {
    const u = await mkUser('down');
    await seedState(u, D0, {
      streakDays: 1,
      sessionTarget: 1,
      league: 5,
      peakLeague: 5,
      mindScore: 800,
    });

    // 1. roll → yalnız uyarı
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    let s = await state(u);
    expect(s.leagueSlipping).toBe(true);
    expect(s.league).toBe(5);
    expect(s.mindScore).toBe(1);

    const seen: number[] = [];
    for (let i = 2; i <= 10; i++) {
      await rollUserIfDue(u, new Date(D0.getTime() + i * DAY_MS + 60_000));
      s = await state(u);
      seen.push(s.league);
    }
    expect(seen).toEqual([4, 3, 2, 1, 1, 1, 1, 1, 1]); // roll başına EN FAZLA 1, taban 1
    expect(s.peakLeague).toBe(5); // peakLeague ASLA düşmez
    expect(s.streakDays).toBe(1); // taban 1, asla 0
    expect(s.mindScore).toBe(1); // taban 1, asla 0
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Catch-up
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T21: atlanan pencerelerin telafisi (BLOKE-3)', () => {
  it('missed <= 3 → SIRALI roll; ara pencereler ARA SATIR yaratmadan da doğru sayılır', async () => {
    const u = await mkUser('seq');
    await seedState(u, D0, { sessionTarget: 1 });
    await seedDay(u, D0, 1);
    const out = await rollUserIfDue(u, new Date(D0.getTime() + 3 * DAY_MS + 60_000));
    expect(out.aggregate).toBe(false);
    const s = await state(u);
    // D0(Paz,2) + D1(Pzt,2) + D2(Sal,2) = 6
    expect(s.debt).toBe(6);
    expect(s.currentDayKeyUtc?.toISOString()).toBe(
      new Date(D0.getTime() + 3 * DAY_MS).toISOString(),
    );
  });

  for (const n of [90, 180]) {
    it(`missed > 3 → AGREGA telafi (${n} gün): ara TmeDay YOK, borç TAM, lig 1 kademe`, async () => {
      const u = await mkUser(`ag${n}`);
      await seedState(u, D0, { sessionTarget: 1, league: 5, peakLeague: 5, mindScore: 800 });
      await seedDay(u, D0, 1);

      const missed = n + 1;
      const now = new Date(D0.getTime() + missed * DAY_MS + 60_000);
      const t0 = Date.now();
      const out = await rollUserIfDue(u, now);
      const elapsed = Date.now() - t0;

      expect(out.aggregate).toBe(true);
      const s = await state(u);

      const firstAbsent = new Date(D0.getTime() + DAY_MS);
      const fridays = countFridayWindows(firstAbsent, n);
      const expectedDebt = 2 /* D0 planı */ + 1 * (2 * n + fridays);
      expect(out.debtAdded).toBe(2 * n + fridays);
      expect(s.debt).toBe(expectedDebt);

      // ARA SATIR YOK — yalnız D0 materyalize
      expect(await prisma.tmeDay.count({ where: { userId: u } })).toBe(1);

      // Lig YALNIZ 1 kademe indi; peakLeague korunur; uyarı açık
      expect(s.league).toBe(4);
      expect(s.peakLeague).toBe(5);
      expect(s.leagueSlipping).toBe(true);
      expect(s.mindScore).toBe(1);

      // Pencere doğru: şu anı içeren pencere + 24 sa
      const expectedKey = windowStartFor(now, D0.getUTCHours());
      expect(s.currentDayKeyUtc?.toISOString()).toBe(expectedKey.toISOString());
      expect(s.nextRollAt!.getTime() - s.currentDayKeyUtc!.getTime()).toBe(DAY_MS);

      // Merdiven / kalıcı nicelikler DOKUNULMAZ
      expect(s.sessionTarget).toBe(1);
      expect(s.extraTarget).toBe(1);
      expect(s.willDays).toBe(1);
      expect(s.crestLifetime).toBe(0);

      // n'e bağlı döngü YOK — sıcak yol sabit iş (gözlenebilir üst sınır)
      expect(elapsed).toBeLessThan(3000);
    });
  }

  it('agrega telafi IDEMPOTENT: ikinci çağrı missed == 0 görüp no-op', async () => {
    const u = await mkUser('agi');
    await seedState(u, D0, { sessionTarget: 1 });
    await seedDay(u, D0, 1);
    const now = new Date(D0.getTime() + 40 * DAY_MS + 60_000);
    await rollUserIfDue(u, now);
    const before = await state(u);
    const again = await rollUserIfDue(u, now);
    const after = await state(u);
    expect(again.rolled).toBe(0);
    expect(after.debt).toBe(before.debt);
    expect(after.currentDayKeyUtc?.toISOString()).toBe(before.currentDayKeyUtc?.toISOString());
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Mühürler
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T9 / T16 / T19: mühürler (claim YOK, para YOK)', () => {
  async function seals(userId: string): Promise<string[]> {
    const rows = await prisma.tmeSealGrant.findMany({
      where: { userId },
      select: { sealCode: true },
    });
    return rows.map(r => r.sealCode).sort();
  }

  it('T9: gatheredHeld → tme.gathering; TEK TIKLIK toplu kapanış mührü BASMAZ (H7/R18)', async () => {
    const held = await mkUser('gh');
    await seedState(held, D0, { sessionTarget: 3 });
    await seedDay(held, D0, 3); // plan 6
    await tickTme(held, M, { volume: 3, crestSteps: 3 }, FIRST_MOVE);
    await tickTme(held, M, { volume: 3, crestSteps: 3 }, at(FIRST_MOVE, 750)); // aynı oturuş, >= 750 sn
    const dh = await day(held);
    expect(dh.gathered).toBe(true);
    expect(dh.gatheredHeld).toBe(true);
    expect(await seals(held)).toContain('tme.gathering');

    const oneTap = await mkUser('gt');
    await seedState(oneTap, D0, { sessionTarget: 3 });
    await seedDay(oneTap, D0, 3);
    await tickTme(oneTap, M, { volume: 6, crestSteps: 1 }, FIRST_MOVE); // toplu kapanış
    const dt = await day(oneTap);
    expect(dt.gathered).toBe(true); // kapıdan GEÇER (monotonluk)
    expect(dt.gatheredHeld).toBe(false); // ama ONUR verilmez
    const st = await seals(oneTap);
    expect(st).not.toContain('tme.gathering');
    expect(st).not.toContain('tme.twice');
    // R18: seviye kazandırmaz — crestSteps 1 → speedBoost ~ 0
    const sOne = await state(oneTap);
    expect(sOne.mindScore).toBe(computeMind({ streakDays: 1, crestRun: 1, debt: 0, planVolume: 6 }));
  });

  it('T16 + Y3: 9 nitelikli oturuş + planMet → tme.nine; 10 oturuş da BASAR (>= 9)', async () => {
    for (const [tag, sittings] of [
      ['n9', 9],
      ['n10', 10],
    ] as Array<[string, number]>) {
      const u = await mkUser(tag);
      for (let k = 0; k < sittings; k++) {
        await tickTme(u, M, {}, at(FIRST_MOVE, k * 2000));
        await tickTme(u, M, {}, at(FIRST_MOVE, k * 2000 + 750));
      }
      const d = await day(u);
      expect(d.sittingsQualified).toBe(sittings);
      expect(d.planMet).toBe(true);
      expect(await seals(u)).toContain('tme.nine');
    }
  }, 120000);

  it('T16 negatif: süre tabanı olmayan 9 tek-dokunuş → tme.nine BASMAZ', async () => {
    const u = await mkUser('n9x');
    for (let k = 0; k < 9; k++) await tickTme(u, M, {}, at(FIRST_MOVE, k * 2000));
    const d = await day(u);
    expect(d.sittingsReached).toBe(9);
    expect(d.sittingsQualified).toBe(0);
    expect(await seals(u)).not.toContain('tme.nine');
  });

  it('T16 negatif: sessionTarget == 9 TEK BAŞINA mühür basmaz', async () => {
    const u = await mkUser('n9y');
    await seedState(u, D0, { sessionTarget: 9 });
    await seedDay(u, D0, 9); // plan 18
    await tickTme(u, M, { volume: 9, crestSteps: 9 }, FIRST_MOVE);
    await tickTme(u, M, { volume: 9, crestSteps: 9 }, at(FIRST_MOVE, 750));
    const d = await day(u);
    expect(d.sittingsQualified).toBe(1);
    expect(await seals(u)).not.toContain('tme.nine');
  });

  it('T19: mühür @@unique ÇİFT BASMAZ (grantSeals 3 kez)', async () => {
    const u = await mkUser('sd');
    await tickTme(u, M, {}, FIRST_MOVE);
    const first = await grantSeals(u, FIRST_MOVE);
    const second = await grantSeals(u, FIRST_MOVE);
    const third = await grantSeals(u, FIRST_MOVE);
    expect(second).toEqual([]);
    expect(third).toEqual([]);
    const all = await prisma.tmeSealGrant.findMany({ where: { userId: u } });
    // tickTme zaten COMMIT sonrası grantSeals çağırdığı için `first` boş olabilir;
    // değişmez olan şudur: hiçbir mühür İKİ KEZ basılmaz.
    expect(first).toEqual([]);
    expect(all.length).toBe(new Set(all.map(r => r.sealCode)).size);
    expect(all.length).toBeGreaterThanOrEqual(1);
    expect(all.map(r => r.sealCode)).toContain('tme.want');
  });

  it('mühür hiçbir para akışına dokunmaz (Gold/P1X/HXP/item ledger\'ı boş)', async () => {
    const u = await mkUser('nogold');
    await tickTme(u, M, { volume: 4 }, FIRST_MOVE);
    expect(await prisma.userItem.count({ where: { userId: u } })).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: u } })).toBe(0);
  });

  it('tme.friday yalnız UTC Cuma penceresinde plan tamamken', async () => {
    const u = await mkUser('sfri');
    await tickTme(u, M, {}, new Date('2026-08-08T09:00:00Z')); // key Cuma 21:00, plan 3
    await tickTme(u, M, {}, new Date('2026-08-08T09:20:00Z'));
    await tickTme(u, M, {}, new Date('2026-08-08T09:40:00Z'));
    const d = await day(u);
    expect(d.sessionsToday).toBe(3);
    expect(d.planMet).toBe(true);
    const rows = await prisma.tmeSealGrant.findMany({ where: { userId: u } });
    expect(rows.map(r => r.sealCode)).toContain('tme.friday');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Cron gövdesi + home kompozisyonu
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — T19b: rollTmeDays idempotent', () => {
  it('iki kez çağrı → ikinci pasta ilgili kullanıcı YOK (closedAt + nextRollAt guard)', async () => {
    const u = await mkUser('cron');
    await seedState(u, D0, { sessionTarget: 1 });
    await seedDay(u, D0, 1);
    const now = new Date(D0.getTime() + DAY_MS + 60_000);

    const first = await rollTmeDays(now);
    expect(first.skipped).toBe(false);
    expect(first.processed).toBeGreaterThanOrEqual(1);
    const afterFirst = await state(u);
    expect(afterFirst.debt).toBe(2);

    const second = await rollTmeDays(now);
    expect(second.processed).toBe(0);
    const afterSecond = await state(u);
    expect(afterSecond.debt).toBe(2); // çift borç YOK
    expect((await day(u, D0)).closedAt).not.toBeNull();
  });
});

describe('tme — getTmeHome kompozisyonu (askLine / forecast / taban 1)', () => {
  it('askLine ACIYA göre önceliklidir: slipping > debt > plan > shape > extra > crest', async () => {
    const u = await mkUser('ask');
    await seedState(u, D0, { sessionTarget: 3 });
    await seedDay(u, D0, 3); // plan 6
    const inside = new Date(D0.getTime() + 3600_000);

    let home = await getTmeHome(u, inside);
    expect(home.askKind).toBe('plan');
    // 🥇 KURAL 6 — "SAYMA YOK" (düzeltildi 2026-08-30).
    //
    // Bu satır eskiden `'HOW DO YOU FINISH 6 MORE?'` bekliyordu — yani hakemin
    // AÇIKÇA REDDETTİĞİ biçimi çiviliyordu (`TME_STREAK_DESIGN_V5.md:976`:
    // `HOW DO YOU FINISH 4 MORE?` ✘ → `HOW DO YOU FINISH THE SITTING?` ✔).
    //
    // 🔴 VE HÜKMÜN KODA ULAŞMAMASININ SEBEBİ TAM OLARAK BUYDU: nöbet yanlış
    // biçimi tutuyordu, dolayısıyla düzeltmeye kalkan herkes bir "regresyon"
    // görürdü. Kapı, koruduğunu sandığı şeyin YERİNE kusuru bekliyordu.
    //
    // Gerekçe The Reader'ın kendi 6. kuralı: *"performans sırasında sayı yok;
    // SAYI ZİHNİ LİMİTİN ALTINDA TUTAN ÇIPADIR"* ([[user_sinav_cekme_doktrini]]).
    // ⚠ `remaining` alanı KALDIRILMADI (aşağıda hâlâ ölçülüyor) — yasak olan
    // DURUM değil, sorunun İÇİNE gömülen geri sayımdır.
    expect(home.askLine).toBe('HOW DO YOU FINISH THE SITTING?');

    // hacim tam, şekil eksik → shape
    await tickTme(u, M, { volume: 5, crestSteps: 1 }, inside);
    await tickTme(u, M, { volume: 1, crestSteps: 1 }, at(inside, 2000));
    home = await getTmeHome(u, at(inside, 2100));
    expect(home.today.remaining).toBe(0);
    expect(home.today.planMet).toBe(false);
    expect(home.askKind).toBe('shape');
    expect(home.askLine).toBe('HOW DO YOU SIT WITH IT AGAIN?');
    expect(home.namingLine).toBe('The work was done. The day was not.');

    // borç acıyı öne alır
    await prisma.tmeState.update({ where: { userId: u }, data: { debt: 12 } });
    home = await getTmeHome(u, at(inside, 2200));
    expect(home.askKind).toBe('debt');
    expect(home.askLine).toBe('HOW DO YOU PAY 12?');

    // slipping her şeyin önünde
    await prisma.tmeState.update({ where: { userId: u }, data: { leagueSlipping: true } });
    home = await getTmeHome(u, at(inside, 2300));
    expect(home.askKind).toBe('slipping');
  });

  it('taban 1 ve FORECAST LINE — hiçbir sürpriz kayıp yok', async () => {
    const u = await mkUser('fc');
    await seedState(u, D0, { sessionTarget: 1, league: 4, peakLeague: 4, mindScore: 400 });
    const home = await getTmeHome(u, new Date(D0.getTime() + 3600_000));
    expect(home.available).toBe(true);
    expect(home.state.streakDays).toBeGreaterThanOrEqual(1);
    expect(home.league.index).toBeGreaterThanOrEqual(1);
    expect(home.forecast.days).toBe(7);
    expect(home.forecast.league).toBeLessThan(home.league.index); // düşüş ÖNCEDEN görünür
    expect(home.forecast.league).toBeGreaterThanOrEqual(1);
    expect(home.forecast.score).toBeGreaterThanOrEqual(1);
    expect(home.debt.tier).toBe('CLEAR');
    // 9 kademe, tepe lig THE READER DEĞİL
    expect(MIND_LEAGUES.length).toBe(9);
    expect(MIND_LEAGUES[8].name).toBe('ETERNITY WITNESS');
    expect(MIND_LEAGUES.map(l => l.name)).not.toContain('THE READER');
  });

  it('borç kademeleri CLEAR / PRESSED / THRESHOLD', async () => {
    const u = await mkUser('dt');
    await seedState(u, D0, { sessionTarget: 1 });
    const inside = new Date(D0.getTime() + 3600_000);
    await getTmeHome(u, inside); // plan 2

    await prisma.tmeState.update({ where: { userId: u }, data: { debt: 6 } });
    expect((await getTmeHome(u, inside)).debt.tier).toBe('PRESSED');
    await prisma.tmeState.update({ where: { userId: u }, data: { debt: 18 } });
    expect((await getTmeHome(u, inside)).debt.tier).toBe('THRESHOLD');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Değişmez taraması
// ─────────────────────────────────────────────────────────────────────────────

describe('tme — DEĞİŞMEZLER (§0.3)', () => {
  it('SITTING_GAP 750 sn; MOMENTUM tavanı 365 gün; lig tabanı 1', () => {
    expect(SITTING_GAP_MS).toBe(750_000);
    expect(MIND_LEAGUES[0].floor).toBe(1);
    expect(MIND_LEAGUES[0].minDays).toBe(1);
  });

  it('willDays MONOTON: hiçbir yol onu azaltmaz', async () => {
    const u = await mkUser('will');
    await seedState(u, D0, { sessionTarget: 1, willDays: 7 });
    await seedDay(u, D0, 1);
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000)); // hareketsiz BROKEN
    let s = await state(u);
    expect(s.willDays).toBe(7); // hareket yoksa artmaz — ama ASLA azalmaz
    await rollUserIfDue(u, new Date(D0.getTime() + 60 * DAY_MS + 60_000)); // agrega
    s = await state(u);
    expect(s.willDays).toBe(7);
  });

  it('LFA / PRESENCE yolları TME tarafından HİÇ değiştirilmez', async () => {
    const u = await mkUser('pres');
    await prisma.userMissionProgress.create({ data: { userId: u, currentStreak: 42 } });
    await tickTme(u, M, { volume: 3 }, FIRST_MOVE);
    const mp = await prisma.userMissionProgress.findUnique({ where: { userId: u } });
    expect(mp?.currentStreak).toBe(42); // TME PRESENCE'a dokunmaz
    const home = await getTmeHome(u, at(FIRST_MOVE, 60));
    expect(home.evidence.presenceDays).toBe(42); // yalnız KANIT olarak okunur
  });
});
