import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { CronExpressionParser } from 'cron-parser';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import ordersRouter from '../../src/features/orders/orders.route';
import {
  convergenceSettlementAt,
  getOrderStandings,
  settleDueConvergences,
  utcWeekKey,
  __resetOrderCache,
} from '../../src/features/orders/orders.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * ORDERS — `OrderStandings.settlementAt` (S-SETTLE, 2026-10-02).
 *
 * iOS Order Hub aciliyet kartı ve Convergence hatırlatıcısı bu alanı okur
 * (`OrderStandingsData.settlementAt: String?`); alan gelmezse ikisi de karanlık
 * (iOS `durustluk_guard` D11). Alan = `weekKey` haftasının KESİM anı: `utcWeekKey`in
 * döndüğü, katkının yeni haftaya aktığı ve `settleDueConvergences`in haftayı
 * vadesi gelmiş saydığı an. Gold + Crest'i yazan cron (02:15 UTC) bu andan
 * sonraki ilk tiktir — ödeme gecikmesi, kesim değil.
 *
 *  K1 hafta sınırı — Pazar 23:59:59.999 / Pazartesi 00:00 / yıl dönümü / artık yıl / DST haftası
 *  K2 saat dilimi — AYRI süreçlerde gerçek TZ ile aynı UTC anı (vakum: ofset gerçekten değişti)
 *  K3 null hâli — türetilemeyen anahtar null; kapalı bayrakta alan hiç yok
 *  K4 kesim işiyle aynı an — ödül işi kesimden 1 ms önce haftayı ödemez, kesimde öder;
 *     `orders.settle` cron'unun gerçek tikleri: önceki tik ödemez, kesimden sonraki ilk tik öder
 *  K5 tel — GET /orders/standings JSON'unda `data.settlementAt` iOS'un çözdüğü biçimde
 *
 * Beklenen anlar LİTERAL yazılır: türetme formülünden hesaplanan beklenti,
 * formül kayınca onunla birlikte kayardı.
 */

const USER_A = 'ordSettleAtUser0001';
const USER_B = 'ordSettleAtUser0002';
const HAFTA_MS = 7 * 24 * 60 * 60 * 1000;
const ISO_KESIM = /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/;

// [an, beklenen weekKey, beklenen settlementAt]
const SINIRLAR: Array<[string, string, string]> = [
  ['2026-07-21T12:00:00.000Z', '2026-07-20', '2026-07-27T00:00:00.000Z'], // Salı
  ['2026-07-20T00:00:00.000Z', '2026-07-20', '2026-07-27T00:00:00.000Z'], // Pazartesi ilk an
  ['2026-07-26T23:59:59.999Z', '2026-07-20', '2026-07-27T00:00:00.000Z'], // Pazar son an
  ['2026-07-27T00:00:00.000Z', '2026-07-27', '2026-08-03T00:00:00.000Z'], // kesim anı → yeni hafta
  ['2026-12-31T18:00:00.000Z', '2026-12-28', '2027-01-04T00:00:00.000Z'], // yıl dönümü
  ['2028-02-29T09:00:00.000Z', '2028-02-28', '2028-03-06T00:00:00.000Z'], // artık gün
  ['2026-10-25T01:30:00.000Z', '2026-10-19', '2026-10-26T00:00:00.000Z'], // AB yaz saati bitişi (Pazar)
  ['2026-11-01T09:30:00.000Z', '2026-10-26', '2026-11-02T00:00:00.000Z'], // ABD yaz saati bitişi (Pazar)
];

async function setOrdersFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'ORDERS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'ORDERS_ENABLED', enabled, rolloutPercent: 100 },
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

async function seedWeek(weekKey: string) {
  await prisma.orderContribution.createMany({
    data: [
      { order: 'BUSHIDO', weekKey, userId: USER_A, points: 10 },
      { order: 'TEMPEST', weekKey, userId: USER_B, points: 6 },
    ],
    skipDuplicates: true,
  });
}

async function settled(weekKey: string): Promise<boolean> {
  return (await prisma.orderConvergenceResult.count({ where: { weekKey } })) === 1;
}

