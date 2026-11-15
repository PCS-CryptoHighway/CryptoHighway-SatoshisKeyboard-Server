/**
 * `/sk/terminal/*` — SK terminali uçları (M1-D S1-b.2, 2026-09-27; not §4.2 · §4.3 · §7.2)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  T1 — KAPALI DOĞAR: `SK_TERMINAL_ENABLED` kapalıyken her uç 404.
 *  T2 — markets: dört pazar, 10 bps, feed live (taze tik) / offline (tik yok
 *       ya da 6 s eski), ageMs gerçek.
 *  T3 — quote = açılış: aynı tikte kotasyon sayıları açılışın sayılarıdır;
 *       K3 kaldıraç 1,0× · K1 batarya 1 gold · K2 Ranked 409.
 *  T4 — açılış: 201 PositionDTO (iOS anahtar kümesi BİREBİR) · gold −1 ·
 *       sanal $ −teminat · satır SK_1/SK_TERMINAL/FUN · aynı clientKey 200
 *       aynı satır, ikinci düşüm yok · klavye başına tek açık 409.
 *  T5 — NO_FUNDS 402 (gold düşmez) · NO_BATTERY 409 (para düşmez) ·
 *       PRICE_OFFLINE 409 (tik 6 s eski) · TRIGGER_INVALID dört yön + trail.
 *  T6 — PATCH tetik: trail ilk kez çapa = tik · null kaldırır · 422 · 409 offline.
 *  T7 — manuel kapanış: ödeme bakiyeye · karne (iOS anahtarları) · imza
 *       DTO sayılarından kurulan kanonla doğrulanır, bozulunca düşer ·
 *       tekrar 200 aynı karne, ikinci ödeme yok · offline 409 açık kalır.
 *  T8 — gözcü yolu (`pozisyonuKapat`): SL kapanışı sonrası manuel 409
 *       POSITION_STATE_CHANGED · yarışta tek ödeme · likidasyon payout 0,
 *       costs.close dolu, net −teminat.
 *  T9 — K4: anahtar yokken kapanış olur, imza üç alanı null.
 *  T10 — trades sayfalama + monthCostsUsd (UTC ay) · flow boş/liq10m ·
 *       board gerçek oyuncular · lanes null + cutoffAt · token-card 503 ·
 *       GET /positions tek liste (CH_13 satırı rulesVersion ile).
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: `terminal.fiyat` süreç başına bir TEST önekine
 *   yönlendirilir (`test:sk-terminal:<pid>`); tikler oraya yazılır ve silinir.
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
import { MARKET_BY_ID, SK_UCRET_BPS, type MarketId } from '../../src/features/sk-cekirdek/sk.config';
import { quote, type ClosedTrade } from '../../src/features/sk-piyasa/perps.rules';
import { imzaAnahtari, imzaAnahtariniKur, kaydiDogrula } from '../../src/features/sk-terminal/terminal.imza';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { akis, islemler, kulvar, pozisyonuKapat, tahta } from '../../src/features/sk-terminal/terminal.service';
import { FUN_KALDIRACI, cikisKaymasiTahminiUsd, funBataryasi, imzaliKayit, tetikSorunu } from '../../src/features/sk-terminal/terminal.rules';
import { craftOlculeri } from '../../src/features/sk-kesim/kesim.rules'; // sk-craft-kulvar
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { hamJsonlar, kirpilir } from '../utils/kesin-json';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-terminal:${process.pid}`),
  };
});
const ONEK = `test:sk-terminal:${process.pid}`;
const kaynak = terminalFiyatKaynagi();

/** iOS `SKTerminalServisi.swift` DTO'ları — anahtar kümeleri, birebir (yön: alan sunucuya eklenir, iOS kısılmaz). */
const IOS = {
  pazar: ['id', 'symbol', 'name', 'openFeeBps', 'closeFeeBps', 'borrowPctPerHour', 'slippageBps', 'impactUsdPerBps', 'feed'],
  feed: ['status', 'ageMs', 'price'],
  kotasyon: ['size', 'qty', 'entryPrice', 'openFee', 'impactFee', 'slippageUsd', 'closeFee', 'borrowPerHour', 'collateral', 'liqPrice', 'openCosts', 'leverage', 'battery'],
  batarya: ['gold', 'h2o', 'networkFeeH2o'],
  pozisyon: ['id', 'marketId', 'side', 'mode', 'rulesVersion', 'leverage', 'marginUsd', 'collateralUsd', 'sizeUsd', 'qty', 'entryPrice', 'markAtOpen', 'openedAt', 'tp', 'sl', 'trailPct', 'trailAnchor', 'feeSnapshot', 'costsSoFar', 'liqPrice', 'status'],
  maliyetSimdiye: ['open', 'impact', 'slipEntry'],
  kapanis: ['id', 'marketId', 'side', 'mode', 'leverage', 'marginUsd', 'sizeUsd', 'entryPrice', 'exitPrice', 'openedAt', 'closedAt', 'reason', 'payoutUsd', 'pnlNetUsd', 'pnlPct', 'gross', 'costs', 'breakEvenMovePct', 'movePct', 'atr15m', 'signature', 'signatureKeyId', 'signatureVersion'],
  maliyet: ['open', 'impact', 'slippage', 'borrow', 'close', 'total'],
  sayfa: ['items', 'next', 'monthCostsUsd'],
  akis: ['items', 'liq10m'],
  liq: ['longs', 'shorts'],
  tahta: ['players', 'rows', 'me'],
  tahtaSatiri: ['id', 'handle', 'pnlPct', 'marketId', 'rank'],
  kulvar: ['tradePnlAvg', 'accountPct', 'cutoffAt'],
} as const;

