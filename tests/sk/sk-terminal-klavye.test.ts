/**
 * S2-b' · terminal ↔ kuşanılmış klavye + Fun tahtası gerçeği (2026-10-01)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1 — kaldıraç kuşanılmış klavyeden (`leverageOf`): Paragon +30 → 5,0× ·
 *       batarya 5 gold · size = teminat × 5 · satır `keyboardRef` = klavye ·
 *       kotasyon klavye adı/kademe döner · kesirli (Standard +3 = 1,3×) batarya 1.
 *  K2 — bayrak kapalı: kuşanılı Paragon olsa da varsayılan yuva 1,0×.
 *  K3 — klavye başına tek açık: aynı klavyede ikinci açılış 409; başka klavye
 *       kuşanılınca açılır; geri dönünce yine 409.
 *  K4 — deneme klavyesi Fun'da kalır: Ranked → 409 TRIAL_IN_RANKED (kendi
 *       klavyesiyle 409 RANKED_NOT_OPEN).
 *  K5 — kilit altında klavye değiştiyse 409 KEYBOARD_CHANGED, para/gold aynı.
 *  K6 — her yeni açılış seriyi işler (`recordActivity EXECUTE`); tekrar
 *       (aynı clientKey) ikinci kez işlemez.
 *  K7 — EMBER anında (`trialIsle`) deneme klavyesindeki açık pozisyon
 *       `trial-ended` ile BİTİŞ ANININ tikiyle kapanır, ödenir, imzalanır;
 *       kendi klavye kuşanılır.
 *  K8 — gözcü (`denemeTara`): oyuncu dönmese de aynı kapanış; fiyat yoksa
 *       açık kalır, ilk canlı tikte o anla kapanır.
 *  K9 — First Strike imzalı kayıtta: source first-strike · reason
 *       strike-timer · costsGifted · gerçek maliyet · imza doğrulanır ·
 *       defter iki tabloyu tek sırada sayfalar; ayın maliyeti hediyeyi saymaz.
 *  K10 — Fun tahtası: canlı pozisyon (yön · piyasa · giriş · kaldıraç ·
 *       kademe+plus · yaş · PnL%) ya da flat (son kapanan sembol YOK) ·
 *       hideLive → hidden · blockCopy → copyable false · kopya ucu.
 *  K11 — gizlilik uçları (GET/PUT, biçim).
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: tikler süreç başına test önekine (`sk-terminal.test` kalıbı).
 */
import { generateKeyPairSync } from 'crypto';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { DEMO, MARKET_BY_ID, type MarketId } from '../../src/features/sk-cekirdek/sk.config';
import { trialIsle } from '../../src/features/sk-ilerleme/deneme.service';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import * as kusanma from '../../src/features/sk-klavye/kusanma.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { strikeBaslat, strikeSuresiDoldu } from '../../src/features/sk-onboarding/strike.service';
import { markPosition, quote, type ClosedTrade } from '../../src/features/sk-piyasa/perps.rules';
import { satirdanPozisyon } from '../../src/features/sk-terminal/terminal.adapter';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { TerminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { imzaAnahtari, imzaAnahtariniKur, kaydiDogrula } from '../../src/features/sk-terminal/terminal.imza';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { islemler, kotasyon, pozisyonAc, pozisyonuKapat, tahta } from '../../src/features/sk-terminal/terminal.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-tklavye:${process.pid}`),
  };
});
const ONEK = `test:sk-tklavye:${process.pid}`;
const kaynak = terminalFiyatKaynagi();
const DK = 60_000;

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
let anahtarNo = 0;
let acikAnahtarB64 = '';

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string, usd = 1_000, goldN = 100) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
  if (goldN > 0) await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', goldN, 0, 'EARNED', 'UNKNOWN'));
  if (usd > 0) {
    await applyMutation({
      userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * 100,
      idempotencyKey: `test:sk-tklavye:${process.pid}:${id}:${++anahtarNo}`, pool: 'MAIN',
    });
  }
}