/** `orders.settle` cron'unun ifadesi + saat dilimi — scheduler'ın KENDİ kaynağından. */
function settleCron(): { ifade: string; tz: string } {
  const kaynak = fs.readFileSync(path.join(__dirname, '../../src/jobs/scheduler.ts'), 'utf8');
  expect(kaynak.match(/olcumlu\('orders\.settle'/g)).toHaveLength(1); // vakum: tek iş, tek kayıt
  const m = kaynak.match(/cron\.schedule\(\s*'([^']+)',\s*olcumlu\('orders\.settle',[\s\S]*?\{\s*timezone:\s*'([^']+)'\s*\}/);
  if (!m) throw new Error('ÖLÇÜLEMEDİ: scheduler.ts içinde orders.settle cron ifadesi okunamadı');
  return { ifade: m[1], tz: m[2] };
}

/** Ayrı süreç, gerçek `TZ`: jest sandbox'ının `process.env`i V8 saat dilimine ulaşmaz. */
function tzSureci(tz: string, anlar: string[]): Promise<{ tz: string; ofsetler: number[]; sonuc: Array<[string, string | null]> }> {
  const betik = `
    const s = require('./src/features/orders/orders.service');
    const anlar = ${JSON.stringify(anlar)};
    const out = {
      tz: process.env.TZ,
      ofsetler: anlar.map(a => new Date(a).getTimezoneOffset()),
      sonuc: anlar.map(a => { const k = s.utcWeekKey(new Date(a)); return [k, s.convergenceSettlementAt(k)]; }),
    };
    process.stdout.write(JSON.stringify(out) + '\\n', () => process.exit(0));
  `;
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', '-e', betik], {
      cwd: path.join(__dirname, '../..'),
      // DB/Redis'e uzanmaz: kimsenin dinlemediği port, ad `_test`.
      env: { ...process.env, TZ: tz, DATABASE_URL: 'postgresql://yok@127.0.0.1:9/yok_test', REDIS_URL: 'redis://127.0.0.1:9/0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    c.stdout.on('data', d => (out += d));
    c.stderr.on('data', d => (err += d));
    c.on('error', reject);
    c.on('close', code => {
      const satir = out.trim().split('\n').pop() ?? '';
      try {
        resolve(JSON.parse(satir));
      } catch {
        reject(new Error(`ÖLÇÜLEMEDİ: TZ=${tz} süreci çıktı vermedi (kod ${code}): ${err.slice(-400)}`));
      }
    });
  });
}

beforeAll(async () => {
  await resetDatabase();
  await createUser(USER_A);
  await createUser(USER_B);
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: { id: 'ord-settleat-gold', itemCode: 'GOLD', name: 'Gold', imageUrl: '', description: 'g', status: 'ACTIVE', consumable: true },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setOrdersFlag(true);
  __resetOrderCache();
});

describe('K1 — hafta sınırı', () => {
  it.each(SINIRLAR)('%s → weekKey %s · settlementAt %s', (an, weekKey, beklenen) => {
    expect(utcWeekKey(new Date(an))).toBe(weekKey);
    const at = convergenceSettlementAt(weekKey);
    expect(at).toBe(beklenen);
    const kesim = Date.parse(beklenen);
    // Kesim, anahtarın döndüğü an: 1 ms önce hâlâ bu hafta, tam kesimde yeni hafta.
    expect(utcWeekKey(new Date(kesim - 1))).toBe(weekKey);
    expect(utcWeekKey(new Date(kesim))).not.toBe(weekKey);
    expect(kesim - Date.parse(`${weekKey}T00:00:00.000Z`)).toBe(HAFTA_MS);
  });

  it('getOrderStandings: Pazar son an ile Pazartesi ilk an arasında alan bir hafta ileri atlar', async () => {
    const once = await getOrderStandings(USER_A, new Date('2026-07-26T23:59:59.999Z'));
    const sonra = await getOrderStandings(USER_A, new Date('2026-07-27T00:00:00.000Z'));
    expect(once).toMatchObject({ available: true, weekKey: '2026-07-20', settlementAt: '2026-07-27T00:00:00.000Z' });
    expect(sonra).toMatchObject({ available: true, weekKey: '2026-07-27', settlementAt: '2026-08-03T00:00:00.000Z' });
  });
});

