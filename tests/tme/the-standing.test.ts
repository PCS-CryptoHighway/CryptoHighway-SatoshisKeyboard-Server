/**
 * THE STANDING — "başaramazken denemeye DEVAM ettin" (TME_STREAK_DESIGN_V5 §6)
 *
 * ═══ NE ÖLÇÜLÜYOR ════════════════════════════════════════════════════════
 * DURUŞ KANITI = ARDIŞIK İKİNCİ SONUÇSUZ DENEME. Bir kez denemek
 * "denedim"dir; iki kez üst üste, AYNI pair'de, sonuç alamadan denemek
 * "kalkamamaya devam ediyorum"dur.
 *
 * Belgenin ALTI KAPISI (§6.2, hepsi VE'li) ve ÜÇ TAVANI (§6.3) burada tek
 * tek çivilenir. Her kapı KENDİ testini alır — bir kapının yokluğunda
 * diğerlerinin yeşil kalması, korumanın ölçülemez olduğu anlamına gelirdi.
 *
 * ═══ NEDEN `openStandAttempt` DOĞRUDAN SÜRÜLÜYOR ═════════════════════════
 * Kanıtın girdisi sunucunun kendi yazdığı `MarketDeployment` satırlarıdır ve
 * bu test onları DOĞRUDAN kurar. Böylece emir yaşam döngüsünün tamamını
 * (rezervasyon · matcher · expiry) simüle etmeden ALTI KAPI tek tek
 * sürülebilir — her senaryo deterministik ve tek değişkenli olur.
 *
 * ⚠ Bunun karşılığında "gerçek yoldan geçiyor mu" sorusu AYRI çivilenir:
 * `market.deployment.service.ts`in LIMIT dalında `openStandAttempt` çağrısı
 * var mı — yapısal iddia, aşağıdaki son describe. İkisi olmadan biri
 * eksiktir: davranış doğru ama kablo yoksa özellik ölüdür
 * ([[feedback_var_olmak_anlamli_degil]]).
 *
 * ═══ 🔴 ZAMAN DETERMİNİSTİK ══════════════════════════════════════════════
 * Her çağrıya açık `now` verilir; wall-clock kullanılmaz (landed TME
 * testlerinin deseni).
 */
import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  STAND_CHAIN_WINDOW_MS,
  STAND_MIN_HELD_MS,
  getTmeHome,
  grantSeals,
  openStandAttempt,
  rollUserIfDue,
  standSane,
} from '../../src/features/tme/tme.service';
import { DAY_MS } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

const D0 = new Date('2026-08-02T21:00:00Z'); // Pazar 21:00 → sessionsToday 2
const T0 = new Date('2026-08-03T09:00:00Z');
const REF = new Prisma.Decimal(100);

let seq = 0;
const uid = (tag: string) => `std${String((seq += 1)).padStart(3, '0')}${tag}`.slice(0, 40);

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

/** Referans fiyatı 100, 24s aralığı 90–110 olan bir pair. */
async function mkPair(tag: string): Promise<string> {
  const mk = async (t: string) => {
    const it = await prisma.item.create({
      data: {
        itemCode: uid(t).toUpperCase(),
        name: t,
        description: t,
        imageUrl: '',
        status: 'ACTIVE',
      },
    });
    return it.id;
  };
  const base = await mk(`b${tag}`);
  const quote = await mk(`q${tag}`);
  const pair = await prisma.techNetwork.create({
    data: {
      baseItemId: base,
      quoteAsset: 'ITEM',
      quoteItemId: quote,
      status: 'ACTIVE',
      lastPrice: REF,
      low24h: new Prisma.Decimal(90),
      high24h: new Prisma.Decimal(110),
    },
  });
  return pair.id;
}

