/**
 * KARAR 75 (b) · manipülasyon pozisyonu terminalle AYNI klavye kuralı (2026-10-08)
 *
 * Kaynak: `KARAR-NOTU-MINT-2026-10-08.md` › "Uygulanacak dilimler › Server";
 * prototip `store.ts:1400-1427` (openManip kuşanılmış klavyeyle, payout =
 * teminat + PnL) · `engine.ts:188-192` (klavye düşünce `trial-ended`).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  MK1 — kaldıraç = kuşanılmış klavye (`klavyeKaldiraci`): Paragon +30 → 5,0×,
 *        gold `positionGold(5)` = 5, size = teminat × 5 (eğriden alınan),
 *        cüzdandan yalnız teminat düşer; satır `keyboardId` = klavye; DTO
 *        `keyboard` terminalin `klavyeOzeti`yle aynı.
 *  MK2 — klavye yok → K3 1,0× · gold 1 · `keyboard` = varsayılan yuva özeti
 *        (id null, Standard +0); bayrak kapalıyken kuşanılı Paragon da 1,0×.
 *  MK3 — süresi geçmiş deneme klavyesi kuşanılı sayılmaz (önce `trialIsle`).
 *  MK4 — kaldıraçlı kapanış para basmaz: ödeme = satış − (size − teminat),
 *        en az 0 (prototip `teminat + PnL`); 1× davranışı aynen.
 *  MK5 — deneme bitince (`trialIsle` EMBER) deneme klavyesindeki OPEN manip
 *        pozisyonu eğriye gerçek satışla `trial-ended` kapanır; ödeme, kayıt.
 *  MK6 — gözcü nabzı (`manipDenemeTara`): oyuncu dönmese de aynı kapanış.
 *  MK7 — `closeReason`: manuel → `manual`, likidasyon → `liquidation`.
 *  MK8 — eski satır (klavye/sebep sütunu boş) → DTO `keyboard: null`,
 *        `closeReason: null`; uydurulmaz.
 *  MK9 — kilit altında klavye değiştiyse 409 KEYBOARD_CHANGED; para/gold aynı.
 *  MK0 — saf sınırlar: büyüklük = teminat × kaldıraç (kesirli dahil), ödeme
 *        1×'te satışın tamamı, ödünç = satış → 0, altı → 0 (eksi ödeme yok).
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { trialIsle } from '../../src/features/sk-ilerleme/deneme.service';
import { leverageOf } from '../../src/features/sk-klavye/keyboard.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import * as kusanma from '../../src/features/sk-klavye/kusanma.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { MANIP_KAPANIS_SEBEPLERI, closePayoutP1x, positionGold, positionSizeP1x } from '../../src/features/sk-piyasa/manip-market.rules';
import { pozisyonAc, pozisyonKapat } from '../../src/features/sk-piyasa/manip.service';
import { SK_LAUNCH_BAYRAGI, SK_MANIP_BAYRAGI } from '../../src/features/sk-piyasa/piyasa.route';
import { AKIS_ANAHTARI, lansmanYap } from '../../src/features/sk-piyasa/piyasa.service';
import { TerminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const P1X = 100;
const DK = 60_000;
const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const lansmanlar: string[] = [];
let anahtarNo = 0;

const KURUCU = 'sk_mklavye_kurucu_000000001';
const KLAVYE_OZETI = ['id', 'name', 'tier', 'plus', 'leverage', 'serial', 'legend', 'trialEndsAt'].sort();

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* soft */ }
}

async function hesapAc(id: string, usd = 20_000, goldN = 500) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(id);
  if (goldN > 0) await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', goldN, 0, 'EARNED', 'UNKNOWN'));
  if (usd > 0) {
    await applyMutation({ userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * P1X, idempotencyKey: `test:sk-mklavye:${process.pid}:${id}:${++anahtarNo}`, pool: 'MAIN' });
  }
}

async function klavye(uid: string, tier: Parameters<typeof klavyeYarat>[2]['tier'], plus: number, equipped: boolean, trialEndsAt: Date | null = null) {
  const k = await prisma.$transaction((tx) => klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier, plus, equipped, trialEndsAt, origin: 'EARNED', acquisition: 'UNKNOWN' }));
  return { id: k.id };
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}
async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

