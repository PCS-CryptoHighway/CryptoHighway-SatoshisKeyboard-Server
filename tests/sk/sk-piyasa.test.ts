/**
 * `/sk/launch/*` + `/sk/manip/*` — gerçek oyuncu token piyasası (M3-C · S4-C, 2026-09-28)
 *
 * Sözleşme: `M3-MIMARI-NOTU.md` §4.1 sk-piyasa · §5.4–5.5 · §9 D4–D5; DTO
 * tablosu `DURUM.md` (I4-B okur). Anahtar kümeleri BİREBİR ölçülür.
 *
 * ═══ L · LAUNCHPAD ═══════════════════════════════════════════════════════
 *  L1  KAPALI DOĞAR: iki bayrak kapalıyken uçlar 404; satır yok.
 *  L2  BOŞ HÂL: kimse token çıkarmadıysa feed `[]`, instruments `[]`.
 *  L3  LANSMAN: 20 gold + dev alımı tek transaction; seq 0 dev işlemi; feed'de
 *      mine/holders; ticker alınmış 409, ayrılmış/bozuk ticker 400, NO_GOLD,
 *      NO_FUNDS (gold düşmez).
 *  L4  ALIM/SATIŞ: $ düşer/yatar (100 P1X = 1 $), çanta, holders, gerçekleşen
 *      'sale', NO_TOKENS.
 *  L5  REPLAY: DB sırasından oynatılan eğri = satırdaki eğri; Redis akışı
 *      silinince GET onarır ve aynı mumlar/eğri döner (yeniden başlatma).
 *  L6  RUG gerçek olay: kurucunun satışı fiyatı ≥ 1/5 düşürdü → kind 'rug',
 *      RUGGED; alıcının çantası DOKUNULMAMIŞ (PANIC_SHARE yok).
 *  L7  KURUCU ÜCRETİ: birikir, günde bir alınır (ALREADY_CLAIMED_TODAY),
 *      kurucu değilse 403.
 *  L8  EXPIRED: 6 saat işlemsiz → alım 409 LAUNCH_EXPIRED, satış açık, feed
 *      'expired', enstrüman listesinde yok.
 *  L9  ŞERİT ANONİM: tape/whales satırlarında kimlik alanı YOK.
 *  L10 MEZUNİYET: $60.000 toplanınca GRADUATED, fiyat sıçramaz.
 * ═══ M · MANIPULATION ════════════════════════════════════════════════════
 *  M1  BOŞ DEFTER dürüst: bids/asks `[]`, empty:true, whales `[]`.
 *  M2  BUY limit rezerv eder (yukarı yuvarlı), iptal iade eder.
 *  M3  EŞLEŞME maker fiyatından: satıcıya $, alıcıya token, kalan OPEN, rezerv
 *      düşer, tape'te tek satır, etki kaydı, satıcıya 'sale'.
 *  M4  KENDİ EMRİYLE eşleşmez.
 *  M5  POZİSYON long 1×: gold −1, $ −teminat, tek açık (POSITION_OPEN),
 *      short → SHORT_NOT_AVAILABLE, kapanış → $ geri, 'position' kaydı.
 *  M6  LİKİDASYON gerçek: kurucunun çöküşü eğriyi %90+ düşürür → açık long
 *      aynı transaction'da LIQUIDATED, 'liquidation' kaydı, kalan iade.
 *  M7  BALİNA + BOARD: pencerenin en büyük gerçek işlemleri (anonim); board
 *      gerçek kullanıcı adları ve günün gerçekleşen kârı.
 *  M8  BAYRAKLAR BAĞIMSIZ: LAUNCH kapalı/MANIP açık → /launch 404, /manip 200.
 *
 * ⚠ Redis: yalnız `sk:token:<bu testin lansmanları>` anahtarları; sonda silinir.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_LAUNCH_BAYRAGI, SK_MANIP_BAYRAGI } from '../../src/features/sk-piyasa/piyasa.route';
import { AKIS_ANAHTARI, LANSMAN_UCRETI_GOLD, egri, egriyiOynat, feed, islemYap, lansmanYap } from '../../src/features/sk-piyasa/piyasa.service';
import { enstrumanlar } from '../../src/features/sk-piyasa/manip.service';
import { ACTIVE_MS, RUG_DROP } from '../../src/features/sk-piyasa/launchpad.rules';
import { CURVE } from '../../src/features/sk-piyasa/bonding-curve.rules';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const P1X = 100; // h.34: 100 P1X = 1 $

/** Sözleşme tablosu (DURUM.md › S4-C) — anahtar kümeleri birebir. */
const SOZLESME = {
  kart: ['id', 'ticker', 'name', 'glyph', 'mine', 'status', 'launchedAt', 'lastTradeAt', 'priceUsd', 'marketCapUsd', 'graduation', 'change5m', 'holders', 'volumeUsd', 'antiSniper', 'vestPct', 'trades'],
  detayEk: ['creatorIsYou', 'curve', 'candles', 'tape', 'rug', 'graduatedAt', 'expiredAt', 'bag', 'creatorFees', 'replay'],
  islem201: ['tradeId', 'seq', 'side', 'kind', 'tokens', 'quoteUsd', 'feeUsd', 'priceBefore', 'priceAfter', 'rug', 'status'],
  tapeSatiri: ['seq', 'at', 'side', 'kind', 'quoteUsd', 'tokens', 'price', 'mine'],
  enstruman: ['id', 'ticker', 'name', 'glyph', 'status', 'priceUsd', 'marketCapUsd', 'change1h', 'volumeUsd', 'openOrders', 'bestBid', 'bestAsk', 'emptyBook', 'myOpenOrders', 'myPosition'],
  defter: ['instrument', 'ticker', 'bids', 'asks', 'curvePriceUsd', 'bestBid', 'bestAsk', 'spread', 'empty', 'openOrders'],
  emir: ['id', 'instrument', 'side', 'price', 'size', 'filled', 'remaining', 'status', 'reservedUsd', 'createdAt'],
  pozisyon: ['id', 'instrument', 'side', 'marginUsd', 'leverage', 'qty', 'entry', 'liq', 'gold', 'status', 'openedAt', 'closedAt', 'closePrice', 'pnlUsd', 'markPrice', 'unrealizedUsd', 'keyboard', 'closeReason'],
  balina: ['at', 'kind', 'sizeUsd', 'priceBefore', 'priceAfter', 'movePct'],
  boardSatiri: ['rank', 'username', 'pnlUsd', 'trades'],
} as const;