/** Sunucunun yazacağı emir satırını DOĞRUDAN kurar. */
async function mkOrder(
  userId: string,
  techNetworkId: string,
  o: {
    price?: number;
    createdAt: Date;
    status?: 'OPEN' | 'PARTIAL' | 'FILLED' | 'CANCELLED';
    filledQuantity?: number;
    cancelledAt?: Date | null;
    reserved?: boolean;
  },
): Promise<{ id: string; type: string; price: Prisma.Decimal | null; reservedAmount: Prisma.Decimal | null; reservedItemId: string | null; techNetworkId: string; createdAt: Date }> {
  const row = await prisma.marketDeployment.create({
    data: {
      userId,
      techNetworkId,
      side: 'BUY',
      type: 'LIMIT',
      status: o.status ?? 'OPEN',
      quantity: 1,
      filledQuantity: o.filledQuantity ?? 0,
      remainingQty: 1 - (o.filledQuantity ?? 0),
      price: new Prisma.Decimal(o.price ?? 100),
      reservedAmount: (o.reserved ?? true) ? new Prisma.Decimal(100) : null,
      createdAt: o.createdAt,
      cancelledAt: o.cancelledAt ?? null,
    },
  });
  return {
    id: row.id,
    type: row.type,
    price: row.price,
    reservedAmount: row.reservedAmount,
    reservedItemId: row.reservedItemId,
    techNetworkId: row.techNetworkId,
    createdAt: row.createdAt,
  };
}

async function seedState(userId: string, patch: Record<string, unknown> = {}) {
  await prisma.tmeState.create({
    data: {
      userId,
      dayAnchorHourUtc: D0.getUTCHours(),
      currentDayKeyUtc: D0,
      nextRollAt: new Date(D0.getTime() + DAY_MS),
      ...patch,
    },
  });
}

async function seedDay(userId: string, sessionTarget = 2, dayKey: Date = D0) {
  await prisma.tmeDay.create({
    data: {
      userId,
      dayKeyUtc: dayKey,
      planVolume: 2 * sessionTarget,
      sessionsToday: 2,
      sessionTargetSnap: sessionTarget,
      extraTargetSnap: 1,
    },
  });
}

const state = (userId: string) => prisma.tmeState.findUniqueOrThrow({ where: { userId } });

/** Planı (2 hareket) tamamlar — shape kapısı da geçsin diye İKİ ayrı oturuş. */
async function tickTmeIki(userId: string) {
  const { tickTme } = await import('../../src/features/tme/tme.service');
  const metrik = 'OMEGATSU_COMPLETE' as const;
  await tickTme(userId, metrik, { volume: 1 }, T0);
  await tickTme(userId, metrik, { volume: 1 }, new Date(T0.getTime() + STAND_MIN_HELD_MS + 1000));
}
const day = (userId: string, dayKey: Date = D0) =>
  prisma.tmeDay.findUniqueOrThrow({ where: { userId_dayKeyUtc: { userId, dayKeyUtc: dayKey } } });
const attempts = (userId: string) =>
  prisma.tmeStandAttempt.findMany({ where: { userId }, orderBy: { openedAt: 'asc' } });

