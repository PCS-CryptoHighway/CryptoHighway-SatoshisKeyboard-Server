/**
 * `/sk/events/*` — parimutuel `crypto-line` olay piyasaları (M3-S4-B, 2026-09-28)
 *
 * Karar: `M3-MIMARI-NOTU.md` §5.3 · §9 D3 (+ D1 iade). Sözleşme: `DURUM.md`
 * › "M3-S4-B" tablosu — uç çıktılarının anahtar kümesi BİREBİR ölçülür.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  E1 — KAPALI DOĞAR: `SK_EVENTS_ENABLED` kapalıyken beş uç 404; cron'un
 *       global kapısı (`etkinlikCanliMi`) kapalı → satır yazılmaz; testçi
 *       listesi (`allowUserIds`) dolu olunca açık.
 *  E2 — KURULUM: yalnız `crypto-line`, canlı tiki olan sembol; çizgi
 *       prototip kuralı (bir adım üstü); UTC 00:00 → 12:00 kilit → 24:00
 *       çözüm; ikinci koşu satır doğurmaz; tiksiz sembol ve kilidi geçmiş
 *       gün kurulmaz; kaynak izi (`createdBy: system`, kodlar).
 *  E3 — GET /sk/events: sözleşme anahtarları; piyasa yoksa dürüst boş
 *       liste; havuz 0/0, oran null; `live`/`price` canlı tikten.
 *  E4 — ALIM: 201 gövdesi · $ −stake (100 P1X = 1 $) · havuz YALNIZ gerçek
 *       stake · aynı tarafa ikinci alım tek satırda toplanır · 400'ler ·
 *       NO_FUNDS (para ve havuz oynamaz) · PRICE_OFFLINE · MARKET_NOT_FOUND.
 *  E5 — KİLİT: `lockAt`tan sonra giriş 409 ROUND_LOCKED; havuz donar,
 *       `multiple` yazılır.
 *  E6 — ÇÖZÜM: `resolvesAt` ANININ fiyatı (geç işlense bile); kazanan
 *       taraf havuzu arcade `settle()` ile bölüşür, Σ ödeme = havuz (tam
 *       P1X); ödeme BİR KEZ (tekrar işleme ödemez); bakiyeler kuruşu kuruşuna.
 *  E7 — D1 + TAM ÇİZGİ + YUVARLAMA: kazanan tarafta stake yoksa herkes
 *       iade; fiyat tam çizgide herkes iade; kalan P1X en büyük kesire.
 *  E8 — VOID + DÜRÜSTLÜK: çözüm anında fiyat yoksa VOID + iade (bir kez);
 *       results/positions uçları; spor/ekonomi yok; prototipin fiyatlama ve
 *       tohum üreticileri servise GİRMEZ (kaynak metin).
 *  E9 — ⓘ: `events.page` (EN+TR) sayıları ve pencereyi KODDAN söyler;
 *       `events.contract` ($1'lık hisse) tasarım olarak işaretli kalır.
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: `etkinlik.fiyat` `jest.mock` ile süreç başına
 *   test anahtarlarına yönlendirilir; servis testleri fiyatı enjekte eder.
 */
import request from 'supertest';
import { readFileSync } from 'fs';
import { join } from 'path';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { settle } from '../../src/features/sk-arena/arcade.rules';
import { TAZE_MS, type StrikeFiyatKaynagi } from '../../src/features/sk-onboarding/strike.fiyat';
import { bolustur, cizgi, ETKINLIK_MIKTARLARI, ETKINLIK_PENCERE_MS, ETKINLIK_SEMBOLLERI, gununPiyasasi } from '../../src/features/sk-etkinlik/etkinlik.rules';
import {
  etkinlikCanliMi,
  piyasalariIsle,
  piyasalariKur,
  pozisyonAl,
  SK_EVENTS_BAYRAGI,
} from '../../src/features/sk-etkinlik/etkinlik.service';
import type { EtkinlikFiyatSecici } from '../../src/features/sk-etkinlik/etkinlik.fiyat';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-etkinlik/etkinlik.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-etkinlik/etkinlik.fiyat');
  const strike = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return {
    ...gercek,
    etkinlikFiyatKaynagi: () => (symbol: string) => strike.redisFiyatKaynagi(undefined, `test:sk-events:${process.pid}:${symbol}`),
  };
});
const TIK = (symbol: string) => `test:sk-events:${process.pid}:${symbol}`;