describe('K2 — saat dilimi', () => {
  it('altı gerçek TZ sürecinde weekKey + settlementAt UTC ile birebir', async () => {
    const anlar = SINIRLAR.map(s => s[0]);
    const beklenen = SINIRLAR.map(([, k, at]) => [k, at]);
    const tzler = ['UTC', 'Europe/Istanbul', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kathmandu'];
    const sonuclar = await Promise.all(tzler.map(tz => tzSureci(tz, anlar)));

    // Vakum: süreçler gerçekten farklı saat diliminde koştu (yoksa "aynı" ölçüm değildir).
    const ilkOfsetler = new Set(sonuclar.map(r => r.ofsetler[0]));
    expect(ilkOfsetler.size).toBe(tzler.length);
    expect(sonuclar.map(r => r.tz)).toEqual(tzler);

    for (const r of sonuclar) {
      expect({ tz: r.tz, sonuc: r.sonuc }).toEqual({ tz: r.tz, sonuc: beklenen });
    }
  }, 60000);
});

describe('K3 — null hâli', () => {
  it.each([
    [''],
    ['garbage'],
    ['2026-7-20'], // biçim dışı
    ['2026-07-21'], // Salı — hafta anahtarı değil
    ['2026-02-30'], // takvimde yok (Date.parse 2026-03-02'ye yuvarlar)
    ['2026-13-01'], // biçim tutar, Date.parse NaN
    ['2026-07-20T00:00:00Z'],
  ])('türetilemeyen anahtar %p → null', bozuk => {
    expect(convergenceSettlementAt(bozuk)).toBeNull();
    // Vakum: aynı fonksiyon geçerli anahtarı türetiyor.
    expect(convergenceSettlementAt('2026-07-20')).toBe('2026-07-27T00:00:00.000Z');
  });

  it('ORDERS_ENABLED kapalı → { available:false }, settlementAt anahtarı yok', async () => {
    await setOrdersFlag(false);
    const st = await getOrderStandings(USER_A, new Date('2026-07-21T12:00:00.000Z'));
    expect(st).toEqual({ available: false });
    expect('settlementAt' in st).toBe(false);
  });
});

describe('K4 — kesim işiyle aynı an', () => {
  it('ödül işi haftayı settlementAt\'ten 1 ms önce ödemez, tam settlementAt\'te öder', async () => {
    const W = '2026-07-20';
    await seedWeek(W);
    const kesim = Date.parse(convergenceSettlementAt(W) as string);

    const once = await settleDueConvergences(new Date(kesim - 1));
    expect(once.attempted).toBe(0);
    expect(await settled(W)).toBe(false);

    const tam = await settleDueConvergences(new Date(kesim));
    expect(tam).toMatchObject({ attempted: 1, settled: 1, failed: 0 });
    expect(await settled(W)).toBe(true);
  });

  it('orders.settle cron tikleri: kesimden önceki tik ödemez, kesimden sonraki ilk tik (≤24 sa) öder', async () => {
    const { ifade, tz } = settleCron();
    expect(tz).toBe('UTC');
    const W = '2026-07-27';
    await seedWeek(W);
    const kesim = new Date(convergenceSettlementAt(W) as string);

    const onceki = CronExpressionParser.parse(ifade, { currentDate: kesim, tz }).prev().toDate();
    const sonraki = CronExpressionParser.parse(ifade, { currentDate: new Date(kesim.getTime() - 1), tz }).next().toDate();
    expect(onceki.getTime()).toBeLessThan(kesim.getTime());
    expect(sonraki.getTime()).toBeGreaterThanOrEqual(kesim.getTime());
    expect(sonraki.getTime() - kesim.getTime()).toBeLessThanOrEqual(24 * 60 * 60 * 1000);

    await settleDueConvergences(onceki);
    expect(await settled(W)).toBe(false);
    await settleDueConvergences(sonraki);
    expect(await settled(W)).toBe(true);
  });
});

describe('K5 — tel (GET /orders/standings)', () => {
  function app() {
    const a = express();
    a.use((req, _res, next) => {
      (req as express.Request & { user?: { uid: string } }).user = { uid: USER_A };
      next();
    });
    a.use('/orders', ordersRouter);
    return a;
  }

  it('data.settlementAt ISO 8601 UTC string, weekKey\'in kesimi, gelecekte ve ≤7 gün', async () => {
    const res = await request(app()).get('/orders/standings').expect(200);
    const d = res.body.data;
    expect(d.available).toBe(true);
    expect(typeof d.settlementAt).toBe('string');
    expect(d.settlementAt).toMatch(ISO_KESIM);
    expect(d.settlementAt).toBe(convergenceSettlementAt(d.weekKey));
    const kalan = Date.parse(d.settlementAt) - Date.now();
    expect(kalan).toBeGreaterThan(-5000);
    expect(kalan).toBeLessThanOrEqual(HAFTA_MS);
  });

  it('bayrak kapalı → data { available:false }, alan telde yok', async () => {
    await setOrdersFlag(false);
    const res = await request(app()).get('/orders/standings').expect(200);
    expect(res.body.data).toEqual({ available: false });
  });
});