let tickerNo = 0;
async function lansman(): Promise<string> {
  const l = await lansmanYap(KURUCU, { name: 'Manip klavye', ticker: `MKV${++tickerNo}`, devBuy: 0, antiSniper: false, vestPct: 0 }, new Date());
  lansmanlar.push(l.id);
  return l.id;
}

/** Deneme 29 dk önce başladı; deneme Paragon +30 kuşanılı, kendi Standard +0 kenarda. */
async function denemeKur(uid: string) {
  const T0 = Date.now() - 29 * DK;
  await prisma.skWallet.upsert({
    where: { userId: uid },
    create: { userId: uid, connectedAt: new Date(T0), trialStartedAt: new Date(T0) },
    update: { connectedAt: new Date(T0), trialStartedAt: new Date(T0) },
  });
  const kendi = await klavye(uid, 'standard', 0, false);
  const bitis = new Date(T0 + DEMO.trial.durationMs);
  const deneme = await klavye(uid, 'paragon', 30, true, bitis);
  return { kendi, deneme, bitis };
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({ data: { name: 'gmkv', slug: 'gmkv', description: 'manip klavye test', status: 'ACTIVE', icon: '', gameCode: 'GMKV' } });
  for (const [name, itemCode] of [['Gold', 'GOLD'], ['SK Keyboard', 'SK_KEYBOARD'], ['SK Master', 'SK_MASTER']]) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'manip klavye test', imageUrl: '', status: 'ACTIVE' } });
  }
  await hesapAc(KURUCU, 300_000, 500);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_LAUNCH_BAYRAGI, true);
  await bayrak(SK_MANIP_BAYRAGI, true);
}, 60_000);

beforeEach(async () => {
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
});