type Kb = { id: string };
async function klavye(uid: string, tier: Parameters<typeof klavyeYarat>[2]['tier'], plus: number, equipped: boolean, trialEndsAt: Date | null = null, legend = false): Promise<Kb> {
  const k = await prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier, plus, equipped, trialEndsAt, origin: 'EARNED', acquisition: 'UNKNOWN' }),
  );
  if (legend) await prisma.skKeyboard.update({ where: { id: k.id }, data: { legend: true } });
  return { id: k.id };
}

async function tikYaz(sym: MarketId, price: number, at = Date.now()) {
  const k = `${ONEK}:${sym}:1s`;
  await redisClient.zAdd(k, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(k, 600_000);
}
async function tikSil() {
  for (const s of ['BTC', 'ETH', 'SOL', 'JUP']) await redisClient.del(`${ONEK}:${s}:1s`);
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}
async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

const govde = (marketId: MarketId, side: 'long' | 'short', margin: number, key: string, mode: 'fun' | 'ranked' = 'fun') =>
  ({ marketId, side, margin, mode, clientKey: key });

/** İstemcinin yaptığı: DTO sayılarından kanonu kurar (mode fun→play, ISO→ms, waived false). */
function dtodanKayit(d: Record<string, any>): ClosedTrade {
  return {
    id: d.id, marketId: d.marketId, side: d.side, leverage: d.leverage, margin: d.marginUsd, size: d.sizeUsd,
    entryPrice: d.entryPrice, exitPrice: d.exitPrice, openedAt: Date.parse(d.openedAt), closedAt: Date.parse(d.closedAt),
    reason: d.reason, keyboardId: '', mode: d.mode === 'ranked' ? 'craft' : 'play', waived: false,
    payout: d.payoutUsd, pnlNet: d.pnlNetUsd, pnlPct: d.pnlPct, costs: d.costs, giftedCosts: 0,
  };
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gtk', slug: 'gtk', description: 'tklavye test', status: 'ACTIVE', icon: '', gameCode: 'GTK' },
  });
  for (const [name, itemCode] of [['Gold', 'GOLD'], ['SK Keyboard', 'SK_KEYBOARD'], ['SK Master', 'SK_MASTER']]) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'tklavye test', imageUrl: '', status: 'ACTIVE' } });
  }
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_TERMINAL_BAYRAGI, true);
  const k = generateKeyPairSync('ed25519');
  imzaAnahtariniKur(k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
  acikAnahtarB64 = imzaAnahtari()!.acikHam.toString('base64');
}, 60_000);

beforeEach(async () => {
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
  await tikSil();
});