const SOZLESME = {
  liste: ['markets', 'stakes', 'defaultStake'],
  piyasa: ['id', 'kind', 'symbol', 'pair', 'line', 'listPrice', 'listPriceAt', 'openAt', 'lockAt', 'resolvesAt', 'status', 'pools', 'entries', 'odds', 'live', 'price', 'resolvePrice', 'outcome', 'createdBy', 'sourceCodes'],
  pozisyon: ['id', 'marketId', 'side', 'stake', 'buys', 'multiple', 'outcome', 'payout', 'profit', 'settledAt'],
  alim201: ['added', 'lockAt', 'resolvesAt', 'pools', 'odds'],
  sonuc: ['id', 'symbol', 'pair', 'line', 'resolvesAt', 'status', 'resolvePrice', 'resolvePriceAt', 'outcome', 'pools', 'sourceCodes'],
} as const;

const P1X_PER_DOLAR = 100; // h.34
const A = 'sk_events_player_a_000000001';
const B = 'sk_events_player_b_000000001';
const C = 'sk_events_player_c_000000001';
const Z = 'sk_events_player_z_000000001'; // parasız

const HOUR = 3_600_000;
/** Servis testlerinin günü (duvar saatinden bağımsız). */
const GUN = Date.UTC(2031, 0, 15);
const BTC = ETKINLIK_SEMBOLLERI.find((s) => s.symbol === 'BTC')!;
const ETH = ETKINLIK_SEMBOLLERI.find((s) => s.symbol === 'ETH')!;

async function bayrak(key: string, enabled: boolean, payload?: object) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: payload ?? undefined },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: payload ?? undefined },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: null,
      isGuest: true,
      identities: { anonymous: [id] },
      provider: 'anonymous',
      platform: 'IOS',
      isVerified: false,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id); // MAIN 3.000 P1X = 30 $
}

async function dolarVer(uid: string, usd: number, anahtar: string) {
  await applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * P1X_PER_DOLAR, idempotencyKey: `test:sk-events:${process.pid}:${anahtar}`, pool: 'MAIN' });
}

async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