async function setFlags(tme: boolean, stand: boolean) {
  for (const [key, enabled] of [
    ['TME_ENABLED', tme],
    ['TME_STAND_ENABLED', stand],
  ] as const) {
    await prisma.featureFlag.upsert({
      where: { key },
      update: { enabled, rolloutPercent: 100 },
      create: { key, enabled, rolloutPercent: 100 },
    });
  }
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

/**
 * Bir SONUÇSUZ DENEME (BARREN) kurar: makul fiyat + rezervasyon + ≥750 sn
 * açık kalmış + hiç dolmamış + CANCELLED.
 */
async function barrenOrder(userId: string, pair: string, opened: Date, closed: Date) {
  return mkOrder(userId, pair, {
    createdAt: opened,
    status: 'CANCELLED',
    filledQuantity: 0,
    cancelledAt: closed,
  });
}

beforeAll(async () => {
  await resetDatabase();
  await setFlags(true, true);
}, 120000);

afterAll(async () => {
  // 🔴 `redisClient.quit()` ÇAĞRILMAZ — ölçüldü (2026-08-29): `--runInBand`'de
  // tüm süitler TEK süreçte koşar ve Redis istemcisi PAYLAŞIKTIR. Bu dosya
  // onu kapatınca ARDINDAN gelen süitler `featureFlag.cache.read_failed:
  // The client is closed` ile düştü — tek turda 11 → 59 kırmızı. Kapatan
  // dosya kendi yeşilliğini korur, bedeli komşusu öder.
  //
  // ⚠ Depoda `quit()` çağıran 8+ dosya var ve bugün zarar vermiyorlar;
  // koruyan şey yalnız KOŞUM SIRASI — yani yazılı olmayan bir varsayım.
  // Burada o varsayıma yaslanılmaz.
  await prisma.$disconnect();
});

// ─────────────────────────────────────────────────────────────────────────
describe('🔴 VAKUM KORUMASI — açık bayrakla defter GERÇEKTEN yazıyor', () => {
  it('LIMIT + rezervasyon → deneme satırı doğar', async () => {
    // Bu geçmezse aşağıdaki her "satır doğmadı" iddiası boş kümeyi ölçerdi.
    const u = await mkUser('vak');
    const p = await mkPair('vak');
    await seedState(u);
    await seedDay(u);
    const o = await mkOrder(u, p, { createdAt: T0 });
    await openStandAttempt(u, o, T0);

    const rows = await attempts(u);
    expect(rows).toHaveLength(1);
    expect(rows[0].outcome).toBe('PENDING');
    expect(rows[0].sane).toBe(true);
    expect(rows[0].chainIndex).toBe(1);
  });
});

describe('ÇİFT KARANLIK — açılmamış sistem defter tutmaz', () => {
  it('TME_STAND_ENABLED kapalıyken HİÇBİR satır doğmaz', async () => {
    const u = await mkUser('krn');
    const p = await mkPair('krn');
    await seedState(u);
    await seedDay(u);
    await setFlags(true, false);
    try {
      await openStandAttempt(u, await mkOrder(u, p, { createdAt: T0 }), T0);
      expect(await attempts(u)).toHaveLength(0);
    } finally {
      await setFlags(true, true);
    }
  });

  it('TME_ENABLED kapalıyken de HİÇBİR satır doğmaz', async () => {
    const u = await mkUser('krn2');
    const p = await mkPair('krn2');
    await seedState(u);
    await seedDay(u);
    await setFlags(false, true);
    try {
      await openStandAttempt(u, await mkOrder(u, p, { createdAt: T0 }), T0);
      expect(await attempts(u)).toHaveLength(0);
    } finally {
      await setFlags(true, true);
    }
  });
});

describe('ALTI KAPI — hepsi VE\'li', () => {
  it('KAPI 2 · TAAHHÜT: rezervasyonsuz emir deneme SAYILMAZ', async () => {
    const u = await mkUser('k2');
    const p = await mkPair('k2');
    await seedState(u);
    await seedDay(u);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: T0, reserved: false }), T0);
    expect(await attempts(u)).toHaveLength(0);
  });

  it('KAPI 1 · MAKULLÜK: bant dışı fiyat `sane=false` ile DONAR', async () => {
    const u = await mkUser('k1');
    const p = await mkPair('k1');
    await seedState(u);
    await seedDay(u);
    // ref 100, bant ±%25 → [75,125]; 24s aralığı [90,110]. 500 ikisinde de yok.
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: T0, price: 500 }), T0);
    const rows = await attempts(u);
    expect(rows).toHaveLength(1);
    expect(rows[0].sane).toBe(false);
  });

  it('KAPI 1 · saf fonksiyon: bant ∪ 24s aralığı', () => {
    const lo = new Prisma.Decimal(90);
    const hi = new Prisma.Decimal(110);
    expect(standSane(new Prisma.Decimal(80), REF, lo, hi)).toBe(true); // ±%25 içinde
    expect(standSane(new Prisma.Decimal(108), REF, lo, hi)).toBe(true); // ikisinde de
    expect(standSane(new Prisma.Decimal(500), REF, lo, hi)).toBe(false);
    // FAIL-CLOSED: referans yoksa kanıt üretilmez.
    expect(standSane(new Prisma.Decimal(100), null, lo, hi)).toBe(false);
  });

  it('KAPI 3 · DURDU: <750 sn açık kalan emir VOID', async () => {
    const u = await mkUser('k3');
    const p = await mkPair('k3');
    await seedState(u);
    await seedDay(u);
    const kisa = new Date(T0.getTime() + STAND_MIN_HELD_MS - 1000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kisa), T0);
    // İkinci taahhüt önceki denemeyi TEMBEL çözer.
    const t2 = new Date(kisa.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const rows = await attempts(u);
    expect(rows[0].outcome).toBe('VOID');
    expect(rows[0].creditedAt).toBeNull();
    expect(rows[1].chainIndex).toBe(1); // zincir başlamadı
    expect((await state(u)).standRun).toBe(0);
  });

  it('KAPI 4 · SONUÇSUZ: dolan emir RESULTED — "başardın, kalktın"', async () => {
    const u = await mkUser('k4');
    const p = await mkPair('k4');
    await seedState(u);
    await seedDay(u);
    const dolan = await mkOrder(u, p, {
      createdAt: T0,
      status: 'FILLED',
      filledQuantity: 1,
    });
    await openStandAttempt(u, dolan, T0);
    const t2 = new Date(T0.getTime() + STAND_MIN_HELD_MS + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const rows = await attempts(u);
    expect(rows[0].outcome).toBe('RESULTED');
    expect(rows[1].chainIndex).toBe(1);
    expect((await state(u)).standLifetime).toBe(0);
  });

  it('KAPI 6 · SÜREKLİLİK: ARDIŞIK İKİNCİ sonuçsuz deneme KANITTIR', async () => {
    const u = await mkUser('k6');
    const p = await mkPair('k6');
    await seedState(u);
    await seedDay(u);

    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const rows = await attempts(u);
    expect(rows[0].outcome).toBe('BARREN');
    expect(rows[0].creditedAt).not.toBeNull(); // ← KANIT
    expect(rows[1].chainIndex).toBe(2);

    const s = await state(u);
    expect({ run: s.standRun, life: s.standLifetime, peak: s.standPeak }).toEqual({
      run: 1,
      life: 1,
      peak: 1,
    });
    expect((await day(u)).standProofs).toBe(1);
  });
});