afterAll(async () => {
  if (redisClient.isOpen) await tikSil();
  imzaAnahtariniKur(undefined);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('K1 · kaldıraç kuşanılmış klavyeden', () => {
  const U = 'sk_tklavye_k1_000000000001';
  beforeAll(async () => {
    await hesapAc(U);
  });

  it('Paragon +30 → 5,0× · batarya 5 gold · size × 5 · keyboardRef · kotasyon klavye adı/kademe', async () => {
    const kb = await klavye(U, 'paragon', 30, true);
    await tikYaz('BTC', 100_000);
    const q = await request(app).post('/sk/terminal/quote').set('Authorization', tok(U)).send({ marketId: 'BTC', side: 'long', margin: 10, mode: 'fun' });
    expect(q.status).toBe(200);
    expect(q.body.leverage).toBe(5);
    expect(q.body.battery).toEqual({ gold: 5, h2o: 0, networkFeeH2o: 0 });
    expect(q.body.keyboard).toEqual({ id: kb.id, name: "Satoshi's Keyboard Paragon +30", tier: 'paragon', plus: 30, leverage: 5, serial: expect.any(Number), legend: false, trialEndsAt: null });
    const beklenen = quote(MARKET_BY_ID.BTC, 'long', 10, 5, 100_000);
    expect(q.body.size).toBeCloseTo(beklenen.size, 8);

    const g0 = await gold(U);
    const p0 = await p1x(U);
    const r = await request(app).post('/sk/terminal/positions').set('Authorization', tok(U)).send(govde('BTC', 'long', 10, 'k1-paragon-0001'));
    expect(r.status).toBe(201);
    expect(r.body.leverage).toBe(5);
    expect(r.body.sizeUsd).toBeCloseTo(50, 6);
    expect(r.body.keyboard).toMatchObject({ id: kb.id, tier: 'paragon', plus: 30, leverage: 5 });
    expect(await gold(U)).toBe(g0 - 5);
    expect(await p1x(U)).toBe(p0 - 1_000);
    const s = await prisma.activeMission.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(s).toMatchObject({ keyboardRef: kb.id, powerMultiplier: 5, rulesVersion: 'SK_1', skMode: 'FUN' });
    await pozisyonuKapat(r.body.id, 100_000, new Date(), 'manual');
  });

  it('kesirli kaldıraç: Standard +3 → 1,3×, batarya AŞAĞI 1 gold; Ancient +1 → 10,1×, 10 gold', async () => {
    await klavye(U, 'standard', 3, true);
    await tikYaz('ETH', 3_000);
    const a = await kotasyon(U, { marketId: 'ETH', side: 'short', margin: 10, mode: 'fun' }, kaynak);
    expect(a.leverage).toBe(1.3);
    expect(a.battery.gold).toBe(1);
    expect(a.keyboard).toMatchObject({ tier: 'standard', plus: 3, leverage: 1.3 });
    await klavye(U, 'ancient', 1, true);
    const b = await kotasyon(U, { marketId: 'ETH', side: 'short', margin: 10, mode: 'fun' }, kaynak);
    expect(b.leverage).toBe(10.1);
    expect(b.battery.gold).toBe(10);
  });
});

describe('K2 · bayrak kapalı → varsayılan yuva', () => {
  const U = 'sk_tklavye_k2_000000000001';
  beforeAll(async () => {
    await hesapAc(U);
    await klavye(U, 'paragon', 30, true);
  });

  it('kuşanılı Paragon varken bile 1,0× · keyboard.id null · /sk/keyboard 404', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    await tikYaz('BTC', 100_000);
    const q = await kotasyon(U, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun' }, kaynak);
    expect(q.leverage).toBe(1);
    expect(q.keyboard).toMatchObject({ id: null, tier: 'standard', plus: 0, leverage: 1 });
    const { dto } = await pozisyonAc(U, govde('BTC', 'long', 10, 'k2-kapali-00001'), kaynak);
    expect(dto.leverage).toBe(1);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } })).keyboardRef).toBeNull();
    expect((await request(app).get('/sk/keyboard/equipped').set('Authorization', tok(U))).status).toBe(404);
    await pozisyonuKapat(dto.id, 100_000, new Date(), 'manual');
  });
});

describe('K3 · klavye başına tek açık', () => {
  const U = 'sk_tklavye_k3_000000000001';
  let A: Kb;
  let B: Kb;
  beforeAll(async () => {
    await hesapAc(U);
    A = await klavye(U, 'standard', 0, true);
    B = await klavye(U, 'paragon', 0, false);
  });

  it('aynı klavyede ikinci 409 · başka klavye kuşanılınca açılır · geri dönünce 409', async () => {
    await tikYaz('SOL', 150);
    const bir = await pozisyonAc(U, govde('SOL', 'long', 10, 'k3-a-0000001'), kaynak);
    await expect(pozisyonAc(U, govde('SOL', 'short', 10, 'k3-a-0000002'), kaynak)).rejects.toMatchObject({ code: 'POSITION_OPEN' });
    await kusanma.kusan(U, B.id);
    const iki = await pozisyonAc(U, govde('SOL', 'short', 10, 'k3-b-0000001'), kaynak);
    expect(iki.dto.leverage).toBe(2);
    const satirlar = await prisma.activeMission.findMany({ where: { userId: U, status: 'OPEN' }, orderBy: { openedAt: 'asc' } });
    expect(satirlar.map((s) => s.keyboardRef)).toEqual([A.id, B.id]);
    await kusanma.kusan(U, A.id);
    await expect(pozisyonAc(U, govde('SOL', 'long', 10, 'k3-a-0000003'), kaynak)).rejects.toMatchObject({ code: 'POSITION_OPEN' });
    for (const s of satirlar) await pozisyonuKapat(s.id, 150, new Date(), 'manual');
  });
});