afterAll(async () => {
  if (redisClient.isOpen) {
    for (const id of lansmanlar) await redisClient.del(AKIS_ANAHTARI(id));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('MK0 · saf sınırlar', () => {
  it('positionSizeP1x · closePayoutP1x · sebepler', () => {
    expect(positionSizeP1x(100 * P1X, 1)).toBe(10_000);
    expect(positionSizeP1x(100 * P1X, 1.3)).toBe(13_000);
    expect(positionSizeP1x(5_000 * P1X, 250)).toBe(125_000_000);
    expect(closePayoutP1x(9_800, 10_000, 1)).toBe(9_800); // 1×: satışın tamamı (eski davranış)
    expect(closePayoutP1x(12_345, 10_000, 1)).toBe(12_345);
    expect(closePayoutP1x(49_000, 10_000, 5)).toBe(9_000); // 5×: 40.000 ödünç geri
    expect(closePayoutP1x(40_001, 10_000, 5)).toBe(1);
    expect(closePayoutP1x(40_000, 10_000, 5)).toBe(0); // satış = ödünç → 0
    expect(closePayoutP1x(30_000, 10_000, 5)).toBe(0); // altı → 0, eksi ödeme yok
    expect(closePayoutP1x(0, 10_000, 1)).toBe(0);
    expect(closePayoutP1x(13_500, 10_000, 1.3)).toBe(10_500);
    expect([...MANIP_KAPANIS_SEBEPLERI]).toEqual(['manual', 'liquidation', 'trial-ended', 'legend-lost']); // legend-lost: sk-manip-efsane
  });
});

describe('MK1 · kaldıraç kuşanılmış klavyeden', () => {
  const U = 'sk_mklavye_mk1_00000000001';
  it('Paragon +30 → 5,0× · gold 5 · size teminat × 5 · cüzdandan yalnız teminat · keyboardId · DTO keyboard', async () => {
    await hesapAc(U);
    const kb = await klavye(U, 'paragon', 30, true);
    const inst = await lansman();
    const g0 = await gold(U);
    const p0 = await p1x(U);
    const res = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(U)).send({ side: 'long', margin: 100 });
    expect(res.status).toBe(201);
    const lev = leverageOf('paragon', 30);
    expect(lev).toBe(5);
    expect(res.body.leverage).toBe(lev);
    expect(res.body.gold).toBe(positionGold(lev));
    expect(res.body.gold).toBe(5);
    expect(await gold(U)).toBe(g0 - 5);
    expect(await p1x(U)).toBe(p0 - 100 * P1X);
    // size = teminat × kaldıraç: eğriden 500 $'lık alım (ücret dahil ortalama giriş)
    const islem = await prisma.skTokenTrade.findFirstOrThrow({ where: { launchId: inst, userId: U, kind: 'position-open' } });
    expect(islem.quoteP1x).toBe(500 * P1X);
    expect(res.body.qty * res.body.entry).toBeCloseTo(500, 6);
    expect(res.body.liq).toBeCloseTo(res.body.entry * (1 - 0.9 / 5), 10);
    const satir = await prisma.skManipPosition.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(satir.keyboardId).toBe(kb.id);
    expect(satir.closeReason).toBeNull();
    expect(Object.keys(res.body.keyboard).sort()).toEqual(KLAVYE_OZETI);
    expect(res.body.keyboard).toMatchObject({ id: kb.id, tier: 'paragon', plus: 30, leverage: 5, legend: false, trialEndsAt: null });
    expect(res.body.keyboard.name).toBe("Satoshi's Keyboard Paragon +30");
    expect(res.body.closeReason).toBeNull();
    // okumalar aynı klavyeyi taşır
    const liste = await request(app).get('/sk/manip/positions').set('Authorization', tok(U));
    expect(liste.body.positions[0].keyboard.id).toBe(kb.id);
    const me = await request(app).get(`/sk/manip/${inst}/me`).set('Authorization', tok(U));
    expect(me.body.position.keyboard.id).toBe(kb.id);
  });
});

describe('MK2 · klavye yok / bayrak kapalı → K3 1,0×', () => {
  const U = 'sk_mklavye_mk2_00000000001';
  it('klavyesiz: 1,0× · gold 1 · keyboard = varsayılan yuva özeti', async () => {
    await hesapAc(U);
    const inst = await lansman();
    const res = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(U)).send({ side: 'long', margin: 100 });
    expect(res.status).toBe(201);
    expect(res.body.leverage).toBe(1);
    expect(res.body.gold).toBe(1);
    expect(res.body.keyboard).toMatchObject({ id: null, tier: 'standard', plus: 0, leverage: 1, serial: null });
    expect((await prisma.skManipPosition.findUniqueOrThrow({ where: { id: res.body.id } })).keyboardId).toBe('std-default');
  });

  it('bayrak kapalı: kuşanılı Paragon +30 olsa da 1,0×', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    const V = 'sk_mklavye_mk2b_0000000001';
    await hesapAc(V);
    await klavye(V, 'paragon', 30, true);
    const inst = await lansman();
    const res = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(V)).send({ side: 'long', margin: 100 });
    expect(res.status).toBe(201);
    expect(res.body.leverage).toBe(1);
    expect(res.body.keyboard.id).toBeNull();
  });
});

describe('MK3 · süresi geçmiş deneme klavyesi kuşanılı sayılmaz', () => {
  const U = 'sk_mklavye_mk3_00000000001';
  it('bitişi geçmiş deneme Paragon → trialIsle EMBER, kendi Standard +3 kuşanılır → 1,3×', async () => {
    await hesapAc(U);
    const T0 = Date.now() - 40 * DK;
    await prisma.skWallet.upsert({ where: { userId: U }, create: { userId: U, connectedAt: new Date(T0), trialStartedAt: new Date(T0) }, update: { trialStartedAt: new Date(T0) } });
    const kendi = await klavye(U, 'standard', 3, false);
    const deneme = await klavye(U, 'paragon', 30, true, new Date(T0 + DEMO.trial.durationMs));
    const inst = await lansman();
    const res = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(U)).send({ side: 'long', margin: 100 });
    expect(res.status).toBe(201);
    expect(res.body.leverage).toBe(leverageOf('standard', 3));
    expect(res.body.leverage).toBe(1.3);
    expect(res.body.gold).toBe(2); // 1,3× → yukarı yuvarlı 2 gold (positionGold)
    expect(res.body.keyboard.id).toBe(kendi.id);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: deneme.id } })).status).toBe('EMBER');
  });
});