describe('ZİNCİR KIRILMA TABLOSU (§6.4b)', () => {
  it('>12 saat: zincir KOPMUŞ, kanıt yok', async () => {
    const u = await mkUser('gec');
    const p = await mkPair('gec');
    await seedState(u);
    await seedDay(u);
    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);

    const gec = new Date(kapanis.getTime() + STAND_CHAIN_WINDOW_MS + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: gec }), gec);

    const rows = await attempts(u);
    expect(rows[0].outcome).toBe('BARREN');
    expect(rows[0].creditedAt).toBeNull();
    expect(rows[1].chainIndex).toBe(1);
  });

  it('FARKLI PAIR: başka bir "yer", kanıt yok', async () => {
    const u = await mkUser('pair');
    const p1 = await mkPair('pa1');
    const p2 = await mkPair('pa2');
    await seedState(u);
    await seedDay(u);
    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p1, T0, kapanis), T0);

    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p2, { createdAt: t2 }), t2);

    const rows = await attempts(u);
    expect(rows.find(r => r.techNetworkId === p1)!.creditedAt).toBeNull();
    expect(rows.find(r => r.techNetworkId === p2)!.chainIndex).toBe(1);
    expect((await state(u)).standLifetime).toBe(0);
  });

  it('PENDING (park-et-unut): süreklilik YOK — B1 deliği kapalı', async () => {
    const u = await mkUser('park');
    const p = await mkPair('park');
    await seedState(u);
    await seedDay(u);
    // Emir HİÇ kapanmıyor (park) ⇒ sonsuza dek PENDING ⇒ BARREN olamaz.
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: T0, status: 'OPEN' }), T0);
    const t2 = new Date(T0.getTime() + STAND_MIN_HELD_MS + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2, status: 'OPEN' }), t2);

    const rows = await attempts(u);
    expect(rows[0].outcome).toBe('PENDING');
    expect(rows[1].chainIndex).toBe(1);
    expect((await state(u)).standLifetime).toBe(0);
  });
});