describe('K4 · deneme klavyesi Fun\'da kalır', () => {
  const U = 'sk_tklavye_k4_000000000001';
  it('deneme kuşanılıyken Ranked → 409 TRIAL_IN_RANKED; kendi klavyesiyle RANKED_NOT_OPEN', async () => {
    await hesapAc(U);
    const kendi = await klavye(U, 'standard', 0, false);
    await klavye(U, 'paragon', 30, true, new Date(Date.now() + 20 * DK));
    await tikYaz('BTC', 100_000);
    await expect(kotasyon(U, { marketId: 'BTC', side: 'long', margin: 10, mode: 'ranked' }, kaynak)).rejects.toMatchObject({ code: 'TRIAL_IN_RANKED' });
    await expect(pozisyonAc(U, govde('BTC', 'long', 10, 'k4-ranked-00001', 'ranked'), kaynak)).rejects.toMatchObject({ code: 'TRIAL_IN_RANKED' });
    const fun = await kotasyon(U, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun' }, kaynak);
    expect(fun.leverage).toBe(5);
    await kusanma.kusan(U, kendi.id);
    await expect(kotasyon(U, { marketId: 'BTC', side: 'long', margin: 10, mode: 'ranked' }, kaynak)).rejects.toMatchObject({ code: 'RANKED_NOT_OPEN' });
  });
});

describe('K5 · kilit altında klavye değişti', () => {
  const U = 'sk_tklavye_k5_000000000001';
  it('409 KEYBOARD_CHANGED · gold ve $ aynı · satır yok', async () => {
    await hesapAc(U);
    const kb = await klavye(U, 'paragon', 10, true);
    await tikYaz('BTC', 100_000);
    const g0 = await gold(U);
    const p0 = await p1x(U);
    const casus = jest.spyOn(kusanma, 'kusanilmisKilitli').mockResolvedValueOnce({ id: kb.id, tier: 'paragon', plus: 11, serial: 1, legend: false, trialEndsAt: null });
    await expect(pozisyonAc(U, govde('BTC', 'long', 10, 'k5-degisti-0001'), kaynak)).rejects.toMatchObject({ code: 'KEYBOARD_CHANGED' });
    casus.mockRestore();
    expect(await gold(U)).toBe(g0);
    expect(await p1x(U)).toBe(p0);
    expect(await prisma.activeMission.count({ where: { userId: U } })).toBe(0);
  });
});

describe('K6 · seri', () => {
  const U = 'sk_tklavye_k6_000000000001';
  it('yeni açılış seriyi işler (EXECUTE); aynı clientKey tekrarı ikinci kez işlemez', async () => {
    await hesapAc(U);
    await klavye(U, 'standard', 0, true);
    await tikYaz('ETH', 3_000);
    expect(await prisma.userMissionProgress.findUnique({ where: { userId: U } })).toBeNull();
    const { dto } = await pozisyonAc(U, govde('ETH', 'long', 10, 'k6-seri-000001'), kaynak);
    const p = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: U } });
    expect(p.currentStreak).toBe(1);
    expect(p.signalXp).toBe(10); // tek EXECUTE (XP_EXECUTE)
    expect(p.totalExecutions).toBe(0); // KARAR 129: SK eylemi zincir saymaz
    const bugun = new Date();
    expect(p.lastActiveDate?.toISOString().slice(0, 10)).toBe(bugun.toISOString().slice(0, 10));
    const tekrar = await pozisyonAc(U, govde('ETH', 'long', 10, 'k6-seri-000001'), kaynak);
    expect(tekrar.yeni).toBe(false);
    expect((await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: U } })).signalXp).toBe(10);
    await pozisyonuKapat(dto.id, 3_000, new Date(), 'manual');
  });
});