describe('MK4 · kaldıraçlı kapanış para basmaz', () => {
  const U = 'sk_mklavye_mk4_00000000001';
  it('5× aç-kapat: ödeme = satış − (size − teminat); sonuç teminattan az (iki yön ücret), kâr uydurulmaz', async () => {
    await hesapAc(U);
    await klavye(U, 'paragon', 30, true);
    const inst = await lansman();
    const p0 = await p1x(U);
    const o = await pozisyonAc(U, inst, { side: 'long', margin: 100 });
    expect(o.leverage).toBe(5);
    const k = await pozisyonKapat(U, o.id);
    const satis = await prisma.skTokenTrade.findFirstOrThrow({ where: { launchId: inst, userId: U, kind: 'position-close' } });
    const odeme = Math.max(0, satis.quoteP1x - (500 * P1X - 100 * P1X));
    expect(await p1x(U)).toBe(p0 - 100 * P1X + odeme);
    const satirr = await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o.id } });
    expect(satirr.pnlP1x).toBe(odeme - 100 * P1X);
    expect(k.pnlUsd).toBeLessThan(0);
    expect(k.pnlUsd).toBeGreaterThan(-100);
    // ücret iki yönde %1 → 500 $'lık notional ≈ 10 $ kayıp; 5× ile para basılsaydı +390 $ olurdu
    expect(k.pnlUsd).toBeGreaterThan(-20);
    const r = await prisma.skManipRealized.findFirstOrThrow({ where: { refId: o.id } });
    expect(r.pnlP1x).toBe(odeme - 100 * P1X);
  });
});

describe('MK5 · deneme bitince manip pozisyonu trial-ended (trialIsle)', () => {
  const U = 'sk_mklavye_mk5_00000000001';
  it('EMBER anında deneme klavyesindeki OPEN pozisyon eğriye satışla kapanır, ödenir; kendi klavye kuşanılır', async () => {
    await hesapAc(U);
    const { kendi, deneme, bitis } = await denemeKur(U);
    const inst = await lansman();
    const o = await pozisyonAc(U, inst, { side: 'long', margin: 100 });
    expect(o.leverage).toBe(5);
    expect(o.keyboard?.id).toBe(deneme.id);
    expect(o.keyboard?.trialEndsAt).toBe(bitis.toISOString());
    const p0 = await p1x(U);
    const sonra = new Date(bitis.getTime() + 2 * DK);

    await trialIsle(U, sonra);

    const s = await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o.id } });
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('trial-ended');
    expect(s.openKey).toBeNull();
    expect(s.closedAt?.getTime()).toBe(sonra.getTime());
    const satis = await prisma.skTokenTrade.findFirstOrThrow({ where: { launchId: inst, userId: U, kind: 'position-close' } });
    expect(s.closePrice).toBe(satis.priceAfter);
    const odeme = Math.max(0, satis.quoteP1x - 400 * P1X);
    expect(s.pnlP1x).toBe(odeme - 100 * P1X);
    expect(await p1x(U)).toBe(p0 + odeme);
    expect(await prisma.skManipRealized.count({ where: { refId: o.id, kind: 'position' } })).toBe(1);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: deneme.id } })).status).toBe('EMBER');
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kendi.id } })).equipped).toBe(true);
    const liste = await request(app).get('/sk/manip/positions').set('Authorization', tok(U));
    const d = liste.body.positions.find((x: { id: string }) => x.id === o.id);
    expect(d.closeReason).toBe('trial-ended');
    expect(d.keyboard.id).toBe(deneme.id);
  });

  it('kalıcı klavyedeki pozisyon deneme bitişinde AÇIK kalır', async () => {
    const V = 'sk_mklavye_mk5b_0000000001';
    await hesapAc(V);
    const { bitis } = await denemeKur(V);
    // kendi klavyesini kuşan (deneme klavyesi kuşanılı değil)
    await prisma.skKeyboard.updateMany({ where: { userId: V }, data: { equipped: false } });
    const kalici = await klavye(V, 'paragon', 10, true);
    const inst = await lansman();
    const o = await pozisyonAc(V, inst, { side: 'long', margin: 100 });
    expect(o.keyboard?.id).toBe(kalici.id);
    await trialIsle(V, new Date(bitis.getTime() + 2 * DK));
    expect((await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o.id } })).status).toBe('OPEN');
  });
});