describe('TAVANLAR (§6.3) — balina ile yeni oyuncunun tavanı AYNI', () => {
  it('ADIM TAVANI: 750 sn içinde İKİNCİ kanıt kredilenmez', async () => {
    const u = await mkUser('adim');
    const pA = await mkPair('adA');
    const pB = await mkPair('adB');
    await seedState(u);
    await seedDay(u);

    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, pA, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 10_000);
    await openStandAttempt(u, await mkOrder(u, pA, { createdAt: t2 }), t2); // kanıt 1

    // AYNI 750 sn penceresinde başka pair'de ikinci zincir → kredilenmemeli.
    await openStandAttempt(u, await barrenOrder(u, pB, T0, kapanis), t2);
    const t3 = new Date(t2.getTime() + 20_000);
    await openStandAttempt(u, await mkOrder(u, pB, { createdAt: t3 }), t3);

    const s = await state(u);
    expect(s.standLifetime).toBe(1); // 10 pair'de paralel iptal = 1 basamak
    expect((await day(u)).standProofs).toBe(1);
  });

  it('GÜN TAVANI: standProofs sessionsToday\'i AŞMAZ; tavan üstü YANAR ama chainedAt yazılır', async () => {
    const u = await mkUser('gun');
    await seedState(u);
    await seedDay(u); // sessionsToday = 2
    // Üç ayrı pair'de üç zincir; adım tavanını aşmak için aralar >750 sn.
    let t = T0;
    const beklenen = [1, 2, 2]; // üçüncü kanıt YANAR
    for (let i = 0; i < 3; i++) {
      const p = await mkPair(`gn${i}`);
      const kapanis = new Date(t.getTime() + STAND_MIN_HELD_MS + 5_000);
      await openStandAttempt(u, await barrenOrder(u, p, t, kapanis), t);
      const t2 = new Date(kapanis.getTime() + 10_000);
      await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);
      expect((await day(u)).standProofs).toBe(beklenen[i]);
      t = new Date(t2.getTime() + STAND_MIN_HELD_MS + 10_000);
    }
    const s = await state(u);
    expect(s.standLifetime).toBe(2);

    // Tavan üstü adım: credit YOK ama süreklilik OLGUSU ledger'da.
    const yanan = (await attempts(u)).filter(r => r.creditedAt === null && r.chainedAt !== null);
    expect(yanan.length).toBeGreaterThanOrEqual(1);
  });

  it('IDEMPOTENCY: aynı emir iki kez kablolanırsa TEK deneme doğar', async () => {
    const u = await mkUser('idem');
    const p = await mkPair('idem');
    await seedState(u);
    await seedDay(u);
    const o = await mkOrder(u, p, { createdAt: T0 });
    await openStandAttempt(u, o, T0);
    await openStandAttempt(u, o, T0);
    expect(await attempts(u)).toHaveLength(1);
  });
});

describe('§6.5 VERMEDİKLERİ — sert liste', () => {
  it('kanıt planMet/movements/debt/mindScore/crest\'e DOKUNMAZ', async () => {
    const u = await mkUser('ver');
    const p = await mkPair('ver');
    await seedState(u, { mindScore: 7, crestRun: 3, debt: 5, streakDays: 4 });
    await seedDay(u);

    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const s = await state(u);
    const d = await day(u);
    expect({
      mindScore: s.mindScore,
      crestRun: s.crestRun,
      debt: s.debt,
      streakDays: s.streakDays,
      movements: d.movements,
      planMet: d.planMet,
      sittingsReached: d.sittingsReached,
      neden:
        'Duruş TME\'nin kendi para biriminde ödenir: seviyenin kendisi. Hiçbir ' +
        'para birimi, hiçbir plan etkisi, hiçbir borç azaltması YOKTUR.',
    }).toMatchObject({
      mindScore: 7,
      crestRun: 3,
      debt: 5,
      streakDays: 4,
      movements: 0,
      planMet: false,
      sittingsReached: 0,
    });
    expect(s.standLifetime).toBe(1); // yalnız duruş defteri yürüdü
  });
});