/** Deneme kur: bağlı cüzdan, başlangıç T0, kendi Standard + deneme Paragon +30 (kuşanılı). */
async function denemeKur(uid: string, T0: number) {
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

describe('K7 · EMBER anında trial-ended (trialIsle)', () => {
  const U = 'sk_tklavye_k7_000000000001';
  it('bitiş anının tikiyle kapanır, ödenir, imzalanır; kendi klavye kuşanılır', async () => {
    await hesapAc(U);
    const T0 = Date.now() - 40 * DK;
    const { kendi, deneme, bitis } = await denemeKur(U, T0);
    const acilis = T0 + 5 * DK;
    await tikYaz('BTC', 100_000, acilis);
    const { dto } = await pozisyonAc(U, govde('BTC', 'long', 10, 'k7-deneme-00001'), kaynak, new Date(acilis));
    expect(dto.leverage).toBe(5);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } })).keyboardRef).toBe(deneme.id);
    await tikYaz('BTC', 101_000, bitis.getTime() - 1_000); // bitiş anının tiki
    await tikYaz('BTC', 90_000, Date.now()); // şimdiki tik: kapanış bunu KULLANMAZ
    const p0 = await p1x(U);

    await trialIsle(U, new Date());

    const s = await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('TRIAL_ENDED');
    expect(Number(s.closePrice)).toBe(101_000);
    expect(s.closedAt?.getTime()).toBe(bitis.getTime());
    expect(s.signature).not.toBeNull();
    expect(await p1x(U)).toBe(p0 + Number(s.payoutP1x));
    const kart = (await islemler(U, undefined, 10)).items.find((i) => i.id === dto.id)!;
    expect(kart.reason).toBe('trial-ended');
    expect(kart.source).toBe('terminal');
    expect(kaydiDogrula(dtodanKayit(kart), kart.signature!, acikAnahtarB64)).toBe(true);
    const kb = await prisma.skKeyboard.findMany({ where: { userId: U }, orderBy: { serial: 'asc' } });
    expect(kb.find((k) => k.id === deneme.id)).toMatchObject({ status: 'EMBER', equipped: false });
    expect(kb.find((k) => k.id === kendi.id)).toMatchObject({ status: 'ACTIVE', equipped: true });
  });
});

describe('K8 · gözcü süpürmesi (oyuncu dönmese de)', () => {
  const U = 'sk_tklavye_k8_000000000001';
  const V = 'sk_tklavye_k8v_0000000001';

  it('denemeTara: bitiş anının tikiyle trial-ended; EMBER yazılmadan da', async () => {
    await hesapAc(U);
    const T0 = Date.now() - 40 * DK;
    const { bitis } = await denemeKur(U, T0);
    const acilis = T0 + 3 * DK;
    await tikYaz('ETH', 3_000, acilis);
    const { dto } = await pozisyonAc(U, govde('ETH', 'short', 10, 'k8-gozcu-000001'), kaynak, new Date(acilis));
    await tikYaz('ETH', 2_950, bitis.getTime());
    const g = new TerminalGozcusu();
    g.ekle({ ...(await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } })) });
    expect(await g.denemeTara(bitis.getTime() - 1_000)).toBe(0); // henüz bitmedi
    expect(await g.denemeTara(Date.now())).toBe(1);
    const s = await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
    expect([s.status, s.closeReason, Number(s.closePrice), s.closedAt?.getTime()]).toEqual(['CLOSED', 'TRIAL_ENDED', 2_950, bitis.getTime()]);
    expect(s.signature).not.toBeNull();
  });

  it('bitiş anında fiyat yoksa açık kalır; ilk canlı tikte o anla kapanır', async () => {
    await hesapAc(V);
    const T0 = Date.now() - 40 * DK;
    const { bitis } = await denemeKur(V, T0);
    const acilis = T0 + 3 * DK;
    await tikYaz('JUP', 0.5, acilis);
    const { dto } = await pozisyonAc(V, govde('JUP', 'long', 10, 'k8-offline-00001'), kaynak, new Date(acilis));
    const g = new TerminalGozcusu();
    g.ekle({ ...(await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } })) });
    expect(await g.denemeTara(Date.now())).toBe(0);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } })).status).toBe('OPEN');
    const simdi = Date.now();
    await tikYaz('JUP', 0.52, simdi);
    expect(await g.denemeTara(simdi)).toBe(1);
    const s = await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
    expect([s.status, s.closeReason, Number(s.closePrice), s.closedAt?.getTime()]).toEqual(['CLOSED', 'TRIAL_ENDED', 0.52, simdi]);
    expect(s.closedAt!.getTime()).toBeGreaterThan(bitis.getTime());
  });
});