/** Sunucu fazlası (iOS okumaz, bilerek eklendi): kotasyonda tikin kendisi. */
const KOTASYON_EK = ['markPrice', 'priceAt', 'keyboard'];
/** X288 · KARAR 161 (a) — çıkış kayması tahmini; iOS X286 isteğe bağlı çözer (alan sunucuda her kotasyonda dolu, add-only). */
const KOTASYON_X288_EK = ['exitSlippageUsd'];
/** S2-b' (2026-10-01) ekleri — iOS kısılmaz, alan sunucuya eklenir (sözleşme add-only). */
const POZISYON_EK = ['keyboard'];
const KAPANIS_EK = ['source', 'costsGifted'];
const TAHTA_SATIRI_EK = ['side', 'state', 'position', 'copyable', 'keyboard'];

const anahtarlar = (o: object) => Object.keys(o).sort();
const kume = (a: readonly string[]) => [...a].sort();

const A = 'sk_terminal_player_a_00000001';
const B = 'sk_terminal_player_b_00000001';
const Y = 'sk_terminal_player_y_00000001'; // yoksul: gold var, $ yok
const G = 'sk_terminal_player_g_00000001'; // gold'suz

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const P1X_PER_DOLAR = 100;
let anahtarNo = 0;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id); // MAIN 3.000 P1X = 30 $
}

async function goldVer(uid: string, n: number) {
  await prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
}

async function dolarVer(uid: string, usd: number) {
  await applyMutation({
    userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * P1X_PER_DOLAR,
    idempotencyKey: `test:sk-terminal:${process.pid}:${uid}:${++anahtarNo}`, pool: 'MAIN',
  });
}