describe('ROLL ETKİSİ (§2.6) — süreklilik her gün ödeme ister', () => {
  it('KANITSIZ gün standRun\'ı SIFIRLAR', async () => {
    const u = await mkUser('roll0');
    await seedState(u, { standRun: 5, standLifetime: 5, standPeak: 5 });
    await seedDay(u); // standProofs = 0
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));

    const s = await state(u);
    expect({ run: s.standRun, life: s.standLifetime, peak: s.standPeak }).toEqual({
      run: 0, // derinlik sıfırlanır
      life: 5, // MONOTON — asla düşmez
      peak: 5, // MONOTON
    });
  });

  it('KANITLI gün standRun\'ı KORUR', async () => {
    const u = await mkUser('roll1');
    await seedState(u, { standRun: 3, standLifetime: 3, standPeak: 3 });
    await seedDay(u);
    await prisma.tmeDay.update({
      where: { userId_dayKeyUtc: { userId: u, dayKeyUtc: D0 } },
      data: { standProofs: 1 },
    });
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    expect((await state(u)).standRun).toBe(3);
  });

  it('HAREKETSİZ ama KANITLI gün willDays\'i ARTIRIR', async () => {
    // v5: "başaramazken denemeye devam ettin" bir İSTEK beyanıdır.
    const u = await mkUser('will');
    await seedState(u, { willDays: 2 });
    await seedDay(u);
    await prisma.tmeDay.update({
      where: { userId_dayKeyUtc: { userId: u, dayKeyUtc: D0 } },
      data: { standProofs: 1 },
    });
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    expect((await state(u)).willDays).toBe(3);
  });

  it('HAREKETSİZ ve KANITSIZ gün willDays\'i artırMAZ', async () => {
    const u = await mkUser('will0');
    await seedState(u, { willDays: 2 });
    await seedDay(u);
    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));
    expect((await state(u)).willDays).toBe(2);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// ═══ T1 (R6 teknik RET'i) — MANŞET VAKASI GERÇEK YOLDAN ══════════════
//
// 🔴 YUKARIDAKİ İKİ SENARYO GÜNÜ `seedDay` İLE ELLE KURUYOR ve `standProofs`u
// DOĞRUDAN yazıyor. Yani `closeWindowInto`'nun ARİTMETİĞİNİ kanıtlıyorlar,
// mekaniğin GERÇEK YOLDAN ulaşılabilirliğini DEĞİL. Ve tam orada bir kusur
// saklıydı: hareketsiz bir günde `TmeDay` satırı HİÇ DOĞMUYORDU
// (`ensureTmeDay` yalnız `tickTme` ve `getTmeHome`'dan çağrılıyor), bu yüzden
// `creditStandProof` `day === null` dalına düşüp kanıtı kredilemiyordu.
//
// Bu blok gün satırını TOHUMLAMAZ — hareketsiz günü olduğu gibi bırakır ve
// kanıtı EMİR YOLUNDAN üretir. Aynı dosyanın kendi disiplini:
// *"davranış doğru ama kablo yoksa özellik ölüdür."*
describe('🔴 T1 · HAREKETSİZ GÜN — gün satırı TOHUMLANMADAN', () => {
  it('kanıt kredilenir ve gün satırı BURADA doğar', async () => {
    const u = await mkUser('t1a');
    const p = await mkPair('t1a');
    await seedState(u); // ← seedDay YOK: hareketsiz gün, satır yok

    expect(await prisma.tmeDay.findUnique({
      where: { userId_dayKeyUtc: { userId: u, dayKeyUtc: D0 } },
    })).toBeNull();

    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const rows = await attempts(u);
    expect(rows[0].outcome).toBe('BARREN');
    expect(rows[0].creditedAt).not.toBeNull(); // ← eskiden NULL kalıyordu
    expect((await day(u)).standProofs).toBe(1);
    expect((await state(u)).standRun).toBe(1);
  });

  it('ve roll o günü İSTEK sayar — willDays ARTAR (§2.6 manşeti)', async () => {
    const u = await mkUser('t1b');
    const p = await mkPair('t1b');
    await seedState(u, { willDays: 2 });

    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    await rollUserIfDue(u, new Date(D0.getTime() + DAY_MS + 60_000));

    const s = await state(u);
    expect(s.willDays).toBe(3); // hareket 0, kanıt 1 → İSTEK sayıldı
    expect(s.standRun).toBe(1); // kanıtlı gün derinliği KORUR
  });

  it('gün satırı EKONOMİK OLARAK NÖTR doğar (plan formülü aynı)', async () => {
    // Satırın doğması borcu/planı DEĞİŞTİRMEZ: `closeWindowInto`'nun
    // `day == null` dalıyla BİREBİR aynı iki formül kullanılır.
    const u = await mkUser('t1c');
    const p = await mkPair('t1c');
    await seedState(u); // sessionTarget varsayılanı

    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const d = await day(u);
    const st = await state(u);
    expect(d.sessionsToday).toBe(2); // D0 = Pazar 21:00 → 2 oturuş
    expect(d.planVolume).toBe(d.sessionsToday * d.sessionTargetSnap);
    expect(d.movements).toBe(0); // kanıt HAREKET DEĞİLDİR
    expect(st.debt).toBe(0); // roll'dan önce borç yazılmaz
  });
});