async function tikYaz(symbol: string, price: number, at = Date.now()) {
  await redisClient.zAdd(TIK(symbol), { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK(symbol), 120_000);
}

const anahtarlar = (o: object) => Object.keys(o).sort();

/** Enjekte fiyat: sembol → (an → fiyat | null). */
function kaynak(fiyat: (symbol: string, t: number) => number | null): EtkinlikFiyatSecici & { sorulan: { symbol: string; t: number }[] } {
  const sorulan: { symbol: string; t: number }[] = [];
  const f = ((symbol: string): StrikeFiyatKaynagi => ({
    olc: async (t) => {
      sorulan.push({ symbol, t });
      const p = fiyat(symbol, t);
      return p == null ? null : { price: p, at: t };
    },
  })) as EtkinlikFiyatSecici & { sorulan: typeof sorulan };
  f.sorulan = sorulan;
  return f;
}

async function sayim(tablo: 'SkEventMarket' | 'SkEventPosition', kosul = ''): Promise<number> {
  const r = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*)::bigint AS n FROM "${tablo}" ${kosul}`);
  return Number(r[0].n);
}

async function temizle() {
  await prisma.skEventPosition.deleteMany({});
  await prisma.skEventMarket.deleteMany({});
}

/** HTTP testleri için duvar saatine göre açık bir piyasa satırı. */
async function acikPiyasa(symbol = 'BTC', line = 100_000, lockInMs = HOUR) {
  const now = Date.now();
  const s = ETKINLIK_SEMBOLLERI.find((x) => x.symbol === symbol)!;
  const resolvesAt = now + lockInMs + 12 * HOUR;
  return prisma.skEventMarket.create({
    data: {
      id: `crypto-line-${symbol}-${resolvesAt}`,
      kind: 'crypto-line',
      symbol,
      pair: s.pair,
      line,
      listPrice: line - 1,
      listPriceAt: new Date(now - 60_000),
      openAt: new Date(now - HOUR),
      lockAt: new Date(now + lockInMs),
      resolvesAt: new Date(resolvesAt),
      createdBy: 'system',
      sourceCodes: ['FKWJ4FXX', 'EK4RZ0KA'],
    },
  });
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  for (const s of ETKINLIK_SEMBOLLERI) await redisClient.del(TIK(s.symbol));
  await resetDatabase();
  for (const id of [A, B, C, Z]) await hesapAc(id);
  await dolarVer(A, 1_000, 'a'); // 30 + 1.000 $
  await dolarVer(B, 1_000, 'b');
  await dolarVer(C, 1_000, 'c');
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    for (const s of ETKINLIK_SEMBOLLERI) await redisClient.del(TIK(s.symbol));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('E1 · kapalı doğar', () => {
  it('E1 · bayrak kapalı → beş uç 404, cron kapısı kapalı, satır yok; testçi listesi açar', async () => {
    await temizle();
    await bayrak(SK_EVENTS_BAYRAGI, false);
    for (const [yontem, yol] of [['get', '/sk/events'], ['get', '/sk/events/positions'], ['get', '/sk/events/results'], ['get', '/sk/events/x'], ['post', '/sk/events/x/position']] as const) {
      const r = yontem === 'get' ? await request(app).get(yol).set('Authorization', tok(A)) : await request(app).post(yol).set('Authorization', tok(A)).send({ side: 'yes', stake: 10 });
      expect([yol, r.status]).toEqual([yol, 404]);
    }
    expect(await etkinlikCanliMi()).toBe(false);

    // Şemsiye kapalıyken modül açık olsa da kapalı.
    await bayrak(SK_EVENTS_BAYRAGI, true);
    await bayrak(SK_KAPI_BAYRAGI, false);
    expect(await etkinlikCanliMi()).toBe(false);
    expect((await request(app).get('/sk/events').set('Authorization', tok(A))).status).toBe(404);
    await bayrak(SK_KAPI_BAYRAGI, true);

    // Dünyaya kapalı ama bir testçiye açık → cron kurar; testçi olmayan 404.
    await bayrak(SK_EVENTS_BAYRAGI, false, { allowUserIds: [A] });
    expect(await etkinlikCanliMi()).toBe(true);
    expect((await request(app).get('/sk/events').set('Authorization', tok(A))).status).toBe(200);
    expect((await request(app).get('/sk/events').set('Authorization', tok(B))).status).toBe(404);

    expect(await sayim('SkEventMarket')).toBe(0);
    expect(await sayim('SkEventPosition')).toBe(0);
    await bayrak(SK_EVENTS_BAYRAGI, true);
  });
});

describe('E2 · günlük crypto-line kurulumu (saat enjekte)', () => {
  beforeAll(temizle);

  it('E2 · yalnız canlı tiki olan sembol, çizgi bir adım üstü, 00:00 → 12:00 → 24:00, idempotent, kaynak izli', async () => {
    const t = GUN + 60_000; // 00:01 UTC
    const k = kaynak((s) => (s === 'BTC' ? 76_123 : s === 'ETH' ? 3_001.5 : null)); // SOL akışı yok
    const r = await piyasalariKur(k, new Date(t));
    expect(r.kurulan.sort()).toEqual([`crypto-line-BTC-${GUN + 24 * HOUR}`, `crypto-line-ETH-${GUN + 24 * HOUR}`]);
    expect(r.atlanan).toEqual([{ symbol: 'SOL', sebep: 'price-offline' }]);

    const btc = await prisma.skEventMarket.findUniqueOrThrow({ where: { id: `crypto-line-BTC-${GUN + 24 * HOUR}` } });
    expect(btc).toMatchObject({ kind: 'crypto-line', symbol: 'BTC', pair: 'BTCUSDT', line: 76_250, listPrice: 76_123, status: 'OPEN', poolYes: 0, poolNo: 0, createdBy: 'system' });
    expect(btc.line).toBe(cizgi(BTC, 76_123, t));
    expect(btc.sourceCodes).toEqual(['FKWJ4FXX', 'EK4RZ0KA']);
    expect(btc.openAt.getTime()).toBe(GUN);
    expect(btc.lockAt.getTime()).toBe(GUN + 12 * HOUR);
    expect(btc.resolvesAt.getTime()).toBe(GUN + 24 * HOUR);
    expect(btc.listPriceAt.getTime()).toBe(t);
    const eth = await prisma.skEventMarket.findUniqueOrThrow({ where: { id: `crypto-line-ETH-${GUN + 24 * HOUR}` } });
    expect(eth.line).toBe(3_010);

    // İkinci koşu (akış SOL'a da gelmiş) — var olanı yazmaz, eksik SOL'u kurar.
    const k2 = kaynak((s) => (s === 'SOL' ? 180.2 : 99_999));
    const r2 = await piyasalariKur(k2, new Date(t + 3 * HOUR));
    expect(r2.kurulan).toEqual([`crypto-line-SOL-${GUN + 24 * HOUR}`]);
    expect((await prisma.skEventMarket.findUniqueOrThrow({ where: { id: btc.id } })).line).toBe(76_250);
    expect(await sayim('SkEventMarket')).toBe(3);

    // Kilidi geçmiş gün kurulmaz (ertesi gün 13:00 → o günün kilidi 12:00'de geçti).
    await prisma.skEventMarket.deleteMany({});
    const r3 = await piyasalariKur(k2, new Date(GUN + 13 * HOUR));
    expect(r3.kurulan).toEqual([]);
    expect(r3.atlanan.every((a) => a.sebep === 'locked')).toBe(true);

    // Yalnız crypto-line; spor/ekonomi hiç yok.
    await piyasalariKur(k2, new Date(t));
    const turler = await prisma.skEventMarket.findMany({ select: { kind: true } });
    expect(new Set(turler.map((x) => x.kind))).toEqual(new Set(['crypto-line']));
    expect(gununPiyasasi(BTC, t).id).toBe(`crypto-line-BTC-${GUN + 24 * HOUR}`);
  });
});

describe('E3–E5 · HTTP (duvar saati)', () => {
  beforeAll(temizle);

  it('E3 · GET /sk/events: piyasa yoksa dürüst boş liste; sonra sözleşme anahtarları, havuz 0/0, oran null, canlı fiyat', async () => {
    await tikYaz('BTC', 99_500);
    const bos = await request(app).get('/sk/events').set('Authorization', tok(A));
    expect(bos.status).toBe(200);
    expect(anahtarlar(bos.body)).toEqual([...SOZLESME.liste].sort());
    expect(bos.body).toEqual({ markets: [], stakes: [10, 50, 100, 250], defaultStake: 50 });

    const m = await acikPiyasa('BTC', 100_000);
    const r = await request(app).get('/sk/events').set('Authorization', tok(A));
    expect(r.body.markets).toHaveLength(1);
    expect(anahtarlar(r.body.markets[0])).toEqual([...SOZLESME.piyasa].sort());
    expect(r.body.markets[0]).toMatchObject({ id: m.id, kind: 'crypto-line', status: 'OPEN', pools: { yes: 0, no: 0 }, entries: 0, odds: { yes: null, no: null }, live: true, price: 99_500, outcome: null, resolvePrice: null });

    await redisClient.del(TIK('BTC'));
    const off = await request(app).get('/sk/events').set('Authorization', tok(A));
    expect(off.body.markets[0]).toMatchObject({ live: false, price: null });

    const tek = await request(app).get(`/sk/events/${m.id}`).set('Authorization', tok(A));
    expect(tek.status).toBe(200);
    expect(anahtarlar(tek.body)).toEqual([...SOZLESME.piyasa, 'myPositions'].sort());
    expect(tek.body.myPositions).toEqual([]);
    expect((await request(app).get('/sk/events/yok-boyle').set('Authorization', tok(A))).status).toBe(404);
  });

  it('E4 · alım: 201, $ −stake, havuz gerçek, aynı taraf tek satır, 400/409/404', async () => {
    await tikYaz('BTC', 99_500);
    const m = (await prisma.skEventMarket.findFirstOrThrow({ where: { symbol: 'BTC', status: 'OPEN' } }));
    const once = await p1x(A);

    expect((await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(A)).send({ side: 'up', stake: 10 })).status).toBe(400);
    expect((await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(A)).send({ side: 'yes', stake: 33 })).status).toBe(400);
    expect((await request(app).post('/sk/events/yok-boyle/position').set('Authorization', tok(A)).send({ side: 'yes', stake: 10 })).status).toBe(404);

    const g = await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(A)).send({ side: 'yes', stake: 100 });
    expect(g.status).toBe(201);
    expect(anahtarlar(g.body)).toEqual([...SOZLESME.pozisyon, ...SOZLESME.alim201].sort());
    expect(g.body).toMatchObject({ marketId: m.id, side: 'yes', stake: 100, buys: 1, added: 100, pools: { yes: 100, no: 0 }, odds: { yes: 1, no: null }, outcome: null });
    expect(await p1x(A)).toBe(once - 100 * P1X_PER_DOLAR);

    // Aynı tarafa ek alım: tek satır, stake toplanır.
    const g2 = await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(A)).send({ side: 'yes', stake: 50 });
    expect(g2.status).toBe(201);
    expect(g2.body).toMatchObject({ id: g.body.id, stake: 150, buys: 2, added: 50 });
    expect(await sayim('SkEventPosition', `WHERE "userId" = '${A}'`)).toBe(1);
    expect(await p1x(A)).toBe(once - 150 * P1X_PER_DOLAR);

    const b = await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(B)).send({ side: 'no', stake: 50 });
    expect(b.status).toBe(201);
    expect(b.body.odds).toEqual({ yes: 200 / 150, no: 4 });

    // NO_FUNDS — Z'nin 30 $'ı var, 50 $ yetmez: para, satır, havuz oynamaz.
    const zOnce = await p1x(Z);
    const z = await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(Z)).send({ side: 'no', stake: 50 });
    expect(z.status).toBe(409);
    expect(JSON.stringify(z.body)).toContain('NO_FUNDS');
    expect(await p1x(Z)).toBe(zOnce);
    expect(await sayim('SkEventPosition', `WHERE "userId" = '${Z}'`)).toBe(0);
    const satir = await prisma.skEventMarket.findUniqueOrThrow({ where: { id: m.id } });
    expect([satir.poolYes, satir.poolNo]).toEqual([15_000, 5_000]);

    // PRICE_OFFLINE — taze tik yok ya da bayat.
    await redisClient.del(TIK('BTC'));
    const off = await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(C)).send({ side: 'yes', stake: 10 });
    expect(off.status).toBe(409);
    expect(JSON.stringify(off.body)).toContain('PRICE_OFFLINE');
    await tikYaz('BTC', 99_500, Date.now() - TAZE_MS - 1_000);
    expect((await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(C)).send({ side: 'yes', stake: 10 })).status).toBe(409);
    expect(await sayim('SkEventPosition', `WHERE "userId" = '${C}'`)).toBe(0);

    // GET :id oyuncunun pozisyonunu taşır.
    const tek = await request(app).get(`/sk/events/${m.id}`).set('Authorization', tok(A));
    expect(tek.body.myPositions).toHaveLength(1);
    expect(anahtarlar(tek.body.myPositions[0])).toEqual([...SOZLESME.pozisyon].sort());
    expect(tek.body).toMatchObject({ pools: { yes: 150, no: 50 }, entries: 2 });
  });

  it('E5 · kilit: lockAt sonrası giriş 409 ROUND_LOCKED, havuz donar, multiple yazılır', async () => {
    await tikYaz('BTC', 99_500);
    const m = await prisma.skEventMarket.findFirstOrThrow({ where: { symbol: 'BTC', status: 'OPEN' } });
    const k = kaynak(() => 99_500);
    const r = await piyasalariIsle(k, new Date(m.lockAt.getTime() + 1_000));
    expect(r.kilitlenen).toBe(1);
    const kilitli = await prisma.skEventMarket.findUniqueOrThrow({ where: { id: m.id } });
    expect(kilitli).toMatchObject({ status: 'LOCKED', poolYes: 15_000, poolNo: 5_000 });
    const ps = await prisma.skEventPosition.findMany({ where: { marketId: m.id } });
    const kat = Object.fromEntries(ps.map((p) => [p.side, p.multiple!]));
    expect(kat.yes).toBeCloseTo(20_000 / 15_000, 9);
    expect(kat.no).toBeCloseTo(4, 9);

    const cOnce = await p1x(C);
    const g = await request(app).post(`/sk/events/${m.id}/position`).set('Authorization', tok(C)).send({ side: 'no', stake: 10 });
    expect(g.status).toBe(409);
    expect(JSON.stringify(g.body)).toContain('ROUND_LOCKED');
    expect(await p1x(C)).toBe(cOnce);
    const liste = await request(app).get('/sk/events').set('Authorization', tok(C));
    expect(liste.body.markets[0]).toMatchObject({ status: 'LOCKED', pools: { yes: 150, no: 50 } });
  });
});

describe('E6–E8 · çözüm (saat enjekte)', () => {
  const T = GUN + 60_000;
  const lockAt = GUN + 12 * HOUR;
  const resolvesAt = GUN + 24 * HOUR;
  const id = `crypto-line-BTC-${resolvesAt}`;

  async function kurVeAl(alimlar: [string, 'yes' | 'no', number][], k: EtkinlikFiyatSecici) {
    await temizle();
    await piyasalariKur(k, new Date(T));
    for (const [uid, side, usd] of alimlar) await pozisyonAl(uid, id, side, usd, k, new Date(T + 60_000));
  }

  it('E6 · resolvesAt ANININ fiyatı, settle() bölüşümü, Σ ödeme = havuz, bir kez ödenir', async () => {
    const k = kaynak((s, t) => (s !== 'BTC' ? null : t === resolvesAt ? 76_300 : 76_123)); // çizgi 76.250 → YES
    await kurVeAl([[A, 'yes', 100], [C, 'yes', 50], [B, 'no', 50]], k);
    const once = { A: await p1x(A), B: await p1x(B), C: await p1x(C) };

    // Geç işlenir (kilit ve çözüm aynı çağrıda, 3 dk gecikmeyle).
    const r = await piyasalariIsle(k, new Date(resolvesAt + 3 * 60_000));
    expect(r).toEqual({ kilitlenen: 1, cozulen: 1, iptal: 0 });
    expect(k.sorulan.filter((x) => x.symbol === 'BTC' && x.t >= lockAt).map((x) => x.t)).toEqual([resolvesAt]);

    const m = await prisma.skEventMarket.findUniqueOrThrow({ where: { id } });
    expect(m).toMatchObject({ status: 'RESOLVED', resolvePrice: 76_300, outcome: 'yes', poolYes: 15_000, poolNo: 5_000 });
    expect(m.resolvePriceAt?.getTime()).toBe(resolvesAt);

    const ps = await prisma.skEventPosition.findMany({ where: { marketId: id } });
    const by = (u: string) => ps.find((p) => p.userId === u)!;
    // settle() birebir: 10.000 × 20.000 / 15.000 = 13.333,33 → taban 13.333; C 6.666,67 → 6.666 + kalan 1 = 6.667.
    expect(settle({ up: 15_000, down: 5_000 }, 'up', 10_000, 76_250, 76_300).payout).toBeCloseTo(13_333.33, 1);
    expect([by(A).outcome, by(A).payout, by(A).profit]).toEqual(['win', 13_333, 3_333]);
    expect([by(C).outcome, by(C).payout, by(C).profit]).toEqual(['win', 6_667, 1_667]);
    expect([by(B).outcome, by(B).payout, by(B).profit]).toEqual(['loss', 0, -5_000]);
    expect(ps.reduce((n, p) => n + (p.payout ?? 0), 0)).toBe(20_000);
    expect(await p1x(A)).toBe(once.A + 13_333);
    expect(await p1x(C)).toBe(once.C + 6_667);
    expect(await p1x(B)).toBe(once.B);

    // Tekrar işleme ödemez.
    await piyasalariIsle(k, new Date(resolvesAt + 10 * 60_000));
    expect(await p1x(A)).toBe(once.A + 13_333);
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: { startsWith: 'sk-event-payout:' } } })).toBe(2);
  });

  it('E7 · D1: kazanan tarafta stake yoksa herkes iade; tam çizgide herkes iade; kalan P1X en büyük kesire', async () => {
    // Herkes YES, sonuç NO → kazanan taraf boş → iade (para yanmaz).
    let k = kaynak((s, t) => (s !== 'BTC' ? null : t === resolvesAt ? 70_000 : 76_123));
    await kurVeAl([[A, 'yes', 100], [B, 'yes', 10]], k);
    let once = { A: await p1x(A), B: await p1x(B) };
    await piyasalariIsle(k, new Date(resolvesAt + 1_000));
    let ps = await prisma.skEventPosition.findMany({ where: { marketId: id } });
    expect(ps).toHaveLength(2);
    expect(ps.every((p) => p.outcome === 'refund' && p.payout === p.stake && p.profit === 0)).toBe(true);
    expect(await p1x(A)).toBe(once.A + 10_000);
    expect(await p1x(B)).toBe(once.B + 1_000);
    expect((await prisma.skEventMarket.findUniqueOrThrow({ where: { id } })).outcome).toBe('no');

    // Fiyat TAM çizgide → herkes iade (arcade beraberlik kuralı).
    k = kaynak((s, t) => (s !== 'BTC' ? null : t === resolvesAt ? 76_250 : 76_123));
    await kurVeAl([[A, 'yes', 50], [B, 'no', 100]], k);
    once = { A: await p1x(A), B: await p1x(B) };
    await piyasalariIsle(k, new Date(resolvesAt + 1_000));
    ps = await prisma.skEventPosition.findMany({ where: { marketId: id } });
    expect(ps.every((p) => p.outcome === 'refund' && p.payout === p.stake && p.profit === 0)).toBe(true);
    expect(await p1x(A)).toBe(once.A + 5_000);
    expect(await p1x(B)).toBe(once.B + 10_000);
    expect((await prisma.skEventMarket.findUniqueOrThrow({ where: { id } })).outcome).toBe('flat');

    // Yuvarlama: üç eşit kazanan, 4 P1X havuz → 1,33'er; kalan 1 kimlik sırasıyla.
    const b = bolustur([{ id: 'c', side: 'yes', stake: 1 }, { id: 'a', side: 'yes', stake: 1 }, { id: 'b', side: 'yes', stake: 1 }, { id: 'd', side: 'no', stake: 1 }], 10, 11);
    expect(Object.fromEntries(b.map((x) => [x.id, x.payout]))).toEqual({ a: 2, b: 1, c: 1, d: 0 });
    expect(b.reduce((n, x) => n + x.payout, 0)).toBe(4);
    // Rastgele havuzlarda Σ ödeme = havuz (tek P1X yanmaz).
    for (let i = 1; i <= 50; i++) {
      const pos = Array.from({ length: 2 + (i % 7) }, (_, j) => ({ id: `p${j}`, side: (j % 3 === 0 ? 'no' : 'yes') as 'yes' | 'no', stake: 1_000 + ((i * 7_919 + j * 104_729) % 25_000) }));
      const out = bolustur(pos, 100, 101);
      expect(out.reduce((n, x) => n + x.payout, 0)).toBe(pos.reduce((n, p) => n + p.stake, 0));
    }
  });

  it('E8 · VOID: çözüm anında fiyat yok → VOID + iade bir kez; results/positions uçları; demo üreticiler servise girmez', async () => {
    const k = kaynak((s, t) => (s !== 'BTC' ? null : t === resolvesAt ? null : 76_123));
    await kurVeAl([[A, 'yes', 10], [B, 'no', 250]], k);
    const once = { A: await p1x(A), B: await p1x(B) };
    const r = await piyasalariIsle(k, new Date(resolvesAt + 1_000));
    expect(r).toEqual({ kilitlenen: 1, cozulen: 0, iptal: 1 });
    const m = await prisma.skEventMarket.findUniqueOrThrow({ where: { id } });
    expect(m).toMatchObject({ status: 'VOID', resolvePrice: null, outcome: null });
    expect(await p1x(A)).toBe(once.A + 1_000);
    expect(await p1x(B)).toBe(once.B + 25_000);
    await piyasalariIsle(k, new Date(resolvesAt + 60_000));
    expect(await p1x(B)).toBe(once.B + 25_000);

    // results: yalnız çözülmüş/VOID; positions: oyuncunun kendi satırları.
    const res = await request(app).get('/sk/events/results').set('Authorization', tok(A));
    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(1);
    expect(anahtarlar(res.body.results[0])).toEqual([...SOZLESME.sonuc].sort());
    expect(res.body.results[0]).toMatchObject({ id, status: 'VOID', resolvePrice: null, pools: { yes: 10, no: 250 } });
    const pos = await request(app).get('/sk/events/positions?limit=1').set('Authorization', tok(B));
    expect(pos.status).toBe(200);
    expect(pos.body.positions).toHaveLength(1);
    expect(pos.body.positions[0]).toMatchObject({ marketId: id, side: 'no', stake: 250, outcome: 'refund', payout: 250, profit: 0, market: { status: 'VOID', symbol: 'BTC' } });
    expect((await request(app).get('/sk/events/positions?before=dun').set('Authorization', tok(B))).status).toBe(400);

    // Kurgusal piyasa yapıcı servise girmez (yorumlar ayıklanır).
    const kok = join(__dirname, '../../src');
    for (const dosya of ['features/sk-etkinlik/etkinlik.service.ts', 'features/sk-etkinlik/etkinlik.route.ts', 'features/sk-etkinlik/etkinlik.fiyat.ts', 'workers/sk-etkinlik.worker.ts', 'features/sk-etkinlik/etkinlik.rules.ts']) {
      const metin = readFileSync(join(kok, dosya), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect([dosya, metin.match(/\b(demoMarkets|demoYesCents|lineYesCents|normCdf|simulatedYes|createRng|sports|economics)\b/g)]).toEqual([dosya, null]);
    }
  });
});

describe('E9 · ⓘ events bugünün koduna uyar', () => {
  const oku = (yol: string) => JSON.parse(readFileSync(join(__dirname, '../../src/content/sk', yol), 'utf8')).sayfalar;
  const EN = oku('info/events.icerik.json');
  const TR = oku('info-tr/events.icerik.tr.json');
  const metin = (p: { nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] }) => [p.nedir, ...(p.nasil ?? []), p.prototip ?? '', ...(p.dengeler ?? [])].join(' ');

  it('E9 · events.page stake/pencere/semboller koddan; fiyatlı hisse iddiası yok; contract tasarım kalır', () => {
    const tutarlar = ETKINLIK_MIKTARLARI.map((m) => `$${m}`);
    for (const t of tutarlar) {
      expect(EN['events.page'].nasil[0]).toContain(t);
      expect(TR['events.page'].nasil[0]).toContain(t);
    }
    expect(ETKINLIK_PENCERE_MS).toBe(12 * HOUR);
    for (const saat of ['00:00 UTC', '12:00 UTC']) {
      expect(EN['events.page'].prototip).toContain(saat);
      expect(TR['events.page'].prototip).toContain(saat);
    }
    const semboller = ETKINLIK_SEMBOLLERI.map((x) => x.symbol).join(', ').replace(/, (\w+)$/, ' and $1');
    expect(EN['events.page'].prototip).toContain(semboller);
    // Kurulmayan şey kurulmuş gibi anlatılmaz: fiyat = ihtimal iddiası ve oyun içi spor sonucu yok.
    expect(metin(EN['events.page'])).not.toMatch(/price is the chance|in-game results|40¢/);
    expect(metin(TR['events.page'])).not.toMatch(/ihtimalin kendisi|oyun içi sonuç|40¢/);
    expect(EN['events.page'].nedir).toMatch(/not in the game yet/);
    expect(TR['events.page'].nedir).toMatch(/henüz oyunda değil/);
    expect(EN['events.contract'].nedir.startsWith('Design, not in the game yet:')).toBe(true);
    expect(TR['events.contract'].nedir.startsWith('Tasarım, henüz oyunda değil:')).toBe(true);
    // Denge örneği arcade kuralıyla hesaplanır: $190'a karşı tek başına $10 → $200.
    expect(settle({ up: 1_000, down: 19_000 }, 'up', 1_000, 1, 2).payout).toBe(20_000);
    expect(EN['events.page'].dengeler[0]).toContain('$10 alone against $190 returns $200');
  });
});