async function tikYaz(sym: MarketId, price: number, at = Date.now()) {
  const k = `${ONEK}:${sym}:1s`;
  await redisClient.zAdd(k, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(k, 120_000);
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

const ac = (uid: string, govde: Record<string, unknown>) =>
  request(app).post('/sk/terminal/positions').set('Authorization', tok(uid)).send(govde);
const kapat = (uid: string, id: string) =>
  request(app).post(`/sk/terminal/positions/${id}/close`).set('Authorization', tok(uid)).send({ clientKey: `close-${id}` });
const acikAnahtar = { publicKey: '' };

/** İstemcinin yaptığı: DTO sayılarından kanonu kurar (mode fun→play, ISO→ms). */
function dtodanKayit(d: Record<string, any>): ClosedTrade {
  return {
    id: d.id, marketId: d.marketId, side: d.side, leverage: d.leverage, margin: d.marginUsd, size: d.sizeUsd,
    entryPrice: d.entryPrice, exitPrice: d.exitPrice, openedAt: Date.parse(d.openedAt), closedAt: Date.parse(d.closedAt),
    reason: d.reason, keyboardId: '', mode: d.mode === 'ranked' ? 'craft' : 'play', waived: false,
    payout: d.payoutUsd, pnlNet: d.pnlNetUsd, pnlPct: d.pnlPct, costs: d.costs, giftedCosts: 0,
  };
}

async function acikKapat(uid: string) {
  const acik = await prisma.activeMission.findMany({ where: { userId: uid, status: 'OPEN', rulesVersion: 'SK_1' } });
  for (const r of acik) await pozisyonuKapat(r.id, 100_000, new Date(), 'manual');
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  for (const u of [A, B, Y, G]) await hesapAc(u);
  const game = await prisma.game.create({
    data: { name: 'gskt', slug: 'gskt', description: 'terminal test', status: 'ACTIVE', icon: '', gameCode: 'GSKT' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'terminal test', imageUrl: '', status: 'ACTIVE' },
  });
  await goldVer(A, 10);
  await goldVer(B, 10);
  await goldVer(Y, 10);
  await dolarVer(A, 1_000);
  await dolarVer(B, 1_000);
  await dolarVer(G, 1_000);
  await bayrak(SK_KAPI_BAYRAGI, true);
  const k = generateKeyPairSync('ed25519');
  imzaAnahtariniKur(k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
  acikAnahtar.publicKey = imzaAnahtari()!.acikHam.toString('base64');
}, 60_000);

beforeEach(async () => {
  await bayrak(SK_TERMINAL_BAYRAGI, true);
  await tikSil();
});

// Klavye başına tek açık: bir testin açık bıraktığı pozisyon ötekini 409'a düşürmesin.
afterEach(async () => {
  for (const u of [A, B, Y, G]) await acikKapat(u);
});

it('açık anahtar ucu testin anahtarını verir (Verify ile aynı anahtar)', async () => {
  await bayrak(SK_TERMINAL_BAYRAGI, true);
  const r = await request(app).get('/sk/terminal/signing-key').set('Authorization', tok(A));
  expect(r.status).toBe(200);
  expect(r.body.publicKey).toBe(acikAnahtar.publicKey);
});

afterAll(async () => {
  if (redisClient.isOpen) await tikSil();
  imzaAnahtariniKur(undefined);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('T1 · kapalı doğar', () => {
  it('SK_TERMINAL_ENABLED kapalı → her uç 404, satır yazılmaz', async () => {
    await bayrak(SK_TERMINAL_BAYRAGI, false);
    await tikYaz('BTC', 100_000);
    const t = tok(A);
    const once = await prisma.activeMission.count();
    const cevaplar = await Promise.all([
      request(app).get('/sk/terminal/markets').set('Authorization', t),
      request(app).post('/sk/terminal/quote').set('Authorization', t).send({ marketId: 'BTC', side: 'long', margin: 10, mode: 'fun' }),
      ac(A, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: 'kapali-000001' }),
      request(app).get('/sk/terminal/positions').set('Authorization', t),
      request(app).get('/sk/terminal/trades').set('Authorization', t),
      request(app).get('/sk/terminal/flow').set('Authorization', t),
      request(app).get('/sk/terminal/board').set('Authorization', t),
      request(app).get('/sk/terminal/lanes').set('Authorization', t),
      request(app).get('/sk/terminal/token-card/BTC').set('Authorization', t),
    ]);
    expect(cevaplar.map((r) => r.status)).toEqual(Array(9).fill(404));
    expect(await prisma.activeMission.count()).toBe(once);
  });
});

describe('T2 · markets', () => {
  it('dört pazar, 10 bps; taze tik live, tik yok ya da 6 s eski offline', async () => {
    const simdi = Date.now();
    await tikYaz('BTC', 100_000, simdi - 1_000);
    await tikYaz('ETH', 3_000, simdi - 6_000);
    const r = await request(app).get('/sk/terminal/markets').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(r.body.map((m: any) => m.id)).toEqual(['BTC', 'ETH', 'SOL', 'JUP']);
    for (const m of r.body) {
      expect(anahtarlar(m)).toEqual(kume(IOS.pazar));
      expect(anahtarlar(m.feed)).toEqual(kume(IOS.feed));
      expect(m.openFeeBps).toBe(SK_UCRET_BPS);
      expect(m.closeFeeBps).toBe(SK_UCRET_BPS);
    }
    const [btc, eth, sol, jup] = r.body;
    expect(btc.feed.status).toBe('live');
    expect(btc.feed.price).toBe(100_000);
    expect(btc.feed.ageMs).toBeGreaterThanOrEqual(1_000);
    expect(btc.feed.ageMs).toBeLessThan(5_000);
    expect(eth.feed.status).toBe('offline'); // 6 s > TAZE_MS
    expect(eth.feed.price).toBe(3_000); // son görülen, yaşıyla
    expect(eth.feed.ageMs).toBeGreaterThanOrEqual(6_000);
    expect(sol.feed).toEqual({ status: 'offline', ageMs: null, price: null });
    expect(jup.feed).toEqual({ status: 'offline', ageMs: null, price: null });
  });
});

describe('T3 · quote', () => {
  it('K3 kaldıraç 1,0× · K1 batarya 1 gold · sayılar kuralın kendisi', async () => {
    await tikYaz('SOL', 150);
    const r = await request(app).post('/sk/terminal/quote').set('Authorization', tok(A)).send({ marketId: 'SOL', side: 'short', margin: 12.345, mode: 'fun' });
    expect(r.status).toBe(200);
    // X288 (KARAR 161 a): anahtar kümesine `exitSlippageUsd` eklendi (önceki küme bu alanı taşımıyordu).
    expect(anahtarlar(r.body)).toEqual(kume([...IOS.kotasyon, ...KOTASYON_EK, ...KOTASYON_X288_EK]));
    expect(anahtarlar(r.body.battery)).toEqual(kume(IOS.batarya));
    expect(r.body.leverage).toBe(1);
    // Kapanışın kuralı, şimdiki mark ve kotasyonun büyüklüğü: SOL 2 bp, SHORT ⇒ size × bp ÷ (1 − bp).
    expect(r.body.exitSlippageUsd).toBeCloseTo(cikisKaymasiTahminiUsd(MARKET_BY_ID.SOL, 'short', 12.35, 1, 150), 12);
    expect(r.body.exitSlippageUsd).toBeCloseTo(12.35 * 2e-4 / 0.9998, 12);
    expect(r.body.exitSlippageUsd).toBeGreaterThan(0);
    expect(r.body.battery).toEqual({ gold: 1, h2o: 0, networkFeeH2o: 0 });
    const q = quote(MARKET_BY_ID.SOL, 'short', 12.35, 1, 150); // teminat cent'e iner
    for (const k of Object.keys(q) as (keyof typeof q)[]) expect(r.body[k]).toBeCloseTo(q[k], 10);
  });

  it('K2 Ranked → 409 RANKED_NOT_OPEN (fiyat varken de)', async () => {
    await tikYaz('BTC', 100_000);
    const r = await request(app).post('/sk/terminal/quote').set('Authorization', tok(A)).send({ marketId: 'BTC', side: 'long', margin: 10, mode: 'ranked' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('RANKED_NOT_OPEN');
  });

  it('tik yoksa 409 PRICE_OFFLINE; biçim hatası 400', async () => {
    const r = await request(app).post('/sk/terminal/quote').set('Authorization', tok(A)).send({ marketId: 'JUP', side: 'long', margin: 10, mode: 'fun' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('PRICE_OFFLINE');
    const b = await request(app).post('/sk/terminal/quote').set('Authorization', tok(A)).send({ marketId: 'DOGE', side: 'long', margin: 10, mode: 'fun' });
    expect(b.status).toBe(400);
  });
});

describe('T4 · açılış', () => {

  it('201 PositionDTO · gold −1 · $ −teminat · satır SK_1 · kotasyon = açılış', async () => {
    await tikYaz('BTC', 100_000);
    const q = (await request(app).post('/sk/terminal/quote').set('Authorization', tok(A)).send({ marketId: 'BTC', side: 'long', margin: 20, mode: 'fun' })).body;
    const g0 = await gold(A);
    const p0 = await p1x(A);
    const r = await ac(A, { marketId: 'BTC', side: 'long', margin: 20, mode: 'fun', tp: 110_000, sl: 95_000, trailPct: 2, clientKey: 'acilis-a-0001' });
    expect(r.status).toBe(201);
    expect(anahtarlar(r.body)).toEqual(kume([...IOS.pozisyon, ...POZISYON_EK]));
    expect(anahtarlar(r.body.costsSoFar)).toEqual(kume(IOS.maliyetSimdiye));
    expect(r.body).toMatchObject({ marketId: 'BTC', side: 'long', mode: 'fun', rulesVersion: 'SK_1', leverage: 1, marginUsd: 20, tp: 110_000, sl: 95_000, trailPct: 2, status: 'OPEN' });
    expect(r.body.entryPrice).toBeCloseTo(q.entryPrice, 6);
    expect(r.body.sizeUsd).toBeCloseTo(q.size, 2);
    expect(r.body.collateralUsd).toBeCloseTo(q.collateral, 2);
    expect(r.body.liqPrice).toBeCloseTo(q.liqPrice, 4);
    expect(r.body.trailAnchor).toBeCloseTo(q.entryPrice, 6); // açılışta çapa = giriş
    expect(r.body.feeSnapshot).toEqual({ openFeeBps: 10, closeFeeBps: 10, borrowPctPerHour: 0.0012, slippageBps: 1, impactUsdPerBps: 2_500_000 });
    expect(await gold(A)).toBe(g0 - 1);
    expect(await p1x(A)).toBe(p0 - 2_000);

    const s = await prisma.activeMission.findUniqueOrThrow({ where: { id: r.body.id } });
    // M2 G3: `keyboardRef` → `SkKeyboard.id` FK; varsayılan yuva (`std-default`) klavye değildir → null.
    expect(s).toMatchObject({ rulesVersion: 'SK_1', source: 'SK_TERMINAL', skMode: 'FUN', keyboardRef: null, side: 'REINFORCE', fee: 0, status: 'OPEN' });
    const m = await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-pos-open:${r.body.id}` } });
    expect(m.kind).toBe('SK_POSITION_OPEN');
    expect(Number(m.deltaP1x)).toBe(-2_000);
  });

  it('aynı clientKey → 200 aynı satır, ikinci düşüm yok; başka anahtar → 409 POSITION_OPEN', async () => {
    await tikYaz('ETH', 3_000);
    const govde = { marketId: 'ETH', side: 'short', margin: 10, mode: 'fun', clientKey: 'acilis-a-0002' };
    const ilk = await ac(A, govde);
    expect(ilk.status).toBe(201);
    const g1 = await gold(A);
    const p1 = await p1x(A);
    const tekrar = await ac(A, govde);
    expect(tekrar.status).toBe(200);
    expect(tekrar.body.id).toBe(ilk.body.id);
    expect(await gold(A)).toBe(g1);
    expect(await p1x(A)).toBe(p1);
    const ikinci = await ac(A, { ...govde, clientKey: 'acilis-a-0003' });
    expect(ikinci.status).toBe(409);
    expect(ikinci.body.code).toBe('POSITION_OPEN');
    expect(await p1x(A)).toBe(p1);
  });

  it('eşzamanlı iki açılış (farklı anahtar) → biri 201, öbürü 409; tek düşüm', async () => {
    await tikYaz('BTC', 100_000);
    const p0 = await p1x(A);
    const [x, y] = await Promise.all([
      ac(A, { marketId: 'BTC', side: 'long', margin: 5, mode: 'fun', clientKey: 'yaris-a-00001' }),
      ac(A, { marketId: 'BTC', side: 'long', margin: 5, mode: 'fun', clientKey: 'yaris-a-00002' }),
    ]);
    expect([x.status, y.status].sort()).toEqual([201, 409]);
    expect(await p1x(A)).toBe(p0 - 500);
    expect(await prisma.activeMission.count({ where: { userId: A, status: 'OPEN', rulesVersion: 'SK_1' } })).toBe(1);
  });

  it('M2 geçişi: M2 öncesi açılmış `std-default` satırı varsayılan yuvayı tutar → ikinci açılış 409 POSITION_OPEN', async () => {
    // Dalga sırası: `sk-terminal` göçü dev DB'ye M2'den ÖNCE girer; arada açılan SK_1 satırları
    // `keyboardRef = 'std-default'` taşır (veri göçü yok). O satır, FK'yi atlayan eski yazma gibi kurulur.
    await tikYaz('BTC', 100_000);
    const eski = await ac(A, { marketId: 'BTC', side: 'long', margin: 5, mode: 'fun', clientKey: 'gecis-a-00001' });
    expect(eski.status).toBe(201);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      await tx.$executeRaw`UPDATE "ActiveMission" SET "keyboardRef" = 'std-default' WHERE id = ${eski.body.id}`;
    });
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: eski.body.id } })).keyboardRef).toBe('std-default');

    const p0 = await p1x(A);
    const g0 = await gold(A);
    const ikinci = await ac(A, { marketId: 'BTC', side: 'long', margin: 5, mode: 'fun', clientKey: 'gecis-a-00002' });
    expect([ikinci.status, ikinci.body.code]).toEqual([409, 'POSITION_OPEN']);
    expect(ikinci.body.details.positionId).toBe(eski.body.id);
    expect(await p1x(A)).toBe(p0);
    expect(await gold(A)).toBe(g0);
    expect(await prisma.activeMission.count({ where: { userId: A, status: 'OPEN', rulesVersion: 'SK_1' } })).toBe(1);

    // Eski satır kapanabilir (imza yazması aynı transaction'da ikinci güncelleme): ödeme olur,
    // `'std-default'` null'a yazılır — ikisi de varsayılan yuva; sonra yuva boşalır.
    const k = await kapat(A, eski.body.id);
    expect(k.status).toBe(200);
    expect(await p1x(A)).toBeGreaterThan(p0);
    const kapali = await prisma.activeMission.findUniqueOrThrow({ where: { id: eski.body.id } });
    expect([kapali.status, kapali.keyboardRef]).toEqual(['CLOSED', null]);
    const yeni = await ac(A, { marketId: 'BTC', side: 'long', margin: 5, mode: 'fun', clientKey: 'gecis-a-00003' });
    expect(yeni.status).toBe(201);
  });
});

describe('T5 · reddedilen açılışlar', () => {
  it('NO_FUNDS 402 — gold DÜŞMEZ, satır yok', async () => {
    await tikYaz('BTC', 100_000);
    const g0 = await gold(Y);
    const r = await ac(Y, { marketId: 'BTC', side: 'long', margin: 500, mode: 'fun', clientKey: 'yoksul-000001' });
    expect(r.status).toBe(402);
    expect(r.body.code).toBe('NO_FUNDS');
    expect(await gold(Y)).toBe(g0);
    expect(await prisma.activeMission.count({ where: { userId: Y } })).toBe(0);
  });

  it('NO_BATTERY 409 — para DÜŞMEZ', async () => {
    await tikYaz('BTC', 100_000);
    const p0 = await p1x(G);
    const r = await ac(G, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: 'goldsuz-00001' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('NO_BATTERY');
    expect(await p1x(G)).toBe(p0);
  });

  it('PRICE_OFFLINE — tik 6 s eski; Ranked 409', async () => {
    await tikYaz('BTC', 100_000, Date.now() - 6_000);
    const r = await ac(A, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: 'offline-00001' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('PRICE_OFFLINE');
    await tikYaz('BTC', 100_000);
    const k = await ac(A, { marketId: 'BTC', side: 'long', margin: 10, mode: 'ranked', clientKey: 'ranked-000001' });
    expect(k.body.code).toBe('RANKED_NOT_OPEN');
  });

  it.each([
    ['long', { tp: 99_000 }, 'tp'],
    ['long', { sl: 101_000 }, 'sl'],
    ['short', { tp: 101_000 }, 'tp'],
    ['short', { sl: 99_000 }, 'sl'],
    ['long', { trailPct: 0 }, 'trailPct'],
    ['short', { trailPct: 100 }, 'trailPct'],
  ])('TRIGGER_INVALID %s %j → field %s', async (side, t, field) => {
    await tikYaz('BTC', 100_000);
    const p0 = await p1x(A);
    const r = await ac(A, { marketId: 'BTC', side, margin: 10, mode: 'fun', ...t, clientKey: `tetik-${side}-${field}-${Object.values(t)[0]}` });
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('TRIGGER_INVALID');
    expect(r.body.details).toEqual({ field });
    expect(await p1x(A)).toBe(p0);
  });
});

describe('T6 · PATCH tetik', () => {
  it('trail ilk kez çapa = şimdiki tik · null kaldırır · 422 · offline 409', async () => {
    await tikYaz('SOL', 150);
    const acilis = await ac(A, { marketId: 'SOL', side: 'long', margin: 10, mode: 'fun', clientKey: 'patch-a-00001' });
    expect(acilis.status).toBe(201);
    const id = acilis.body.id;
    const yama = (b: object) => request(app).patch(`/sk/terminal/positions/${id}/triggers`).set('Authorization', tok(A)).send(b);

    await tikYaz('SOL', 155);
    const t1 = await yama({ trailPct: 3, tp: 170 });
    expect(t1.status).toBe(200);
    expect(t1.body.trailPct).toBe(3);
    expect(t1.body.trailAnchor).toBe(155);
    expect(t1.body.tp).toBe(170);

    await tikYaz('SOL', 160);
    const t2 = await yama({ trailPct: 4 }); // yüzde değişti, çapa DURUR
    expect(t2.body.trailAnchor).toBe(155);

    const t3 = await yama({ tp: null, trailPct: null });
    expect(t3.body.tp).toBeNull();
    expect(t3.body.trailPct).toBeNull();
    expect(t3.body.trailAnchor).toBeNull();

    const bozuk = await yama({ sl: 161 });
    expect(bozuk.status).toBe(422);
    expect(bozuk.body.details).toEqual({ field: 'sl' });

    await tikSil();
    const off = await yama({ sl: 140 });
    expect(off.status).toBe(409);
    expect(off.body.code).toBe('PRICE_OFFLINE');

    const bos = await yama({});
    expect(bos.status).toBe(400);
    await acikKapat(A);
  });
});

describe('T7 · manuel kapanış + imza', () => {
  it('ödeme bakiyeye · karne anahtarları · imza DTO sayılarından doğrulanır · tekrar 200, tek ödeme', async () => {
    await tikYaz('JUP', 0.3341);
    const acilis = await ac(A, { marketId: 'JUP', side: 'long', margin: 25, mode: 'fun', clientKey: 'kapanis-a-001' });
    expect(acilis.status).toBe(201);
    const id = acilis.body.id;

    await tikSil();
    const off = await kapat(A, id);
    expect(off.status).toBe(409);
    expect(off.body.code).toBe('PRICE_OFFLINE');
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id } })).status).toBe('OPEN');

    await tikYaz('JUP', 0.3412);
    const p0 = await p1x(A);
    const r = await kapat(A, id);
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual(kume([...IOS.kapanis, ...KAPANIS_EK]));
    expect(anahtarlar(r.body.costs)).toEqual(kume(IOS.maliyet));
    expect(r.body).toMatchObject({ id, marketId: 'JUP', side: 'long', mode: 'fun', reason: 'manual', marginUsd: 25, signatureVersion: 'v2-ed25519', atr15m: null });
    expect(r.body.pnlNetUsd).toBeCloseTo(r.body.payoutUsd - 25, 10);
    // X263 (KARAR 160 b): brüt artık yuvarlanmış netten (net + maliyet) TÜREMİYOR, fiyatlardan
    // (mark → mark) kurulur; yuvarlamayı net taşır (ödeme cent'e aşağı) ⇒ fark [0, 1 cent).
    const brutFarki = r.body.gross - r.body.costs.total - r.body.pnlNetUsd;
    expect(brutFarki).toBeGreaterThanOrEqual(-1e-6);
    expect(brutFarki).toBeLessThan(0.01);
    expect(r.body.costs.close).toBeGreaterThan(0);
    expect(r.body.costs.borrow).toBeGreaterThanOrEqual(0);
    expect(Math.round(r.body.payoutUsd * 100)).toBe(r.body.payoutUsd * 100); // tamsayı cent
    expect(await p1x(A)).toBe(p0 + Math.round(r.body.payoutUsd * 100));

    // İstemcinin doğrulaması: DTO sayılarından kanon → imza ✓; bir sayı bozulunca ✗.
    const t = dtodanKayit(r.body);
    expect(kaydiDogrula(t, r.body.signature, acikAnahtar.publicKey)).toBe(true);
    expect(kaydiDogrula({ ...t, pnlNet: t.pnlNet + 0.01 }, r.body.signature, acikAnahtar.publicKey)).toBe(false);
    expect(kaydiDogrula({ ...t, costs: { ...t.costs, total: t.costs.total + 1e-8 } }, r.body.signature, acikAnahtar.publicKey)).toBe(false);

    const p1 = await p1x(A);
    const tekrar = await kapat(A, id);
    expect(tekrar.status).toBe(200);
    expect(tekrar.body).toEqual(r.body);
    expect(await p1x(A)).toBe(p1);
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-pos-close:${id}` } })).toBe(1);
  });

  it('başkasının pozisyonu 404', async () => {
    await tikYaz('BTC', 100_000);
    const acilis = await ac(B, { marketId: 'BTC', side: 'short', margin: 10, mode: 'fun', clientKey: 'baskasi-b-001' });
    const r = await kapat(A, acilis.body.id);
    expect(r.status).toBe(404);
    await acikKapat(B);
  });
});

describe('T8 · gözcü yolu (pozisyonuKapat)', () => {
  it('SL kapanışı → manuel 409 POSITION_STATE_CHANGED; yarışta tek ödeme', async () => {
    await tikYaz('BTC', 100_000);
    const acilis = await ac(A, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', sl: 99_000, clientKey: 'gozcu-a-00001' });
    const id = acilis.body.id;
    const p0 = await p1x(A);
    const [x, y] = await Promise.all([
      pozisyonuKapat(id, 98_900, new Date(), 'stop-loss'),
      pozisyonuKapat(id, 98_900, new Date(), 'stop-loss'),
    ]);
    expect([x, y].filter(Boolean)).toHaveLength(1);
    const s = await prisma.activeMission.findUniqueOrThrow({ where: { id } });
    expect(s.closeReason).toBe('STOP_LOSS');
    expect(await p1x(A)).toBe(p0 + Number(s.payoutP1x));
    const r = await kapat(A, id);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('POSITION_STATE_CHANGED');
    const sayfa = await islemler(A, undefined, 50);
    expect(sayfa.items.find((i) => i.id === id)?.reason).toBe('stop-loss');
  });

  it('likidasyon: payout 0, costs.close görünür, net −teminat', async () => {
    await tikYaz('SOL', 150);
    const acilis = await ac(A, { marketId: 'SOL', side: 'short', margin: 10, mode: 'fun', clientKey: 'likit-a-00001' });
    const p0 = await p1x(A);
    const s = await pozisyonuKapat(acilis.body.id, 300, new Date(), 'liquidation');
    expect(s).not.toBeNull();
    const d = (await islemler(A, undefined, 50)).items.find((i) => i.id === acilis.body.id)!;
    expect(d.reason).toBe('liquidation');
    expect(d.payoutUsd).toBe(0);
    expect(d.pnlNetUsd).toBe(-10);
    expect(d.costs.close).toBeGreaterThan(0);
    expect(await p1x(A)).toBe(p0);
    expect(kaydiDogrula(dtodanKayit(d), d.signature as string, acikAnahtar.publicKey)).toBe(true);
  });
});

describe('T9 · K4 anahtar yokken kapanış', () => {
  it('kapanış + ödeme olur; signature/keyId/version üçü null', async () => {
    await tikYaz('ETH', 3_000);
    const acilis = await ac(B, { marketId: 'ETH', side: 'long', margin: 10, mode: 'fun', clientKey: 'k4-b-0000001' });
    imzaAnahtariniKur(null);
    try {
      const p0 = await p1x(B);
      const r = await kapat(B, acilis.body.id);
      expect(r.status).toBe(200);
      expect(r.body.signature).toBeNull();
      expect(r.body.signatureKeyId).toBeNull();
      expect(r.body.signatureVersion).toBeNull();
      expect(anahtarlar(r.body)).toEqual(kume([...IOS.kapanis, ...KAPANIS_EK])); // alanlar gövdede, null
      expect(await p1x(B)).toBe(p0 + Math.round(r.body.payoutUsd * 100));
    } finally {
      const k = generateKeyPairSync('ed25519');
      imzaAnahtariniKur(k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
      acikAnahtar.publicKey = imzaAnahtari()!.acikHam.toString('base64');
    }
  });
});

describe('T10 · kayıt, akış, tahta, kulvar, token, tek liste', () => {
  it('trades sayfalama + monthCostsUsd = bu UTC ayın maliyet toplamı', async () => {
    const hepsi = await request(app).get('/sk/terminal/trades?limit=50').set('Authorization', tok(A));
    expect(hepsi.status).toBe(200);
    expect(anahtarlar(hepsi.body)).toEqual(kume(IOS.sayfa));
    const n = hepsi.body.items.length;
    expect(n).toBeGreaterThanOrEqual(3);
    const toplam = hepsi.body.items.reduce((s: number, i: any) => s + i.costs.total, 0);
    expect(hepsi.body.monthCostsUsd).toBeCloseTo(toplam, 1);

    const s1 = await request(app).get('/sk/terminal/trades?limit=2').set('Authorization', tok(A));
    expect(s1.body.items).toHaveLength(2);
    expect(s1.body.next).toBe(s1.body.items[1].id);
    const s2 = await request(app).get(`/sk/terminal/trades?limit=50&cursor=${s1.body.next}`).set('Authorization', tok(A));
    expect(s2.body.items.map((i: any) => i.id)).toEqual(hepsi.body.items.slice(2).map((i: any) => i.id));
    expect(s2.body.next).toBeNull();
    expect((await request(app).get('/sk/terminal/trades?limit=51').set('Authorization', tok(A))).status).toBe(400);

    // Ay sınırı: gelecek ayın ilk günü bu ayın maliyetini saymaz.
    const d = new Date();
    const gelecekAy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 0, 0, 1));
    expect((await islemler(A, undefined, 50, gelecekAy)).monthCostsUsd).toBe(0);
  });

  it('flow: büyük pozisyon yok → boş; liq10m likidasyonların gerçek boyutu', async () => {
    const r = await request(app).get('/sk/terminal/flow').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual(kume(IOS.akis));
    expect(anahtarlar(r.body.liq10m)).toEqual(kume(IOS.liq));
    expect(r.body.items).toEqual([]); // hiçbir açılış 1.000.000 $ değil
    expect(r.body.liq10m.shorts).toBe(10); // T8'deki SOL short likidasyonu (10 $ × 1,0×)
    expect(r.body.liq10m.longs).toBe(0);
    const sonra = await akis(new Date(Date.now() + 11 * 60_000));
    expect(sonra.liq10m).toEqual({ longs: 0, shorts: 0 });
  });

  it('board: yalnız gerçek oyuncular, me; lanes: null + sonraki 00:00 UTC', async () => {
    const r = await request(app).get('/sk/terminal/board').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual(kume(IOS.tahta));
    expect(r.body.players).toBe(2); // A ve B işlem kapattı; Y ve G kapatmadı
    for (const s of r.body.rows) expect(anahtarlar(s)).toEqual(kume([...IOS.tahtaSatiri, ...TAHTA_SATIRI_EK]));
    expect(r.body.me.id).toBe(A);
    expect(r.body.rows.map((x: any) => x.rank)).toEqual([1, 2]);
    expect((await tahta(Y)).me).toBeNull();

    const l = await request(app).get('/sk/terminal/lanes').set('Authorization', tok(A));
    expect(anahtarlar(l.body)).toEqual(kume(IOS.kulvar));
    expect(l.body.tradePnlAvg).toBeNull();
    expect(l.body.accountPct).toBeNull();
    const now = new Date('2026-09-27T18:30:00Z');
    expect((await kulvar(A, now)).cutoffAt).toBe('2026-09-28T00:00:00.000Z');
  });

  it('lanes · sk-craft-kulvar: Ranked kapanışları kesimin Craft ölçüsüyle AYNI kuraldan (craftOlculeri); maç satırı girmez', async () => {
    const kapanis = async (marginUsd: number, payoutUsd: number, matchId: string | null = null) =>
      prisma.activeMission.create({
        data: {
          userId: Y, symbol: 'ETH', side: 'REINFORCE', powerMultiplier: 1, deploymentIndex: '100000',
          energyP1x: String(marginUsd * 100), baseEnergy: String(marginUsd * 100), status: 'CLOSED',
          closedAt: new Date(Date.now() - 30_000), openedAt: new Date(Date.now() - 90_000),
          rulesVersion: 'SK_1', skMode: 'RANKED', payoutP1x: String(payoutUsd * 100), matchId,
        },
      });
    await kapanis(100, 110); // +10 %
    await kapanis(300, 306); // +2 % — teminatlar eşit değil: tradeAvg 6 ≠ account 4
    await kapanis(100, 300, 'mac-fikstur'); // maç → arena tahtası, kulvara girmez
    const beklenen = craftOlculeri([{ userId: Y, marginUsd: 100, payoutUsd: 110 }, { userId: Y, marginUsd: 300, payoutUsd: 306 }])[0]!;
    const l = await request(app).get('/sk/terminal/lanes').set('Authorization', tok(Y));
    expect(anahtarlar(l.body)).toEqual(kume(IOS.kulvar));
    expect(l.body.tradePnlAvg).toBe(beklenen.tradeAvg);
    expect(l.body.accountPct).toBe(beklenen.account);
    expect(l.body.tradePnlAvg).toBeCloseTo(6, 9);
    expect(l.body.accountPct).toBeCloseTo(4, 9);
    // Fun tahtası Ranked satırını görmez
    expect((await tahta(Y)).me).toBeNull();
  });

  it('token-card 503 SOURCE_OFFLINE', async () => {
    const r = await request(app).get('/sk/terminal/token-card/BTC').set('Authorization', tok(A));
    expect(r.status).toBe(503);
    expect(r.body.code).toBe('SOURCE_OFFLINE');
  });

  it('GET /positions tek liste: SK_1 + CH_13 (rulesVersion; CH_13 SK alanları null)', async () => {
    await tikYaz('BTC', 100_000);
    const acilis = await ac(B, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: 'liste-b-00001' });
    const eski = await prisma.activeMission.create({
      data: { userId: B, symbol: 'BTC', side: 'ATTACK', powerMultiplier: 3, deploymentIndex: '95000', energyP1x: '3000', baseEnergy: '1000' },
    });
    const r = await request(app).get('/sk/terminal/positions').set('Authorization', tok(B));
    expect(r.status).toBe(200);
    const sk = r.body.open.find((p: any) => p.id === acilis.body.id);
    const ch = r.body.open.find((p: any) => p.id === eski.id);
    expect(anahtarlar(sk)).toEqual(kume([...IOS.pozisyon, ...POZISYON_EK]));
    expect(anahtarlar(ch)).toEqual(kume([...IOS.pozisyon, ...POZISYON_EK]));
    expect(ch).toMatchObject({ rulesVersion: 'CH_13', mode: 'classic', side: 'short', leverage: 3, marginUsd: 10, sizeUsd: 30, entryPrice: 95_000, collateralUsd: null, feeSnapshot: null, costsSoFar: null, liqPrice: null });
    await prisma.activeMission.delete({ where: { id: eski.id } });
    await acikKapat(B);
  });

  it('hesap yoksa 409 ACCOUNT_REQUIRED', async () => {
    const r = await request(app).get('/sk/terminal/positions').set('Authorization', tok('sk_terminal_yok_000000000001'));
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('ACCOUNT_REQUIRED');
  });
});

describe('T11 · saf kurallar (K1 · K3 · tetik · kayıt)', () => {
  it('K1 batarya: kesir AŞAĞI, en az 1; H2O yok · K3 Fun kaldıracı 1,0×', () => {
    expect(FUN_KALDIRACI).toBe(1);
    expect(funBataryasi(1).gold).toBe(1);
    expect(funBataryasi(1.3).gold).toBe(1);
    expect(funBataryasi(1.9).gold).toBe(1);
    expect(funBataryasi(2).gold).toBe(2);
    expect(funBataryasi(5).gold).toBe(5);
    expect(funBataryasi(10.1).gold).toBe(10);
    expect(funBataryasi(0.5).gold).toBe(1);
    expect(funBataryasi(3)).toEqual({ gold: 3, h2o: 0, networkFeeH2o: 0 });
  });

  it('tetik: dört yön + trail sınırları; geçerliler null', () => {
    expect(tetikSorunu('long', 100, 101, 99, 5)).toBeNull();
    expect(tetikSorunu('short', 100, 99, 101, 5)).toBeNull();
    expect(tetikSorunu('long', 100, 100, null, null)).toBe('tp'); // eşit de geçersiz
    expect(tetikSorunu('short', 100, null, 100, null)).toBe('sl');
    expect(tetikSorunu('long', 100, -1, null, null)).toBe('tp');
    expect(tetikSorunu('long', 100, null, null, 99.99)).toBeNull();
    expect(tetikSorunu('long', 100, null, null, -1)).toBe('trailPct');
  });

  it('kayıt: pnlNet = ödeme − teminat (cent), total 8 ondalık, waived false', () => {
    const t = imzaliKayit({
      id: 'x', marketId: 'BTC', side: 'long', leverage: 1, margin: 10, size: 10, entryPrice: 100.01, exitPrice: 101,
      openedAt: 0, closedAt: 1, reason: 'manual', mode: 'play', payout: 10.07,
      costs: { open: 0.01, impact: 0.00000004, slippage: 0.000123456789, borrow: 0, close: 0.0101 },
    });
    expect(t.pnlNet).toBe(0.07);
    expect(t.costs.total).toBe(0.02022350);
    expect(t.waived).toBe(false);
    expect(t.pnlPct).toBeCloseTo(0.7, 12);
  });
});

describe('PJ · kesin Json (sk-prisma-kesin): feeSnapshot', () => {
  // DENETIM-PRISMA-JSON-2026-10-02 › C: feeSnapshot kapanış PnL'ine ve imzasına girer.
  // Pazar parametresi 17 hane gerektirirse Prisma Json yazımı onu kırpardı.
  it('17 haneli pazar parametresi → satır metni birebir, Prisma okuması ve DTO aynı', async () => {
    const U = 'sk_terminal_player_pj_000001';
    await hesapAc(U);
    await goldVer(U, 5);
    await tikYaz('BTC', 100_000);
    const m = MARKET_BY_ID.BTC as { borrowPctPerHour: number };
    const eski = m.borrowPctPerHour;
    let v = eski;
    for (let k = 1; !kirpilir(v); k++) v = eski * (1 + k * Number.EPSILON);
    m.borrowPctPerHour = v;
    try {
      const r = await ac(U, { marketId: 'BTC', side: 'long', margin: 5, mode: 'fun', clientKey: 'pj-fee-00001' });
      expect(r.status).toBe(201);
      const ham = (await hamJsonlar('ActiveMission', 'feeSnapshot')).find((x) => x.id === r.body.id)!;
      expect((ham.deger as { borrowPctPerHour: number }).borrowPctPerHour).toBe(v);
      const satir = await prisma.activeMission.findUniqueOrThrow({ where: { id: r.body.id } });
      expect((satir.feeSnapshot as { borrowPctPerHour: number }).borrowPctPerHour).toBe(v);
      expect(r.body.feeSnapshot.borrowPctPerHour).toBe(v);
      expect(Number(v.toPrecision(16))).not.toBe(v); // duyarlılık: Prisma yolu başka sayı yazardı
    } finally {
      m.borrowPctPerHour = eski;
      await acikKapat(U);
    }
  });
});