const A = 'sk_piyasa_creator_a_000000001'; // kurucu
const B = 'sk_piyasa_buyer_b_00000000001'; // alıcı
const C = 'sk_piyasa_nogold_c_0000000001'; // gold'suz
const D = 'sk_piyasa_nofunds_d_000000001'; // gold var, $ yok
const E = 'sk_piyasa_whale_e_00000000001'; // büyük cüzdan (mezuniyet, likidasyon)

const anahtarlar = (o: object) => Object.keys(o).sort();
const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const lansmanlar: string[] = [];

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* soft */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(id); // MAIN 3.000 P1X = 30 $
}
async function goldVer(uid: string, n: number) {
  await prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
}
async function dolarVer(uid: string, usd: number, anahtar: string) {
  await applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * P1X, idempotencyKey: `test:sk-piyasa:${process.pid}:${anahtar}`, pool: 'MAIN' });
}
async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}
async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}
async function sayim(tablo: string, kosul = ''): Promise<number> {
  const r = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*)::bigint AS n FROM "${tablo}" ${kosul}`);
  return Number(r[0].n);
}
async function lansmanAc(uid: string, ticker: string, devBuy = 1000, ek: Record<string, unknown> = {}) {
  const res = await request(app).post('/sk/launch').set('Authorization', tok(uid)).send({ name: `${ticker} coin`, ticker, devBuy, ...ek });
  expect(res.status).toBe(201);
  lansmanlar.push(res.body.id);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return res.body as any;
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  for (const id of [A, B, C, D, E]) await hesapAc(id);
  const game = await prisma.game.create({ data: { name: 'gskp', slug: 'gskp', description: 'piyasa test', status: 'ACTIVE', icon: '', gameCode: 'GSKP' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'piyasa test', imageUrl: '', status: 'ACTIVE' } });
  await goldVer(A, 100);
  await goldVer(B, 100);
  await goldVer(D, 25);
  await goldVer(E, 100);
  await dolarVer(A, 20_000, 'a');
  await dolarVer(B, 20_000, 'b');
  await dolarVer(E, 300_000, 'e');
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    for (const id of lansmanlar) await redisClient.del(AKIS_ANAHTARI(id));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

// ═══ L ══════════════════════════════════════════════════════════════════════

describe('L · launchpad', () => {
  it('L1 · kapalı doğar: iki bayrak kapalı → 404; satır yok', async () => {
    await bayrak(SK_LAUNCH_BAYRAGI, false);
    await bayrak(SK_MANIP_BAYRAGI, false);
    expect((await request(app).get('/sk/launch/feed').set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).post('/sk/launch').set('Authorization', tok(A)).send({ name: 'x', ticker: 'XXX' })).status).toBe(404);
    expect((await request(app).get('/sk/manip/instruments').set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).get('/sk/manip/board').set('Authorization', tok(A))).status).toBe(404);
    expect(await sayim('SkTokenLaunch')).toBe(0);
    await bayrak(SK_LAUNCH_BAYRAGI, true);
    await bayrak(SK_MANIP_BAYRAGI, true);
  });

  it('L2 · boş hâl dürüst: kimse token çıkarmadı → feed [] · instruments []', async () => {
    const f = await request(app).get('/sk/launch/feed').set('Authorization', tok(A));
    expect(f.status).toBe(200);
    expect(f.body).toEqual({ windowMs: 90 * 60_000, launches: [] });
    const i = await request(app).get('/sk/manip/instruments').set('Authorization', tok(A));
    expect(i.body).toEqual({ instruments: [] });
    const b = await request(app).get('/sk/manip/board').set('Authorization', tok(A));
    expect(b.body.rows).toEqual([]);
    expect(b.body.me).toBeNull();
  });

  it('L3 · lansman: 20 gold + dev alımı tek transaction; seq 0; feed mine/holders; ticker kuralları; NO_GOLD; NO_FUNDS gold düşürmez', async () => {
    const goldOnce = await gold(A);
    const p1xOnce = await p1x(A);
    const l = await lansmanAc(A, 'HASH', 1000, { antiSniper: false, vestPct: 0 });
    expect(await gold(A)).toBe(goldOnce - LANSMAN_UCRETI_GOLD);
    expect(await p1x(A)).toBe(p1xOnce - 1000 * P1X);
    expect(anahtarlar(l)).toEqual([...SOZLESME.kart, ...SOZLESME.detayEk].sort());
    expect(l.creatorIsYou).toBe(true);
    expect(l.status).toBe('new');
    expect(l.tape).toHaveLength(1);
    expect(l.tape[0].seq).toBe(0);
    expect(l.tape[0].kind).toBe('dev');
    expect(l.bag.devAmount).toBeGreaterThan(0);
    expect(l.bag.amount).toBeCloseTo(l.bag.devAmount);
    expect(l.creatorFees.unpaidUsd).toBeCloseTo((1000 * CURVE.feeBps) / 10_000 / 2, 2);
    const f = await request(app).get('/sk/launch/feed').set('Authorization', tok(B));
    expect(f.body.launches).toHaveLength(1);
    expect(anahtarlar(f.body.launches[0])).toEqual([...SOZLESME.kart].sort());
    expect(f.body.launches[0].mine).toBe(false);
    expect(f.body.launches[0].holders).toBe(1);
    // ticker alınmış / ayrılmış / bozuk
    expect((await request(app).post('/sk/launch').set('Authorization', tok(B)).send({ name: 'dup', ticker: 'hash' })).body.code).toBe('TICKER_TAKEN');
    expect((await request(app).post('/sk/launch').set('Authorization', tok(B)).send({ name: 'r', ticker: 'BTC' })).body.code).toBe('TICKER_INVALID');
    expect((await request(app).post('/sk/launch').set('Authorization', tok(B)).send({ name: 'r', ticker: '1AB' })).body.code).toBe('TICKER_INVALID');
    expect((await request(app).post('/sk/launch').set('Authorization', tok(B)).send({ name: 'r', ticker: 'OKAY', devBuy: 7 })).status).toBe(400);
    // NO_GOLD
    const c = await request(app).post('/sk/launch').set('Authorization', tok(C)).send({ name: 'c', ticker: 'CCC' });
    expect(c.status).toBe(409);
    expect(c.body.code).toBe('NO_GOLD');
    // NO_FUNDS: gold var, 5000 $ yok → gold DÜŞMEZ
    const dGold = await gold(D);
    const d = await request(app).post('/sk/launch').set('Authorization', tok(D)).send({ name: 'd', ticker: 'DDD', devBuy: 5000 });
    expect(d.status).toBe(409);
    expect(d.body.code).toBe('NO_FUNDS');
    expect(await gold(D)).toBe(dGold);
    expect(await sayim('SkTokenLaunch')).toBe(1);
  });

  it('L4 · alım/satış: $ düşer/yatar, çanta, holders, gerçekleşen sale, NO_TOKENS', async () => {
    const id = lansmanlar[0]!;
    const once = await p1x(B);
    const al = await request(app).post(`/sk/launch/${id}/trade`).set('Authorization', tok(B)).send({ side: 'buy', amount: 500 });
    expect(al.status).toBe(201);
    expect(anahtarlar(al.body)).toEqual([...SOZLESME.islem201].sort());
    expect(al.body.seq).toBe(1);
    expect(al.body.tokens).toBeGreaterThan(0);
    expect(al.body.priceAfter).toBeGreaterThan(al.body.priceBefore);
    expect(await p1x(B)).toBe(once - 500 * P1X);
    // kurucu payı: ücretin YARISI (Studio creatorShare 0,5) — %1 × $500 = $5 → $2,50 = 250 P1X birikir
    const satir = await prisma.skTokenLaunch.findUniqueOrThrow({ where: { id } });
    const devPayi = Math.floor(((1000 * CURVE.feeBps) / 10_000) * CURVE.creatorShare * P1X);
    expect(satir.creatorFeeUnpaidP1x).toBe(devPayi + Math.floor(((500 * CURVE.feeBps) / 10_000) * 0.5 * P1X));
    expect(Math.round(al.body.feeUsd * P1X)).toBe(500 * P1X * CURVE.feeBps / 10_000);
    const d = await request(app).get(`/sk/launch/${id}`).set('Authorization', tok(B));
    expect(d.body.holders).toBe(2);
    expect(d.body.bag.amount).toBeCloseTo(al.body.tokens);
    expect(d.body.bag.costUsd).toBe(500);
    expect(d.body.creatorIsYou).toBe(false);
    expect(d.body.creatorFees).toBeNull();
    // fazla satış
    const fazla = await request(app).post(`/sk/launch/${id}/trade`).set('Authorization', tok(B)).send({ side: 'sell', amount: al.body.tokens * 2 });
    expect(fazla.body.code).toBe('NO_TOKENS');
    // yarısını sat
    const yari = al.body.tokens / 2;
    const sat = await request(app).post(`/sk/launch/${id}/trade`).set('Authorization', tok(B)).send({ side: 'sell', amount: yari });
    expect(sat.status).toBe(201);
    expect(sat.body.quoteUsd).toBeGreaterThan(0);
    expect(await p1x(B)).toBe(once - 500 * P1X + Math.round(sat.body.quoteUsd * P1X));
    const r = await prisma.skManipRealized.findMany({ where: { instrument: id, userId: B } });
    expect(r).toHaveLength(1);
    expect(r[0]!.kind).toBe('sale');
    expect(r[0]!.pnlP1x).toBe(Math.round(sat.body.quoteUsd * P1X) - 250 * P1X);
    // Çanta aynı kalemi biriktirir (SkTokenBag.realizedP1x = satış kayıtlarının toplamı).
    const cantaB = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: id, userId: B } } });
    expect(cantaB.realizedP1x).toBe(r[0]!.pnlP1x);
  });

  it('L5 · replay: DB sırası = satır; Redis akışı silinince onarılır, eğri ve mumlar aynı', async () => {
    const id = lansmanlar[0]!;
    const r = await prisma.skTokenLaunch.findUniqueOrThrow({ where: { id } });
    const islemler = await prisma.skTokenTrade.findMany({ where: { launchId: id }, orderBy: { seq: 'asc' } });
    expect(islemler.map((t) => t.seq)).toEqual([0, 1, 2]);
    const oynatma = egriyiOynat(r, islemler);
    expect(oynatma.curve.quote).toBeCloseTo(egri(r).quote, 6);
    expect(oynatma.curve.tokens).toBeCloseTo(egri(r).tokens, 3);
    expect(oynatma.curve.raised).toBeCloseTo(egri(r).raised, 6);
    const once = await request(app).get(`/sk/launch/${id}`).set('Authorization', tok(A));
    expect(once.body.replay).toEqual({ dbTrades: 3, streamLength: 3 });
    // "yeniden başlatma": sıcak kopya gitti
    await redisClient.del(AKIS_ANAHTARI(id));
    expect(await redisClient.xLen(AKIS_ANAHTARI(id))).toBe(0);
    const sonra = await request(app).get(`/sk/launch/${id}`).set('Authorization', tok(A));
    expect(sonra.body.replay).toEqual({ dbTrades: 3, streamLength: 3 });
    expect(sonra.body.curve).toEqual(once.body.curve);
    expect(sonra.body.candles).toEqual(once.body.candles);
    expect(sonra.body.tape).toEqual(once.body.tape);
    const akis = await redisClient.xRange(AKIS_ANAHTARI(id), '-', '+');
    expect(akis.map((m) => Number(m.message.seq))).toEqual([0, 1, 2]);
  });

  it('L6 · rug gerçek olay: kurucunun satışı fiyatı ≥ 1/5 düşürdü → rug/RUGGED; alıcının çantası dokunulmamış', async () => {
    const l = await lansmanAc(A, 'RUGME', 5000);
    const al = await request(app).post(`/sk/launch/${l.id}/trade`).set('Authorization', tok(B)).send({ side: 'buy', amount: 250 });
    expect(al.status).toBe(201);
    const bagOnce = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: l.id, userId: B } } });
    const dev = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: l.id, userId: A } } });
    const sat = await request(app).post(`/sk/launch/${l.id}/trade`).set('Authorization', tok(A)).send({ side: 'sell', amount: dev.devAmount, dev: true });
    expect(sat.status).toBe(201);
    expect(sat.body.rug).toBe(true);
    expect(sat.body.kind).toBe('rug');
    expect(sat.body.status).toBe('RUGGED');
    expect(sat.body.priceAfter / sat.body.priceBefore).toBeLessThan(RUG_DROP);
    const bagSonra = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: l.id, userId: B } } });
    expect(bagSonra.amount).toBe(bagOnce.amount);
    const d = await request(app).get(`/sk/launch/${l.id}`).set('Authorization', tok(B));
    expect(d.body.status).toBe('rugged');
    expect(d.body.rug.ruggedAt).not.toBeNull();
    expect(d.body.rug.drop).toBeLessThan(-0.2);
    // rug sonrası işlem sürer (alıcı çıkabilir)
    const cik = await request(app).post(`/sk/launch/${l.id}/trade`).set('Authorization', tok(B)).send({ side: 'sell', amount: bagSonra.amount });
    expect(cik.status).toBe(201);
    expect(cik.body.status).toBe('RUGGED');
  });

  it('L7 · kurucu ücreti: birikir, günde bir alınır, kurucu değilse 403', async () => {
    const id = lansmanlar[0]!;
    const r = await prisma.skTokenLaunch.findUniqueOrThrow({ where: { id } });
    expect(r.creatorFeeUnpaidP1x).toBeGreaterThan(0);
    const once = await p1x(A);
    expect((await request(app).post(`/sk/launch/${id}/claim-fees`).set('Authorization', tok(B))).body.code).toBe('NOT_CREATOR');
    const c = await request(app).post(`/sk/launch/${id}/claim-fees`).set('Authorization', tok(A));
    expect(c.status).toBe(200);
    expect(anahtarlar(c.body)).toEqual(['amountUsd', 'claimId', 'claimedAt', 'day']);
    expect(c.body.amountUsd).toBeCloseTo(r.creatorFeeUnpaidP1x / P1X, 6);
    expect(await p1x(A)).toBe(once + r.creatorFeeUnpaidP1x);
    expect((await prisma.skTokenLaunch.findUniqueOrThrow({ where: { id } })).creatorFeeUnpaidP1x).toBe(0);
    const tekrar = await request(app).post(`/sk/launch/${id}/claim-fees`).set('Authorization', tok(A));
    expect(tekrar.status).toBe(409);
    expect(['ALREADY_CLAIMED_TODAY', 'NOTHING_TO_CLAIM']).toContain(tekrar.body.code);
    // yeni ücret birikse de bugün alınmaz
    await request(app).post(`/sk/launch/${id}/trade`).set('Authorization', tok(B)).send({ side: 'buy', amount: 100 });
    expect((await request(app).post(`/sk/launch/${id}/claim-fees`).set('Authorization', tok(A))).body.code).toBe('ALREADY_CLAIMED_TODAY');
    expect(await sayim('SkFeeClaim')).toBe(1);
  });

  it('L8 · expired: 6 saat işlemsiz → alım 409, satış açık, feed expired, enstrüman listesinde yok', async () => {
    const t0 = new Date('2026-09-15T10:00:00Z');
    const l = await lansmanYap(A, { name: 'Expiry', ticker: 'EXP1', devBuy: 250, antiSniper: false, vestPct: 0 }, t0);
    lansmanlar.push(l.id);
    expect(ACTIVE_MS).toBe(6 * 3_600_000); // ⓘ launch.status / launch.page: 6 saat
    const gec = new Date(t0.getTime() + 6 * 3_600_000);
    await expect(islemYap(B, l.id, { side: 'buy', amount: 10 }, gec)).rejects.toMatchObject({ code: 'LAUNCH_EXPIRED' });
    const f = await feed(A, gec); // 90 dk penceresi dışında; kurucunun kendi lansmanı listede kalır
    expect(f.launches.find((x) => x.id === l.id)?.status).toBe('expired');
    const i = await enstrumanlar(B, gec);
    expect(i.instruments.some((x) => x.id === l.id)).toBe(false);
    const dev = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: l.id, userId: A } } });
    const sat = await islemYap(A, l.id, { side: 'sell', amount: dev.devAmount / 2, dev: true }, gec);
    expect(sat.quoteUsd).toBeGreaterThan(0);
    expect(sat.status).toBe('EXPIRED');
  });

  it('L9 · şerit anonim: tape/whales satırında kimlik alanı yok', async () => {
    const id = lansmanlar[0]!;
    const d = await request(app).get(`/sk/launch/${id}`).set('Authorization', tok(B));
    for (const t of d.body.tape) expect(anahtarlar(t)).toEqual([...SOZLESME.tapeSatiri].sort());
    expect(d.body.tape.some((t: { mine: boolean }) => t.mine)).toBe(true);
    const tape = await request(app).get(`/sk/manip/${id}/tape`).set('Authorization', tok(C));
    expect(tape.status).toBe(200);
    for (const t of tape.body.rows) {
      expect(anahtarlar(t)).toEqual(['at', 'kind', 'mine', 'price', 'quoteUsd', 'side', 'tokens', 'venue']);
      expect(t.mine).toBe(false);
    }
    const w = await request(app).get(`/sk/manip/${id}/whales`).set('Authorization', tok(C));
    for (const x of w.body.whales) expect(anahtarlar(x)).toEqual([...SOZLESME.balina].sort());
  });

  it('L10 · mezuniyet: $60.000 toplanınca GRADUATED, fiyat sıçramaz', async () => {
    const l = await lansmanAc(E, 'GRAD', 0);
    const once = await request(app).get(`/sk/launch/${l.id}`).set('Authorization', tok(E));
    expect(once.body.tape).toHaveLength(0);
    expect(once.body.holders).toBe(0);
    const buy = await request(app).post(`/sk/launch/${l.id}/trade`).set('Authorization', tok(E)).send({ side: 'buy', amount: 65_000 });
    expect(buy.status).toBe(201);
    expect(buy.body.status).toBe('GRADUATED');
    const d = await request(app).get(`/sk/launch/${l.id}`).set('Authorization', tok(E));
    expect(d.body.status).toBe('graduated');
    expect(d.body.curve.graduated).toBe(true);
    expect(d.body.curve.graduation).toBe(1);
    expect(d.body.graduatedAt).not.toBeNull();
    const curveEnd = (CURVE.virtualQuote + CURVE.graduationQuote) ** 2 / (CURVE.virtualQuote * CURVE.virtualTokens);
    expect(d.body.curve.priceUsd).toBeGreaterThan(curveEnd);
  });
});

// ═══ M ══════════════════════════════════════════════════════════════════════

describe('M · manipulation', () => {
  let inst: string;
  beforeAll(async () => {
    const l = await lansmanAc(A, 'BOOK', 1000);
    inst = l.id;
    await request(app).post(`/sk/launch/${inst}/trade`).set('Authorization', tok(B)).send({ side: 'buy', amount: 1000 });
  });

  it('M1 · boş defter dürüst: bids/asks [] · empty · whales boş değil ama anonim; enstrüman kartı', async () => {
    const d = await request(app).get(`/sk/manip/${inst}/book`).set('Authorization', tok(B));
    expect(d.status).toBe(200);
    expect(anahtarlar(d.body)).toEqual([...SOZLESME.defter].sort());
    expect(d.body.bids).toEqual([]);
    expect(d.body.asks).toEqual([]);
    expect(d.body.empty).toBe(true);
    expect(d.body.bestBid).toBeNull();
    expect(d.body.curvePriceUsd).toBeGreaterThan(0);
    const i = await request(app).get('/sk/manip/instruments').set('Authorization', tok(B));
    const k = i.body.instruments.find((x: { id: string }) => x.id === inst);
    expect(anahtarlar(k)).toEqual([...SOZLESME.enstruman].sort());
    expect(k.emptyBook).toBe(true);
    expect(k.openOrders).toBe(0);
    // EXPIRED lansman listede değil, RUGGED listede
    expect(i.body.instruments.some((x: { ticker: string }) => x.ticker === 'EXP1')).toBe(false);
    expect(i.body.instruments.some((x: { ticker: string }) => x.ticker === 'RUGME')).toBe(true);
    expect((await request(app).get('/sk/manip/nope/book').set('Authorization', tok(B))).body.code).toBe('INSTRUMENT_NOT_FOUND');
  });

  it('M2 · BUY limit rezerv eder (yukarı yuvarlı); iptal iade eder', async () => {
    const once = await p1x(B);
    const o = await request(app).post(`/sk/manip/${inst}/order`).set('Authorization', tok(B)).send({ side: 'BUY', price: 0.00003333, size: 1_000_000 });
    expect(o.status).toBe(201);
    expect(anahtarlar(o.body)).toEqual(['fills', 'order']);
    expect(anahtarlar(o.body.order)).toEqual([...SOZLESME.emir].sort());
    expect(o.body.fills).toEqual([]);
    const rezerv = Math.ceil(Math.round(0.00003333 * 1_000_000 * P1X * 1e6) / 1e6); // 3333
    expect(await p1x(B)).toBe(once - rezerv);
    expect(o.body.order.reservedUsd).toBe(rezerv / P1X);
    const d = await request(app).get(`/sk/manip/${inst}/book`).set('Authorization', tok(A));
    expect(d.body.bids).toEqual([{ price: 0.00003333, size: 1_000_000, orders: 1 }]);
    expect(d.body.empty).toBe(false);
    const c = await request(app).delete(`/sk/manip/order/${o.body.order.id}`).set('Authorization', tok(B));
    expect(c.status).toBe(200);
    expect(c.body.status).toBe('CANCELLED');
    expect(await p1x(B)).toBe(once);
    expect((await request(app).delete(`/sk/manip/order/${o.body.order.id}`).set('Authorization', tok(B))).body.code).toBe('ORDER_NOT_OPEN');
    expect((await request(app).delete(`/sk/manip/order/${o.body.order.id}`).set('Authorization', tok(A))).body.code).toBe('ORDER_NOT_FOUND');
  });

  it('M3 · eşleşme maker fiyatından: satıcıya $, alıcıya token, kalan OPEN, tape tek satır, etki, sale', async () => {
    const bagA = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: inst, userId: A } } });
    const satis = 1_000_000;
    expect(bagA.amount).toBeGreaterThan(satis);
    const aOnce = await p1x(A);
    const bOnce = await p1x(B);
    const sell = await request(app).post(`/sk/manip/${inst}/order`).set('Authorization', tok(A)).send({ side: 'SELL', price: 0.0001, size: satis });
    expect(sell.status).toBe(201);
    expect(sell.body.fills).toEqual([]);
    expect((await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: inst, userId: A } } })).amount).toBeCloseTo(bagA.amount - satis, 3);
    const buy = await request(app).post(`/sk/manip/${inst}/order`).set('Authorization', tok(B)).send({ side: 'BUY', price: 0.00012, size: 1_500_000 });
    expect(buy.status).toBe(201);
    expect(buy.body.fills).toHaveLength(1);
    expect(buy.body.fills[0].price).toBe(0.0001); // maker fiyatı
    expect(buy.body.fills[0].qty).toBe(satis);
    expect(buy.body.fills[0].quoteUsd).toBe(100);
    expect(buy.body.order.status).toBe('OPEN');
    expect(buy.body.order.remaining).toBe(500_000);
    expect(buy.body.order.reservedUsd).toBe(180 - 100);
    expect(await p1x(A)).toBe(aOnce + 100 * P1X);
    expect(await p1x(B)).toBe(bOnce - 180 * P1X);
    const bagB = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: inst, userId: B } } });
    expect(bagB.amount).toBeGreaterThan(satis);
    const maker = await prisma.skManipOrder.findUniqueOrThrow({ where: { id: sell.body.order.id } });
    expect(maker.status).toBe('FILLED');
    const d = await request(app).get(`/sk/manip/${inst}/book`).set('Authorization', tok(A));
    expect(d.body.asks).toEqual([]);
    expect(d.body.bids).toEqual([{ price: 0.00012, size: 500_000, orders: 1 }]);
    const tape = await request(app).get(`/sk/manip/${inst}/tape`).set('Authorization', tok(A));
    const book = tape.body.rows.filter((r: { venue: string }) => r.venue === 'book');
    expect(book).toHaveLength(1);
    expect(book[0].price).toBe(0.0001);
    expect(await sayim('SkManipImpact', `WHERE "instrument" = '${inst}' AND "kind" = 'book-fill'`)).toBe(1);
    const sale = await prisma.skManipRealized.findMany({ where: { instrument: inst, userId: A, kind: 'sale' } });
    expect(sale).toHaveLength(1);
    expect(sale[0]!.pnlP1x).toBeLessThan(100 * P1X);
    const cantaA = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: inst, userId: A } } });
    const saleToplam = (await prisma.skManipRealized.findMany({ where: { instrument: inst, userId: A, kind: { in: ['sale', 'dev-sale'] } } }))
      .reduce((t, x) => t + x.pnlP1x, 0);
    expect(cantaA.realizedP1x).toBe(saleToplam);
    const me = await request(app).get(`/sk/manip/${inst}/me`).set('Authorization', tok(B));
    expect(anahtarlar(me.body)).toEqual(['bag', 'instrument', 'markPrice', 'openOrders', 'position']);
    expect(me.body.openOrders).toHaveLength(1);
  });

  it('M4 · kendi emriyle eşleşmez', async () => {
    const bOnce = await p1x(B);
    const sell = await request(app).post(`/sk/manip/${inst}/order`).set('Authorization', tok(B)).send({ side: 'SELL', price: 0.0001, size: 100_000 });
    expect(sell.status).toBe(201);
    expect(sell.body.fills).toEqual([]);
    expect(sell.body.order.status).toBe('OPEN');
    expect(await p1x(B)).toBe(bOnce);
    const d = await request(app).get(`/sk/manip/${inst}/book`).set('Authorization', tok(A));
    expect(d.body.bids).toHaveLength(1);
    expect(d.body.asks).toEqual([{ price: 0.0001, size: 100_000, orders: 1 }]);
    await request(app).delete(`/sk/manip/order/${sell.body.order.id}`).set('Authorization', tok(B));
  });

  it('M5 · pozisyon long 1×: gold −1, $ −teminat, tek açık, short yok, kapanış $ geri + position kaydı', async () => {
    const gOnce = await gold(B);
    const pOnce = await p1x(B);
    const s = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(B)).send({ side: 'short', margin: 100 });
    expect(s.status).toBe(409);
    expect(s.body.code).toBe('SHORT_NOT_AVAILABLE');
    expect((await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(B)).send({ side: 'long', margin: 7 })).status).toBe(400);
    const o = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(B)).send({ side: 'long', margin: 100 });
    expect(o.status).toBe(201);
    expect(anahtarlar(o.body)).toEqual([...SOZLESME.pozisyon].sort());
    expect(o.body.leverage).toBe(1);
    expect(o.body.gold).toBe(1);
    expect(o.body.qty).toBeGreaterThan(0);
    expect(o.body.liq).toBeCloseTo(o.body.entry * 0.1, 10);
    expect(o.body.status).toBe('OPEN');
    expect(await gold(B)).toBe(gOnce - 1);
    expect(await p1x(B)).toBe(pOnce - 100 * P1X);
    const tekrar = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(B)).send({ side: 'long', margin: 100 });
    expect(tekrar.body.code).toBe('POSITION_OPEN');
    // gold'suz: C
    await dolarVer(C, 1_000, 'c');
    expect((await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(C)).send({ side: 'long', margin: 100 })).body.code).toBe('NO_GOLD');
    const k = await request(app).post(`/sk/manip/position/${o.body.id}/close`).set('Authorization', tok(B));
    expect(k.status).toBe(200);
    expect(k.body.status).toBe('CLOSED');
    expect(k.body.pnlUsd).toBeLessThan(0); // iki yönde %1 ücret
    expect(k.body.pnlUsd).toBeGreaterThan(-5);
    expect(await p1x(B)).toBe(pOnce - 100 * P1X + Math.round((100 + k.body.pnlUsd) * P1X));
    expect((await request(app).post(`/sk/manip/position/${o.body.id}/close`).set('Authorization', tok(B))).body.code).toBe('POSITION_NOT_OPEN');
    const r = await prisma.skManipRealized.findMany({ where: { instrument: inst, userId: B, kind: 'position' } });
    expect(r).toHaveLength(1);
    // kapanınca yeniden açılabilir
    const o2 = await request(app).post(`/sk/manip/${inst}/position`).set('Authorization', tok(B)).send({ side: 'long', margin: 100 });
    expect(o2.status).toBe(201);
    await request(app).post(`/sk/manip/position/${o2.body.id}/close`).set('Authorization', tok(B));
  });

  it('M6 · likidasyon gerçek: kurucunun çöküşü fiyatı %90+ düşürür → açık long aynı işlemde LIQUIDATED', async () => {
    const l = await lansmanAc(E, 'LIQ', 0);
    const pump = await request(app).post(`/sk/launch/${l.id}/trade`).set('Authorization', tok(E)).send({ side: 'buy', amount: 65_000 });
    expect(pump.body.status).toBe('GRADUATED');
    const pOnce = await p1x(B);
    const o = await request(app).post(`/sk/manip/${l.id}/position`).set('Authorization', tok(B)).send({ side: 'long', margin: 100 });
    expect(o.status).toBe(201);
    const bagE = await prisma.skTokenBag.findUniqueOrThrow({ where: { launchId_userId: { launchId: l.id, userId: E } } });
    const dump = await request(app).post(`/sk/launch/${l.id}/trade`).set('Authorization', tok(E)).send({ side: 'sell', amount: bagE.amount });
    expect(dump.status).toBe(201);
    expect(dump.body.priceAfter / dump.body.priceBefore).toBeLessThan(0.1);
    const p = await prisma.skManipPosition.findUniqueOrThrow({ where: { id: o.body.id } });
    expect(p.status).toBe('LIQUIDATED');
    expect(p.openKey).toBeNull();
    expect(p.closePrice).not.toBeNull();
    expect(p.pnlP1x).toBeLessThan(-90 * P1X);
    expect(await p1x(B)).toBe(pOnce - 100 * P1X + (100 * P1X + p.pnlP1x!));
    const r = await prisma.skManipRealized.findMany({ where: { instrument: l.id, userId: B, kind: 'liquidation' } });
    expect(r).toHaveLength(1);
    expect(await sayim('SkTokenTrade', `WHERE "launchId" = '${l.id}' AND "kind" = 'liquidation'`)).toBe(1);
    const pos = await request(app).get('/sk/manip/positions').set('Authorization', tok(B));
    expect(pos.body.positions.find((x: { id: string }) => x.id === o.body.id).status).toBe('LIQUIDATED');
  });

  it('M7 · balina anonim ve gerçek; board gerçek adlarla, günün gerçekleşen kârı', async () => {
    const liq = await prisma.skTokenLaunch.findUniqueOrThrow({ where: { ticker: 'LIQ' } });
    const w = await request(app).get(`/sk/manip/${liq.id}/whales`).set('Authorization', tok(C));
    expect(w.status).toBe(200);
    expect(w.body.windowMs).toBe(30 * 60_000);
    expect(w.body.whales.length).toBeGreaterThanOrEqual(2);
    expect(w.body.whales.length).toBeLessThanOrEqual(5);
    expect(w.body.whales[0].sizeUsd).toBeGreaterThanOrEqual(w.body.whales[1].sizeUsd);
    for (const x of w.body.whales) expect(anahtarlar(x)).toEqual([...SOZLESME.balina].sort());
    const b = await request(app).get('/sk/manip/board').set('Authorization', tok(B));
    expect(b.status).toBe(200);
    expect(anahtarlar(b.body)).toEqual(['day', 'me', 'rows']);
    expect(b.body.rows.length).toBeGreaterThanOrEqual(3);
    for (const r of b.body.rows) expect(anahtarlar(r)).toEqual([...SOZLESME.boardSatiri].sort());
    expect(b.body.rows[0].rank).toBe(1);
    expect(b.body.rows.map((r: { username: string }) => r.username)).toContain(B.slice(0, 20));
    expect(b.body.me.username).toBe(B.slice(0, 20));
    const toplam = await prisma.skManipRealized.aggregate({ where: { userId: B, day: b.body.day }, _sum: { pnlP1x: true } });
    expect(b.body.me.pnlUsd).toBeCloseTo((toplam._sum.pnlP1x ?? 0) / P1X, 6);
  });

  it('M8 · bayraklar bağımsız: LAUNCH kapalı, MANIP açık → /launch 404, /manip 200', async () => {
    await bayrak(SK_LAUNCH_BAYRAGI, false);
    expect((await request(app).get('/sk/launch/feed').set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).get('/sk/manip/instruments').set('Authorization', tok(A))).status).toBe(200);
    await bayrak(SK_LAUNCH_BAYRAGI, true);
    await bayrak(SK_MANIP_BAYRAGI, false);
    expect((await request(app).get(`/sk/manip/${inst}/book`).set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).get('/sk/launch/feed').set('Authorization', tok(A))).status).toBe(200);
    await bayrak(SK_MANIP_BAYRAGI, true);
  });
});
