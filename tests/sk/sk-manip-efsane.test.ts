/**
 * KARAR 75 (b) · manipülasyon pozisyonu taht kaybında da terminalle AYNI kural — `legend-lost` (2026-10-08)
 *
 * Blok 73 (KARAR 75 b) manipülasyonu kuşanılmış klavyeye bağladı ve deneme
 * bitişini (`trial-ended`) terminalle eşitledi; taht kaybı açık kaldı: bekçi
 * Satoshi's Keyboard'la manip pozisyonu açabiliyor, taht el değiştirince klavye
 * LOST olur (`legend && EMBER`, DERSLER KARAR 28) ama pozisyon AÇIK kalıyordu.
 * Terminal o pozisyonu `legend-lost` ile kapatır (`terminal.efsane`, efsane #8);
 * prototip `engine.ts:188-192` klavyesi düşen her manip pozisyonunu kapatır.
 *
 * ═══ NE ÖLÇER (gerçek DB, üretim kaynaklarıyla `tahtiAl`) ════════════════
 *  ME0 — kapanış sebepleri: manual · liquidation · trial-ended · legend-lost.
 *  ME1 — devirden hemen sonra kaybedilen klavyeyle açılmış OPEN manip pozisyonu
 *        eğriye gerçek satışla `legend-lost` kapanır; ödeme = max(0, satış −
 *        (büyüklük − teminat)) (73'le aynı formül), cüzdan farkı = ödeme,
 *        gerçekleşen kaydı, saat = devir anı; DTO `closeReason: 'legend-lost'`.
 *        Aynı bekçinin BAŞKA klavyeyle açtığı manip pozisyonu AÇIK kalır.
 *  ME2 — gözcü nabzı (`manipDenemeTara`): devir sonrası adım düşse de kayıp
 *        klavyedeki pozisyon kapanır; klavye kaybedilmeden (legend ACTIVE)
 *        dokunmaz; ikinci tur hiçbir şeyi iki kez kapatmaz.
 *  ME3 — tekrar: doğrudan ikinci süpürme 0; ödeme tek.
 *  ME4 — boş tahttan ilk devir hiçbir manip pozisyonuna dokunmaz.
 *  ME5 — efsane olmayan EMBER klavye (deneme dışı yakılmış) taht kaybı sayılmaz:
 *        `legend-lost` süpürmesi ona dokunmaz (sebep yalnız efsaneye).
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { tahtiAl } from '../../src/features/sk-efsane/efsane.service';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { MANIP_KAPANIS_SEBEPLERI, positionSizeP1x } from '../../src/features/sk-piyasa/manip-market.rules';
import { efsaneKaybindaManipleriKapat } from '../../src/features/sk-piyasa/manip.deneme';
import { pozisyonAc } from '../../src/features/sk-piyasa/manip.service';
import { SK_LAUNCH_BAYRAGI, SK_MANIP_BAYRAGI } from '../../src/features/sk-piyasa/piyasa.route';
import { AKIS_ANAHTARI, lansmanYap } from '../../src/features/sk-piyasa/piyasa.service';
import { TerminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const P1X = 100;
const PRICE = 21_000_000n; // 0,21 KEYS (keyUnits)
const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const lansmanlar: string[] = [];
let anahtarNo = 0;

const KURUCU = 'sk_mefsane_kurucu_00000001';
const A = 'sk_mefsane_a_0000000000001';
const B = 'sk_mefsane_b_0000000000001';
const C = 'sk_mefsane_c_0000000000001';

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* soft */ }
}

async function hesapAc(id: string, usd = 300_000, goldN = 1_000) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(id);
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', goldN, 0, 'EARNED', 'UNKNOWN'));
  await applyMutation({ userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * P1X, idempotencyKey: `test:sk-mefsane:${process.pid}:${id}:${++anahtarNo}`, pool: 'MAIN' });
  await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date('2026-09-01T00:00:00Z'), keyUnits: PRICE } });
}

async function klavye(uid: string, tier: 'pal' | 'standard' | 'paragon', plus = 0) {
  return prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier, plus, equipped: false, trialEndsAt: null, origin: 'EARNED', acquisition: 'UNKNOWN' }),
  );
}