describe('FAZ 2a · GÖRÜNÜRLÜK — defter tutuluyor ama oyuncu göremiyorsa yarımdır', () => {
  /**
   * Planın kendi yasası: *"flag = borç saatinin başlaması; yüzey yoksa oyuncu
   * GÖREMEDİĞİ bir borç biriktirir"*. FAZ 1 defteri yazdı; bu blok o defterin
   * `/tme/home`da gerçekten göründüğünü çiviler.
   */
  async function kanitliOyuncu(tag: string) {
    const u = await mkUser(tag);
    const p = await mkPair(tag);
    await seedState(u);
    await seedDay(u);
    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);
    return { u, p, t2 };
  }

  it('/tme/home `stand{}` taşıyor ve sayılar defterle AYNI', async () => {
    const { u, t2 } = await kanitliOyuncu('h1');
    const home = await getTmeHome(u, t2);
    const s = await state(u);
    expect(home.stand).toEqual({
      run: s.standRun,
      lifetime: s.standLifetime,
      peak: s.standPeak,
      proofsToday: 1,
      capToday: 2, // sessionsToday
      // Son ÇÖZÜLMÜŞ deneme BARREN ve pencere açık ⇒ zincir SÜRÜYOR.
      // Kredilenmiş olması halkayı kapatmaz; chainIndex 3, 4 … diye ilerler.
      chainOpen: true,
    });
    expect(home.stand.lifetime).toBe(1);
  });

  it('AÇIK ZİNCİR görünür: son ÇÖZÜLMÜŞ deneme BARREN ve pencere içinde', async () => {
    const { u, t2 } = await kanitliOyuncu('h2');
    // Şu an: deneme1 BARREN (credit'li) · deneme2 PENDING.
    // Son ÇÖZÜLMÜŞ deneme BARREN ⇒ zincir açık, soru sorulmalı.
    const home = await getTmeHome(u, new Date(t2.getTime() + 1000));
    expect({
      chainOpen: home.stand.chainOpen,
      neden:
        'En son BİTMİŞ deneme sonuçsuzdu ve pencere hâlâ açık — "aynı yerde ' +
        'tekrar dene" sorusu tam da burada geçerlidir.',
    }).toMatchObject({ chainOpen: true });
  });

  it('SONUÇLANAN deneme zinciri KAPATIR — chainOpen düşer', async () => {
    // "Başardın, kalktın": dolan emir bir SONUÇTUR, duruş değil.
    const u = await mkUser('h2b');
    const p = await mkPair('h2b');
    await seedState(u);
    await seedDay(u);
    const dolan = await mkOrder(u, p, { createdAt: T0, status: 'FILLED', filledQuantity: 1 });
    await openStandAttempt(u, dolan, T0);
    const t2 = new Date(T0.getTime() + STAND_MIN_HELD_MS + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const home = await getTmeHome(u, new Date(t2.getTime() + 1000));
    expect(home.stand.chainOpen).toBe(false);
  });

  it('PENCERE KAPANINCA chainOpen düşer', async () => {
    const u = await mkUser('h3');
    const p = await mkPair('h3');
    await seedState(u);
    await seedDay(u);
    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const gec = new Date(kapanis.getTime() + STAND_CHAIN_WINDOW_MS + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: gec }), gec);

    const home = await getTmeHome(u, new Date(gec.getTime() + 1000));
    expect(home.stand.chainOpen).toBe(false);
  });

  it('askLine ÖNCELİĞİ: shape > stand > extra', async () => {
    // Plan TAMAM (hacim + şekil) ⇒ shape düşer. Açık zincir varsa `stand`
    // `extra`yı YENER — açık bir mücadele, "bir tane daha ver"den yakın bir acıdır.
    const u = await mkUser('h4');
    const p = await mkPair('h4');
    await seedState(u, { sessionTarget: 1 });
    await seedDay(u, 1); // planVolume 2, sessionsToday 2
    await tickTmeIki(u);

    const kapanis = new Date(T0.getTime() + STAND_MIN_HELD_MS + 5_000);
    await openStandAttempt(u, await barrenOrder(u, p, T0, kapanis), T0);
    const t2 = new Date(kapanis.getTime() + 60_000);
    await openStandAttempt(u, await mkOrder(u, p, { createdAt: t2 }), t2);

    const home = await getTmeHome(u, new Date(t2.getTime() + 1000));
    expect({ askKind: home.askKind, askLine: home.askLine }).toMatchObject({
      askKind: 'stand',
      askLine: 'HOW DO YOU TRY AGAIN IN THE SAME PLACE?',
    });
  });

  it('MÜHÜRLER: first_stand kanıtla doğar, unmoved 9 derinlikte', async () => {
    const u = await mkUser('h5');
    await seedState(u, { standLifetime: 1, standRun: 1 });
    await seedDay(u);
    let seals = await grantSeals(u, T0);
    expect(seals).toContain('tme.first_stand');
    expect(seals).not.toContain('tme.unmoved');

    await prisma.tmeState.update({ where: { userId: u }, data: { standRun: 9 } });
    seals = await grantSeals(u, T0);
    expect(seals).toContain('tme.unmoved');
  });

  it('BAYRAK KAPALIYKEN home `stand{}` taşır ama SIFIRDIR', async () => {
    const u = await mkUser('h6');
    await setFlags(false, false);
    try {
      const home = await getTmeHome(u, T0);
      expect(home.available).toBe(false);
      expect(home.stand).toEqual({
        run: 0,
        lifetime: 0,
        peak: 0,
        proofsToday: 0,
        capToday: 0,
        chainOpen: false,
      });
    } finally {
      await setFlags(true, true);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe('KABLO — davranış doğru olsa bile çağrılmıyorsa özellik ÖLÜDÜR', () => {
  const SRC = path.join(
    process.cwd(),
    'src/features/marketplace/deployment/market.deployment.service.ts',
  );

  /** Yorumları düşür — `// openStandAttempt(...)` bir ÇAĞRI DEĞİLDİR. */
  function koduAyikla(src: string): string {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        if (i < 0) return l;
        const once = l.slice(0, i);
        return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
      })
      .join('\n');
  }

  const kod = koduAyikla(fs.readFileSync(SRC, 'utf-8'));

  it('🔴 VAKUM: kaynak gerçekten okundu', () => {
    expect(kod.length).toBeGreaterThan(5000);
    expect(kod).toContain('createMarketDeployment');
  });

  it('LIMIT dalında `openStandAttempt` çağrılıyor', () => {
    const i = kod.indexOf("if (result.type === 'LIMIT')");
    expect(i).toBeGreaterThan(0);
    const dal = kod.slice(i, i + 1500);
    // 🔴 DESEN `void openStandAttempt(` — SALT `openStandAttempt(` DEĞİL.
    // Ölçüldü (mutasyon M7, ilk tur): `void 0 && openStandAttempt(` çağrıyı
    // ETKİSİZLEŞTİRİR ama metin yerinde durur; gevşek desen o mutasyonu
    // YEŞİL geçirdi. Bir çağrının VAR OLMASI, ÇALIŞTIĞI anlamına gelmez
    // ([[feedback_var_olmak_anlamli_degil]]).
    expect({
      cagriliyor: /\bvoid\s+openStandAttempt\s*\(/.test(dal),
      neden:
        'Duruş kanıtı bir LIMIT emrinin AÇILIŞINDAN doğar. Kablo yoksa altı ' +
        'kapı da doğru çalışır ve HİÇBİR ŞEY olmaz — sessiz ölü özellik.',
    }).toMatchObject({ cagriliyor: true });
  });

  it('MARKET dalına SIZMAMIŞ — MARKET emri anında dolar, duruş değildir', () => {
    const i = kod.indexOf("if (result.type === 'MARKET')");
    const j = kod.indexOf("if (result.type === 'LIMIT')");
    expect(i).toBeGreaterThan(0);
    expect(kod.slice(i, j)).not.toContain('openStandAttempt(');
  });
});