describe('MK6 · gözcü nabzı: oyuncu dönmese de kapanır', () => {
  const U = 'sk_mklavye_mk6_00000000001';
  it('manipDenemeTara bitişi geçmiş deneme klavyesindeki pozisyonu trial-ended kapatır; erken çağrı dokunmaz', async () => {
    await hesapAc(U);
    const { deneme, bitis } = await denemeKur(U);
    const inst = await lansman();
    const o = await pozisyonAc(U, inst, { side: 'long', margin: 100 });
    const g = new TerminalGozcusu();
    expect(await g.manipDenemeTara(bitis.getTime() - 1_000)).toBe(0);
    expect((await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o.id } })).status).toBe('OPEN');
    expect(await g.manipDenemeTara(bitis.getTime() + 1_000)).toBe(1);
    const s = await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o.id } });
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('trial-ended');
    // gözcü EMBER yazmaz (trialIsle'ın işi); ikinci tur bir şey kapatmaz
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: deneme.id } })).status).toBe('ACTIVE');
    expect(await g.manipDenemeTara(bitis.getTime() + 3_000)).toBe(0);
  });
});

describe('MK7 · closeReason: manual · liquidation', () => {
  const U = 'sk_mklavye_mk7_00000000001';
  it('manuel kapanış manual; kurucunun çöküşü liquidation', async () => {
    await hesapAc(U);
    const inst = await lansman();
    const o = await pozisyonAc(U, inst, { side: 'long', margin: 100 });
    const k = await pozisyonKapat(U, o.id);
    expect(k.closeReason).toBe('manual');
    expect((await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o.id } })).closeReason).toBe('manual');

    const liq = await lansmanYap(KURUCU, { name: 'Liq', ticker: 'MKVLQ', devBuy: 0, antiSniper: false, vestPct: 0 }, new Date());
    lansmanlar.push(liq.id);
    const pump = await request(app).post(`/sk/launch/${liq.id}/trade`).set('Authorization', tok(KURUCU)).send({ side: 'buy', amount: 65_000 });
    expect(pump.status).toBe(201);
    const o2 = await pozisyonAc(U, liq.id, { side: 'long', margin: 100 });
    const bag = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: liq.id, userId: KURUCU } } });
    const dump = await request(app).post(`/sk/launch/${liq.id}/trade`).set('Authorization', tok(KURUCU)).send({ side: 'sell', amount: bag.amount });
    expect(dump.status).toBe(201);
    const s = await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o2.id } });
    expect(s.status).toBe('LIQUIDATED');
    expect(s.closeReason).toBe('liquidation');
  });
});

describe('MK8 · eski satır uydurulmaz', () => {
  const U = 'sk_mklavye_mk8_00000000001';
  it('keyboardId/closeReason boş satır → DTO keyboard null, closeReason null', async () => {
    await hesapAc(U);
    const inst = await lansman();
    const eski = await prisma.skManipPosition.create({
      data: {
        instrument: inst, userId: U, side: 'long', marginP1x: 100 * P1X, leverage: 1, qty: 1_000, entry: 0.1, liq: 0.01, gold: 1,
        status: 'CLOSED', openedAt: new Date(Date.now() - 60 * DK), closedAt: new Date(Date.now() - 30 * DK), closePrice: 0.1, pnlP1x: -100,
      },
    });
    expect(eski.keyboardId).toBeNull();
    const liste = await request(app).get('/sk/manip/positions').set('Authorization', tok(U));
    const d = liste.body.positions.find((x: { id: string }) => x.id === eski.id);
    expect(d.keyboard).toBeNull();
    expect(d.closeReason).toBeNull();
  });
});

describe('MK9 · kilit altında klavye değişti', () => {
  const U = 'sk_mklavye_mk9_00000000001';
  it('409 KEYBOARD_CHANGED; para, gold, satır aynı', async () => {
    await hesapAc(U);
    await klavye(U, 'paragon', 30, true);
    const inst = await lansman();
    const g0 = await gold(U);
    const p0 = await p1x(U);
    const casus = jest.spyOn(kusanma, 'kusanilmisKilitli').mockResolvedValueOnce(null);
    try {
      const res = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(U)).send({ side: 'long', margin: 100 });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('KEYBOARD_CHANGED');
    } finally {
      casus.mockRestore();
    }
    expect(await gold(U)).toBe(g0);
    expect(await p1x(U)).toBe(p0);
    expect(await prisma.skManipPosition.count({ where: { userId: U } })).toBe(0);
  });
});