/** Tek kuşanılı klavye kuralı: önce öteki çıkar. */
async function kusan(uid: string, id: string) {
  await prisma.skKeyboard.updateMany({ where: { userId: uid, equipped: true }, data: { equipped: false } });
  await prisma.skKeyboard.update({ where: { id }, data: { equipped: true } });
}

async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

let tickerNo = 0;
async function lansman(): Promise<string> {
  const l = await lansmanYap(KURUCU, { name: 'Manip efsane', ticker: `MEF${++tickerNo}`, devBuy: 0, antiSniper: false, vestPct: 0 }, new Date());
  lansmanlar.push(l.id);
  return l.id;
}

/** Başka bir oyuncu eğriden alır → fiyat yükselir (gerçek işlem, uydurma fiyat yok). */
async function pompala(inst: string, usd: number) {
  const r = await request(app).post(`/sk/launch/${inst}/trade`).set('Authorization', tok(KURUCU)).send({ side: 'buy', amount: usd });
  expect(r.status).toBe(201);
}

const satir = (id: string) => prisma.skManipPosition.findUniqueOrThrow({ where: { id } });

let legendA = '';
let kendiA = '';
let posLegendA = '';
let instLegendA = '';

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({ data: { name: 'gmef', slug: 'gmef', description: 'manip efsane test', status: 'ACTIVE', icon: '', gameCode: 'GMEF' } });
  for (const [name, itemCode] of [['Gold', 'GOLD'], ['SK Keyboard', 'SK_KEYBOARD'], ['SK Master', 'SK_MASTER']]) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'manip efsane test', imageUrl: '', status: 'ACTIVE' } });
  }
  for (const u of [KURUCU, A, B, C]) await hesapAc(u);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_LAUNCH_BAYRAGI, true);
  await bayrak(SK_MANIP_BAYRAGI, true);
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    for (const id of lansmanlar) await redisClient.del(AKIS_ANAHTARI(id));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('ME0 · kapanış sebepleri', () => {
  it('manual · liquidation · trial-ended · legend-lost', () => {
    expect([...MANIP_KAPANIS_SEBEPLERI]).toEqual(['manual', 'liquidation', 'trial-ended', 'legend-lost']);
  });
});

describe('ME4 · ilk devir (boş taht) hiçbir manip pozisyonuna dokunmaz', () => {
  it("A Satoshi's Keyboard'u alır; A'nın kendi klavyesindeki manip pozisyonu açık kalır", async () => {
    kendiA = (await klavye(A, 'standard')).id;
    await kusan(A, kendiA);
    const inst = await lansman();
    const o = await pozisyonAc(A, inst, { side: 'long', margin: 100 });
    expect(o.keyboard?.id).toBe(kendiA);
    legendA = (await klavye(A, 'pal')).id;
    const r = await tahtiAl(A, legendA, new Date());
    expect([r.no, r.fromNo]).toEqual([1, null]);
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: legendA } })).toMatchObject({ legend: true, status: 'ACTIVE', equipped: true });
    expect((await satir(o.id)).status).toBe('OPEN');
    expect(await prisma.skManipPosition.count({ where: { closeReason: 'legend-lost' } })).toBe(0);
  });
});