describe('K9 · First Strike imzalı kayıtta', () => {
  const U = 'sk_tklavye_k9_000000000001';
  it('source first-strike · strike-timer · costsGifted · gerçek maliyet · imza · iki tablo tek sıra', async () => {
    await hesapAc(U);
    await klavye(U, 'standard', 0, true);
    const t0 = Date.now() - 2 * 3_600_000;
    let bitis = 0;
    const strikeKaynak = { olc: async (t: number) => ({ price: bitis && t >= bitis ? 100_400 : 100_000, at: t }) };
    const ac = await strikeBaslat(U, 'long', strikeKaynak, new Date(t0));
    bitis = Date.parse(ac.endsAt);
    await strikeSuresiDoldu(ac.strikeId, strikeKaynak, new Date(bitis + 1_000));
    const st = await prisma.skStrike.findUniqueOrThrow({ where: { id: ac.strikeId } });
    expect(st.status).toBe('SETTLED');
    expect(st.signature).not.toBeNull();

    // Terminal: biri strike'tan ÖNCE, biri SONRA kapanır.
    await tikYaz('BTC', 100_000, t0 - DK);
    const once = (await pozisyonAc(U, govde('BTC', 'long', 10, 'k9-once-000001'), kaynak, new Date(t0 - DK))).dto;
    await pozisyonuKapat(once.id, 100_000, new Date(t0 - 30_000), 'manual');
    await tikYaz('BTC', 100_000, t0 + 3_600_000);
    const sonra = (await pozisyonAc(U, govde('BTC', 'long', 10, 'k9-sonra-00001'), kaynak, new Date(t0 + 3_600_000))).dto;
    await pozisyonuKapat(sonra.id, 100_000, new Date(t0 + 3_600_000 + 10_000), 'manual');

    const hepsi = await request(app).get('/sk/terminal/trades?limit=50').set('Authorization', tok(U));
    expect(hepsi.status).toBe(200);
    expect(hepsi.body.items.map((i: any) => i.id)).toEqual([sonra.id, ac.strikeId, once.id]);
    const k = hepsi.body.items[1];
    expect(k).toMatchObject({ source: 'first-strike', costsGifted: true, reason: 'strike-timer', mode: 'fun', marketId: 'BTC', side: 'long', leverage: 5 });
    expect(k.costs.total).toBeGreaterThan(0); // ücret affı yok (KARAR 3 + 10)
    expect(k.costs.open).toBeCloseTo(st.position && (st.position as any).openFee, 10);
    expect(k.signatureVersion).toBe('v2-ed25519');
    expect(kaydiDogrula(dtodanKayit(k), k.signature, acikAnahtarB64)).toBe(true);
    expect(kaydiDogrula(dtodanKayit({ ...k, pnlNetUsd: k.pnlNetUsd + 1 }), k.signature, acikAnahtarB64)).toBe(false);
    expect(hepsi.body.items[0]).toMatchObject({ source: 'terminal', costsGifted: false });
    // Ayın maliyeti yalnız cüzdanın ödediği: iki terminal işlemi, strike değil.
    const terminalToplam = hepsi.body.items.filter((i: any) => i.source === 'terminal').reduce((n: number, i: any) => n + i.costs.total, 0);
    expect(hepsi.body.monthCostsUsd).toBeCloseTo(terminalToplam, 1);

    // Sayfalama iki tabloda tek sıra; imleç strike id'si de olabilir.
    const s1 = await request(app).get('/sk/terminal/trades?limit=1').set('Authorization', tok(U));
    expect([s1.body.items.map((i: any) => i.id), s1.body.next]).toEqual([[sonra.id], sonra.id]);
    const s2 = await request(app).get(`/sk/terminal/trades?limit=1&cursor=${s1.body.next}`).set('Authorization', tok(U));
    expect([s2.body.items.map((i: any) => i.id), s2.body.next]).toEqual([[ac.strikeId], ac.strikeId]);
    const s3 = await request(app).get(`/sk/terminal/trades?limit=1&cursor=${s2.body.next}`).set('Authorization', tok(U));
    expect([s3.body.items.map((i: any) => i.id), s3.body.next]).toEqual([[once.id], null]);
  });
});