describe("ME1 · devirde kaybedilen Satoshi's Keyboard'daki manip pozisyonu legend-lost", () => {
  it('eğriye satışla kapanır, 73 formülüyle ödenir, gerçekleşen yazılır; başka klavyedeki açık kalır', async () => {
    instLegendA = await lansman();
    const o = await pozisyonAc(A, instLegendA, { side: 'long', margin: 100 });
    posLegendA = o.id;
    expect(o.keyboard?.id).toBe(legendA);
    expect(o.keyboard?.legend).toBe(true);
    const lev = o.leverage;
    await pompala(instLegendA, 65_000); // gerçek alış: kapanış satışı kârlı olsun (ödeme > 0 yolu)

    const devir = new Date();
    const p0 = await p1x(A);
    const palB = await klavye(B, 'pal');
    const r = await tahtiAl(B, palB.id, devir);
    expect([r.no, r.fromNo]).toEqual([2, 1]);

    const s = await satir(posLegendA);
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('legend-lost');
    expect(s.openKey).toBeNull();
    expect(s.closedAt?.getTime()).toBe(devir.getTime());
    const satis = await prisma.skTokenTrade.findFirstOrThrow({ where: { launchId: instLegendA, userId: A, kind: 'position-close' } });
    expect(s.closePrice).toBe(satis.priceAfter);
    const odunc = positionSizeP1x(100 * P1X, lev) - 100 * P1X;
    const odeme = Math.max(0, satis.quoteP1x - odunc);
    expect(odeme).toBeGreaterThan(0);
    expect(s.pnlP1x).toBe(odeme - 100 * P1X);
    expect(await p1x(A)).toBe(p0 + odeme);
    expect(await prisma.skManipRealized.count({ where: { refId: posLegendA, kind: 'position' } })).toBe(1);

    // Kendi klavyesiyle (ME4) açılan pozisyon AÇIK; kaybedilen klavye LOST.
    const acik = await prisma.skManipPosition.findMany({ where: { userId: A, status: 'OPEN' } });
    expect(acik.map((p) => p.keyboardId)).toEqual([kendiA]);
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: legendA } })).toMatchObject({ legend: true, status: 'EMBER', equipped: false });

    const liste = await request(app).get('/sk/manip/positions').set('Authorization', tok(A));
    expect(liste.status).toBe(200);
    const d = liste.body.positions.find((x: { id: string }) => x.id === posLegendA);
    expect(d.closeReason).toBe('legend-lost');
    expect(d.keyboard.id).toBe(legendA);
  });
});

describe('ME3 · tekrar: ikinci süpürme hiçbir şeyi iki kez ödemez', () => {
  it('doğrudan süpürme 0; tek SK_MANIP_CLOSE', async () => {
    const p0 = await p1x(A);
    expect(await efsaneKaybindaManipleriKapat(new Date(), { uid: A })).toBe(0);
    expect(await efsaneKaybindaManipleriKapat(new Date())).toBe(0);
    expect(await p1x(A)).toBe(p0);
    expect(await prisma.skManipRealized.count({ where: { refId: posLegendA } })).toBe(1);
  });
});

describe('ME2 · gözcü nabzı: devir sonrası adım düşse de kapanır', () => {
  it('legend ACTIVE iken dokunmaz; EMBER olunca legend-lost kapatır; ikinci tur 0', async () => {
    // C'nin efsanesi — devir yolu atlanır (adım düşmüş gibi): yalnız klavye LOST yazılır.
    const kb = await klavye(C, 'paragon', 30);
    await prisma.skKeyboard.update({ where: { id: kb.id }, data: { legend: true } });
    await kusan(C, kb.id);
    const inst = await lansman();
    const o = await pozisyonAc(C, inst, { side: 'long', margin: 100 });
    expect(o.keyboard?.id).toBe(kb.id);
    const g = new TerminalGozcusu();
    expect(await g.manipDenemeTara(Date.now())).toBe(0);
    expect((await satir(o.id)).status).toBe('OPEN');

    await prisma.skKeyboard.update({ where: { id: kb.id }, data: { status: 'EMBER', equipped: false } });
    const p0 = await p1x(C);
    const an = Date.now();
    expect(await g.manipDenemeTara(an)).toBe(1);
    const s = await satir(o.id);
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('legend-lost');
    expect(s.closedAt?.getTime()).toBe(an);
    const satis = await prisma.skTokenTrade.findFirstOrThrow({ where: { launchId: inst, userId: C, kind: 'position-close' } });
    const odeme = Math.max(0, satis.quoteP1x - (positionSizeP1x(100 * P1X, o.leverage) - 100 * P1X));
    expect(await p1x(C)).toBe(p0 + odeme);
    expect(await g.manipDenemeTara(Date.now())).toBe(0);
  });
});

describe('ME5 · efsane olmayan EMBER klavye taht kaybı sayılmaz', () => {
  it('legend-lost süpürmesi yalnız legend && EMBER klavyeye dokunur', async () => {
    const kb = await klavye(C, 'paragon', 10);
    await kusan(C, kb.id);
    const inst = await lansman();
    const o = await pozisyonAc(C, inst, { side: 'long', margin: 100 });
    expect(o.keyboard?.id).toBe(kb.id);
    await prisma.skKeyboard.update({ where: { id: kb.id }, data: { status: 'EMBER', equipped: false } });
    expect(await efsaneKaybindaManipleriKapat(new Date(), { uid: C })).toBe(0);
    const s = await satir(o.id);
    expect(s.closeReason).not.toBe('legend-lost');
  });
});