describe('K10 · Fun tahtası gerçeği + kopya', () => {
  const CANLI = 'sk_tklavye_canli_00000001';
  const FLAT = 'sk_tklavye_flat_000000001';
  const GIZLI = 'sk_tklavye_gizli_00000001';
  const KAPALI = 'sk_tklavye_kapali_0000001';
  const BAKAN = 'sk_tklavye_bakan_00000001';
  const acik: Record<string, string> = {};

  beforeAll(async () => {
    for (const u of [CANLI, FLAT, GIZLI, KAPALI, BAKAN]) await hesapAc(u);
    const now = Date.now();
    await tikYaz('ETH', 3_000, now);
    await tikYaz('BTC', 100_000, now);
    await tikYaz('SOL', 150, now);
    // Hepsi bugün bir Fun işlemi kapatır (tahta nüfusu) — FLAT'in son kapanan sembolü ETH.
    for (const u of [CANLI, FLAT, GIZLI, KAPALI]) {
      const { dto } = await pozisyonAc(u, govde('ETH', 'long', 10, `k10-kapan-${u.slice(-12)}`), kaynak);
      await pozisyonuKapat(dto.id, 3_000, new Date(), 'manual');
    }
    await klavye(CANLI, 'paragon', 30, true);
    acik[CANLI] = (await pozisyonAc(CANLI, govde('BTC', 'long', 10, 'k10-canli-00001'), kaynak)).dto.id;
    acik[GIZLI] = (await pozisyonAc(GIZLI, govde('SOL', 'short', 10, 'k10-gizli-00001'), kaynak)).dto.id;
    acik[KAPALI] = (await pozisyonAc(KAPALI, govde('ETH', 'short', 10, 'k10-kapali-0001'), kaynak)).dto.id;
    await request(app).put('/sk/terminal/privacy').set('Authorization', tok(GIZLI)).send({ hideLive: true }).expect(200);
    await request(app).put('/sk/terminal/privacy').set('Authorization', tok(KAPALI)).send({ blockCopy: true }).expect(200);
  });

  it('canlı satır: yön · piyasa · giriş · kaldıraç · kademe+plus · yaş · PnL%', async () => {
    const simdi = Date.now();
    await tikYaz('BTC', 100_500, simdi);
    const t = await tahta(BAKAN, new Date(simdi), kaynak);
    const r = t.rows.find((x) => x.id === CANLI)!;
    expect(r).toMatchObject({ state: 'live', marketId: 'BTC', side: 'long', copyable: true });
    const satir = await prisma.activeMission.findUniqueOrThrow({ where: { id: acik[CANLI] } });
    const pos = satirdanPozisyon(satir);
    expect(r.position).toMatchObject({ marketId: 'BTC', side: 'long', leverage: 5, keyboard: { tier: 'paragon', plus: 30, name: "Satoshi's Keyboard Paragon +30" } });
    expect(r.position!.entryPrice).toBeCloseTo(pos.entryPrice, 6);
    expect(r.position!.openedAt).toBe(satir.openedAt.toISOString());
    expect(r.position!.ageMs).toBe(simdi - satir.openedAt.getTime());
    expect(r.position!.pnlPct).toBeCloseTo(markPosition(pos, 100_500, simdi).pnlPct, 8);
    expect(r.keyboard).toMatchObject({ tier: 'paragon', plus: 30, leverage: 5 });
  });

  it('flat: marketId null (son kapanan sembol DEĞİL), yön yok', async () => {
    const t = await tahta(BAKAN, new Date(), kaynak);
    const r = t.rows.find((x) => x.id === FLAT)!;
    expect(r).toMatchObject({ state: 'flat', marketId: null, side: null, position: null, copyable: false });
  });

  it('hideLive: satır piyasa/yön/giriş taşımaz · blockCopy: görünür ama copyable false', async () => {
    const t = await tahta(BAKAN, new Date(), kaynak);
    const g = t.rows.find((x) => x.id === GIZLI)!;
    expect(g).toMatchObject({ state: 'hidden', marketId: null, side: null, position: null, copyable: false });
    expect(JSON.stringify(g)).not.toMatch(/SOL|short/);
    const k = t.rows.find((x) => x.id === KAPALI)!;
    expect(k).toMatchObject({ state: 'live', marketId: 'ETH', side: 'short', copyable: false });
  });

  it('fiyat yoksa PnL null (uydurulmaz)', async () => {
    await tikSil();
    const t = await tahta(BAKAN, new Date(), kaynak);
    expect(t.rows.find((x) => x.id === CANLI)!.position!.pnlPct).toBeNull();
  });

  it('HTTP: anahtarlar + me satırı aynı biçim', async () => {
    const r = await request(app).get('/sk/terminal/board').set('Authorization', tok(CANLI));
    expect(r.status).toBe(200);
    expect(r.body.players).toBeGreaterThanOrEqual(4); // önceki testlerin bugün kapanan Fun işlemleri de sayılır
    expect(r.body.me).toMatchObject({ id: CANLI, state: 'live', marketId: 'BTC', side: 'long' });
  });

  it('kopya: canlı → piyasa + yön + kendi klavyem · blockCopy/hidden → COPY_BLOCKED · flat → NOTHING_TO_COPY', async () => {
    await klavye(BAKAN, 'standard', 5, true);
    const ok = await request(app).post(`/sk/terminal/board/${CANLI}/copy`).set('Authorization', tok(BAKAN));
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ marketId: 'BTC', side: 'long', from: { id: CANLI, handle: CANLI.slice(0, 20) }, keyboard: { tier: 'standard', plus: 5, leverage: 1.5 } });
    const blok = await request(app).post(`/sk/terminal/board/${KAPALI}/copy`).set('Authorization', tok(BAKAN));
    expect([blok.status, blok.body.code]).toEqual([409, 'COPY_BLOCKED']);
    const gizli = await request(app).post(`/sk/terminal/board/${GIZLI}/copy`).set('Authorization', tok(BAKAN));
    expect([gizli.status, gizli.body.code]).toEqual([409, 'COPY_BLOCKED']);
    const flat = await request(app).post(`/sk/terminal/board/${FLAT}/copy`).set('Authorization', tok(BAKAN));
    expect([flat.status, flat.body.code]).toEqual([409, 'NOTHING_TO_COPY']);
    const yok = await request(app).post('/sk/terminal/board/sk_tklavye_yok_0000000001/copy').set('Authorization', tok(BAKAN));
    expect([yok.status, yok.body.code]).toEqual([404, 'PLAYER_NOT_FOUND']);
  });
});

describe('K11 · gizlilik uçları', () => {
  const U = 'sk_tklavye_k11_00000000001';
  it('GET varsayılan false · PUT kısmi yazar · boş/bilinmeyen alan 400', async () => {
    await hesapAc(U, 0, 0);
    const g0 = await request(app).get('/sk/terminal/privacy').set('Authorization', tok(U));
    expect([g0.status, g0.body]).toEqual([200, { hideLive: false, blockCopy: false }]);
    const p1 = await request(app).put('/sk/terminal/privacy').set('Authorization', tok(U)).send({ blockCopy: true });
    expect(p1.body).toEqual({ hideLive: false, blockCopy: true });
    const p2 = await request(app).put('/sk/terminal/privacy').set('Authorization', tok(U)).send({ hideLive: true });
    expect(p2.body).toEqual({ hideLive: true, blockCopy: true });
    expect((await request(app).put('/sk/terminal/privacy').set('Authorization', tok(U)).send({})).status).toBe(400);
    expect((await request(app).put('/sk/terminal/privacy').set('Authorization', tok(U)).send({ hide: true })).status).toBe(400);
  });
});
