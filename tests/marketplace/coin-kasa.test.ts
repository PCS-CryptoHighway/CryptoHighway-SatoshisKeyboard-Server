/**
 * KASA (VAULT) TAKASI — DERSLER KARAR 27 (a) (dal `sk-coins-kasa`, 2026-09-29).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1 — tutar ve yuvarlama (saf): BUY yukarı, SELL aşağı, işlem başına < 1 P1X,
 *       ücret 10 bps, vektör 0,5 SOL @ 11.963 P1X → BUY net 5.988 (brüt 5.982 +
 *       ücret 6) · SELL net 5.975 (brüt 5.981 − ücret 6).
 *  K2 — BUY→SELL gidiş-dönüş: coin satırı E8 (int4 0), P1X korunumu:
 *       oyuncu Δ + ücret = ∓brüt; brüt − kesin < 1; coin toplamı Kasa dışında sabit.
 *  K3 — ücret YOK EDİLİR: hiçbir hesaba yatırılmaz (Σ bakiye + Σ ücret + yuvarlama
 *       = başlangıç), EconomyMutation kaydı "burned" der.
 *  K4 — OFFLINE (tik yok / 6 s eski): 409 PRICE_OFFLINE, kayıt yok, para yok,
 *       coin yok — yedek fiyat YOK.
 *  K5 — tekrar anahtarı: aynı anahtar 200 aynı satır, ikinci ödeme yok; aynı
 *       anahtar başka gövde 409 CLIENT_KEY_REUSED.
 *  K6 — Kasa emir defterine yazmaz: MarketDeployment/MarketExchange 0 satır.
 *  K7 — sınırlar: INSUFFICIENT_USD (kayıt geri sarılır) · INSUFFICIENT_QUANTITY ·
 *       COIN_AMOUNT_EXCEEDS_ROW · asgari 5 $ (KARAR 27 (b)(1)) · adım katı ·
 *       ilan dışı sembol 409 · tohumsuz coin 409.
 *  K8 — genel grant yolları coin için hâlâ 409 COIN_RAIL_NOT_OPEN.
 *  K9 — defter DONMUŞ: UPDATE/DELETE trigger ile düşer (COIN_KASA_LEDGER_FROZEN).
 *  K10 — uç: bayrak KAPALI doğar → 404; açıkken 201 (miktar METİN, counterparty
 *        "Vault"), replay 200, tarihçe sayfalı.
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: `coin-fiyati` süreç başına bir TEST önekine
 *   yönlendirilir (`test:coin-kasa:<pid>`); tikler oraya yazılır ve silinir.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import type { Prisma } from '@prisma/client';
import redisClient from '../../src/core/config/redis';
import { SATIR_TAVANI, coinTabaninaCevir } from '../../src/features/market/coin-birimi';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { coinFiyatKaynagi } from '../../src/features/marketplace/coin-fiyati';
import { KASA_ADI, KASA_ASGARI_P1X, KASA_UCRET_BPS, kasaTakasi, kasaTarihcesi, kasaTutari } from '../../src/features/marketplace/coin-kasa';
import { SK_COIN_KASA_BAYRAGI } from '../../src/features/marketplace/coin-kasa.route';
import { COIN_ITEM_CODE, COIN_PAIR_ID, seedCoinEsyalari } from '../../src/seed/coin-esyalari.seed';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/marketplace/coin-fiyati', () => {
  const gercek = jest.requireActual('../../src/features/marketplace/coin-fiyati');
  return {
    ...gercek,
    coinFiyatKaynagi: (r?: unknown) => gercek.coinFiyatKaynagi(r, `test:coin-kasa:${process.pid}`),
  };
});
const ONEK = `test:coin-kasa:${process.pid}`;
const kaynak = coinFiyatKaynagi();

/** Vektör: SOL $119,63 = 11.963 P1X/coin (`tests/market/vektorler/coin-e8.json`). */
const SOL_USD = 119.63;
const SOL_P1X = 11_963;
const ADIM_E8 = 100_000n; // 0,001 SOL — KARAR 27 (b)(2) Binance stepSize

const A = 'coin_kasa_player_a_00000001';
const B = 'coin_kasa_player_b_00000001';
const Y = 'coin_kasa_player_y_00000001'; // yoksul: 30 $
const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
let anahtarNo = 0;
const anahtar = () => `kasa-${process.pid}-${++anahtarNo}`.padEnd(12, '0');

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
async function dolarVer(uid: string, usd: number) {
  await applyMutation({
    userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * 100,
    idempotencyKey: `test:coin-kasa:${process.pid}:${uid}:${++anahtarNo}`, pool: 'MAIN',
  });
}
async function p1x(uid: string): Promise<bigint> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return BigInt(m.p1xBalance.toFixed(0));
}
async function tikYaz(sym: string, price: number, at = Date.now()) {
  const k = `${ONEK}:${sym}:1s`;
  await redisClient.zAdd(k, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(k, 120_000);
}
async function tikSil() {
  for (const s of ['BTC', 'ETH', 'SOL', 'JUP', 'PAXG']) await redisClient.del(`${ONEK}:${s}:1s`);
}
let sol: { id: string };
const coinE8 = async (uid: string) => (await prisma.userItem.findFirst({ where: { userId: uid, itemId: sol.id, level: 0 } }))?.quantityE8 ?? 0n;
const coinRow = (uid: string) => prisma.userItem.findFirst({ where: { userId: uid, itemId: sol.id, level: 0 } });
const takas = (uid: string, side: 'BUY' | 'SELL', quantity: string, clientKey = anahtar(), coinSymbol = 'SOL') =>
  kasaTakasi(uid, { coinSymbol, side, quantity, clientKey });
const kod = (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string; statusCode?: number }) => `${e.statusCode}:${e.code}`);

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await seedCoinEsyalari(prisma);
  sol = await prisma.item.findUniqueOrThrow({ where: { itemCode: COIN_ITEM_CODE('SOL') } });
  await prisma.techNetwork.update({ where: { id: COIN_PAIR_ID('SOL') }, data: { minQuantityE8: ADIM_E8 } });
  for (const u of [A, B, Y]) await hesapAc(u);
  await dolarVer(A, 10_000);
  await dolarVer(B, 10_000);
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

beforeEach(async () => {
  await tikSil();
  await tikYaz('SOL', SOL_USD);
});
afterAll(async () => {
  if (redisClient.isOpen) await tikSil();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K1 · tutar ve yuvarlama (saf)', () => {
  const taban = coinTabaninaCevir('0.5'); // kesin 5.981,5 P1X

  it('BUY 0,5 SOL: brüt 5.982 (yukarı), net 5.988 = ceil(5.981,5 × 1,001), ücret 6', () => {
    const t = kasaTutari(taban, SOL_USD, 'BUY');
    expect(t.exactP1x.toString()).toBe('5981.5');
    expect(t.grossP1x).toBe(5982n);
    expect(t.netP1x).toBe(5988n);
    expect(t.feeP1x).toBe(6n);
    expect(t.netP1x).toBe(t.grossP1x + t.feeP1x);
  });
  it('SELL 0,5 SOL: brüt 5.981 (aşağı), net 5.975 = floor(5.981,5 × 0,999), ücret 6', () => {
    const t = kasaTutari(taban, SOL_USD, 'SELL');
    expect(t.grossP1x).toBe(5981n);
    expect(t.netP1x).toBe(5975n);
    expect(t.feeP1x).toBe(6n);
    expect(t.netP1x).toBe(t.grossP1x - t.feeP1x);
  });
  it('yuvarlama her yönde oyuncu ALEYHİNE ve işlem başına < 1 P1X (1 kuruş); ücret 10 bps', () => {
    const c = KASA_UCRET_BPS / 10_000;
    for (const metin of ['0.001', '0.123', '0.5', '1', '3.14159', '83.59107247']) {
      const tb = coinTabaninaCevir(metin);
      const kesin = Number(tb) * SOL_P1X / 1e8;
      const b = kasaTutari(tb, SOL_USD, 'BUY');
      const s = kasaTutari(tb, SOL_USD, 'SELL');
      // BUY: ödenen ≥ kesin × (1 + c), fark < 1; brüt ≥ kesin, fark < 1
      expect(Number(b.netP1x)).toBeGreaterThanOrEqual(kesin * (1 + c) - 1e-9);
      expect(Number(b.netP1x) - kesin * (1 + c)).toBeLessThan(1);
      expect(Number(b.grossP1x) - kesin).toBeGreaterThanOrEqual(-1e-9);
      expect(Number(b.grossP1x) - kesin).toBeLessThan(1);
      expect(b.feeP1x).toBeGreaterThanOrEqual(0n);
      // SELL: alınan ≤ kesin × (1 − c), fark < 1
      expect(Number(s.netP1x)).toBeLessThanOrEqual(kesin * (1 - c) + 1e-9);
      expect(kesin * (1 - c) - Number(s.netP1x)).toBeLessThan(1);
      expect(kesin - Number(s.grossP1x)).toBeGreaterThanOrEqual(-1e-9);
      expect(kesin - Number(s.grossP1x)).toBeLessThan(1);
      expect(s.feeP1x).toBeGreaterThanOrEqual(0n);
    }
  });
  it('fiyat 0 / sonlu değil → 409 PRICE_OFFLINE (yedek fiyat yok)', () => {
    expect(() => kasaTutari(taban, 0, 'BUY')).toThrow(expect.objectContaining({ code: 'PRICE_OFFLINE' }));
    expect(() => kasaTutari(taban, Number.NaN, 'SELL')).toThrow(expect.objectContaining({ code: 'PRICE_OFFLINE' }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K2 · BUY→SELL gidiş-dönüş, korunum', () => {
  it('BUY 0,5: −5.988 P1X, coin satırı E8 50000000 · int4 0; SELL 0,5: +5.975, coin 0; ücret 12 yok edildi', async () => {
    const once = await p1x(A);
    const b = await takas(A, 'BUY', '0.5');
    expect(b.replayed).toBe(false);
    expect(b.quantity).toBe('0.5');
    expect(b.priceP1x).toBe('11963');
    expect(b.netP1x).toBe('5988');
    expect(b.feeP1x).toBe('6');
    expect(b.counterparty).toBe(KASA_ADI);
    expect(await p1x(A)).toBe(once - 5988n);
    const satir = await coinRow(A);
    expect(satir?.quantityE8).toBe(50_000_000n);
    expect(satir?.quantity).toBe(0);
    expect(satir?.origin).toBe('EARNED');

    const s = await takas(A, 'SELL', '0.5');
    expect(s.netP1x).toBe('5975');
    expect(s.feeP1x).toBe('6');
    expect(await p1x(A)).toBe(once - 5988n + 5975n);
    expect(await coinE8(A)).toBe(0n);

    // Korunum: oyuncu Δ + ücret = ∓brüt; brüt − kesin < 1 (yuvarlama defterde görünür).
    const kayitlar = await prisma.coinKasaIslemi.findMany({ where: { userId: A }, orderBy: { createdAt: 'asc' } });
    expect(kayitlar).toHaveLength(2);
    for (const k of kayitlar) {
      const isaret = k.side === 'BUY' ? -1n : 1n;
      const oyuncuDelta = isaret * k.netP1x;
      expect(oyuncuDelta + k.feeP1x).toBe(isaret * k.grossP1x); // BUY: −net + fee = −brüt · SELL: net + fee = brüt
      expect(Math.abs(Number(k.grossP1x) - Number(k.exactP1x))).toBeLessThan(1);
      expect(k.tickAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
    }
    // Ücret kimseye yatırılmadı: Σ bakiye + Σ ücret + yuvarlama = başlangıç.
    const ucret = kayitlar.reduce((n, k) => n + k.feeP1x, 0n);
    const yuvarlama = kayitlar.reduce((n, k) => n + (k.side === 'BUY' ? k.grossP1x - BigInt(k.exactP1x.toFixed(0)) : 0n), 0n);
    expect(ucret).toBe(12n);
    expect((await p1x(A)) + ucret + 1n).toBe(once); // BUY 0,5 yukarı (5.981,5 → 5.982) + SELL aşağı (→ 5.981): toplam yuvarlama 1
    expect(yuvarlama).toBeGreaterThanOrEqual(0n);
    const tumu = await prisma.memoryCore.findMany({ select: { p1xBalance: true } });
    const toplam = tumu.reduce((n, m) => n + BigInt(m.p1xBalance.toFixed(0)), 0n);
    expect(toplam).toBe(1_000_000n + 3_000n + 1_000_000n + 3_000n + 3_000n - 13n); // A, B (10.000 $ + 3.000), Y; A −13
  });
  it('K3 · defter: EconomyMutation SK_COIN_KASA_BUY/SELL, GAMEPLAY, açıklama ücreti "burned" der', async () => {
    const m = await prisma.economyMutation.findMany({ where: { userId: A, kind: { startsWith: 'SK_COIN_KASA_' } }, orderBy: { createdAt: 'asc' } });
    expect(m.map(x => x.kind)).toEqual(['SK_COIN_KASA_BUY', 'SK_COIN_KASA_SELL']);
    expect(m.every(x => x.source === 'GAMEPLAY')).toBe(true);
    expect(m[0].deltaP1x.toString()).toBe('-5988');
    expect(m[1].deltaP1x.toString()).toBe('5975');
    const tx = await prisma.memoryCoreTransaction.findMany({ where: { memoryCore: { userId: A }, description: { contains: 'burned' } } });
    expect(tx.length).toBe(2);
  });
  it('coin arzı = Σ oyuncu elde tutma; iki oyuncu birbirinden değil Kasa\'dan alır', async () => {
    await takas(A, 'BUY', '1');
    await takas(B, 'BUY', '2');
    const rows = await prisma.userItem.findMany({ where: { itemId: sol.id } });
    expect(rows.reduce((n, r) => n + (r.quantityE8 ?? 0n), 0n)).toBe(300_000_000n);
    await takas(B, 'SELL', '0.5');
    expect(await coinE8(B)).toBe(150_000_000n);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K4 · OFFLINE — yedek fiyat yok, işlem yok', () => {
  it('tik yok → 409 PRICE_OFFLINE; kayıt, para, coin değişmez', async () => {
    await tikSil();
    const once = await p1x(A);
    const coinOnce = await coinE8(A);
    const kayitOnce = await prisma.coinKasaIslemi.count();
    await expect(takas(A, 'BUY', '0.5')).rejects.toMatchObject({ statusCode: 409, code: 'PRICE_OFFLINE' });
    await expect(takas(A, 'SELL', '0.5')).rejects.toMatchObject({ statusCode: 409, code: 'PRICE_OFFLINE' });
    expect(await p1x(A)).toBe(once);
    expect(await coinE8(A)).toBe(coinOnce);
    expect(await prisma.coinKasaIslemi.count()).toBe(kayitOnce);
  });
  it('tik 6 s eski → OFFLINE (tazelik 5 s); 1 s eski → işlem', async () => {
    await tikSil();
    const simdi = Date.now();
    await tikYaz('SOL', SOL_USD, simdi - 6_000);
    await expect(kasaTakasi(A, { coinSymbol: 'SOL', side: 'BUY', quantity: '0.1', clientKey: anahtar() }, kaynak, simdi))
      .rejects.toMatchObject({ code: 'PRICE_OFFLINE' });
    await tikYaz('SOL', SOL_USD, simdi - 1_000);
    const r = await kasaTakasi(A, { coinSymbol: 'SOL', side: 'BUY', quantity: '0.1', clientKey: anahtar() }, kaynak, simdi);
    expect(r.tickAt).toBe(new Date(simdi - 1_000).toISOString());
  });
  it('proxy:price / grid-feed okunmaz: yalnız 1s tik anahtarı', async () => {
    await tikSil();
    await redisClient.setEx('proxy:price:solana', 30, String(SOL_USD)); // grid-feed'in okuduğu anahtar
    try {
      await expect(takas(A, 'BUY', '0.5')).rejects.toMatchObject({ code: 'PRICE_OFFLINE' });
    } finally {
      await redisClient.del('proxy:price:solana');
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K5 · tekrar anahtarı', () => {
  it('aynı anahtar: aynı satır, replayed, ikinci ödeme yok; başka gövde → 409 CLIENT_KEY_REUSED', async () => {
    const k = anahtar();
    const once = await p1x(A);
    const ilk = await takas(A, 'BUY', '0.25', k);
    const sonra = await p1x(A);
    expect(sonra).toBe(once - BigInt(ilk.netP1x));
    const tekrar = await takas(A, 'BUY', '0.25', k);
    expect(tekrar.replayed).toBe(true);
    expect(tekrar.id).toBe(ilk.id);
    expect(await p1x(A)).toBe(sonra);
    expect(await prisma.coinKasaIslemi.count({ where: { userId: A, clientKey: k } })).toBe(1);
    await expect(takas(A, 'SELL', '0.25', k)).rejects.toMatchObject({ statusCode: 409, code: 'CLIENT_KEY_REUSED' });
    await expect(takas(A, 'BUY', '0.5', k)).rejects.toMatchObject({ code: 'CLIENT_KEY_REUSED' });
    // Tik değişse bile tekrar İLK fiyatı döner (ekranda görünen = dolumda kullanılan).
    await tikYaz('SOL', SOL_USD * 2);
    expect((await takas(A, 'BUY', '0.25', k)).priceP1x).toBe('11963');
  });
  it('aynı anahtar başka oyuncuda bağımsızdır (userId, clientKey)', async () => {
    const k = anahtar();
    await takas(A, 'BUY', '0.1', k);
    const b = await takas(B, 'BUY', '0.1', k);
    expect(b.replayed).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K6 · Kasa emir defterine yazmaz', () => {
  it('MarketDeployment / MarketExchange / MarketItemReservation 0 satır', async () => {
    await takas(A, 'BUY', '0.3');
    await takas(A, 'SELL', '0.1');
    expect(await prisma.marketDeployment.count()).toBe(0);
    expect(await prisma.marketExchange.count()).toBe(0);
    expect(await prisma.marketItemReservation.count()).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K7 · sınırlar', () => {
  it('INSUFFICIENT_USD 409: kayıt geri sarılır, coin gelmez', async () => {
    const once = await p1x(Y); // 3.000 P1X
    await expect(takas(Y, 'BUY', '1')).rejects.toMatchObject({ statusCode: 409, code: 'INSUFFICIENT_USD' });
    expect(await p1x(Y)).toBe(once);
    expect(await coinE8(Y)).toBe(0n);
    expect(await prisma.coinKasaIslemi.count({ where: { userId: Y } })).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: Y, kind: { startsWith: 'SK_COIN_KASA_' } } })).toBe(0);
  });
  it('INSUFFICIENT_QUANTITY 409: elde yoktan satış; para oynamaz', async () => {
    const once = await p1x(Y);
    await expect(takas(Y, 'SELL', '0.1')).rejects.toMatchObject({ statusCode: 409, code: 'INSUFFICIENT_QUANTITY' });
    expect(await p1x(Y)).toBe(once);
    const eldeki = await coinE8(A);
    await expect(takas(A, 'SELL', '1000')).rejects.toMatchObject({ code: 'INSUFFICIENT_QUANTITY' });
    expect(await coinE8(A)).toBe(eldeki);
  });
  it('asgari 5 $ (KARAR 27 (b)(1)): 0,04 SOL = 478,52 P1X → 400; 0,042 = 502,4 → kabul', async () => {
    await expect(takas(A, 'BUY', '0.04')).rejects.toMatchObject({ statusCode: 400, code: 'COIN_NOTIONAL_BELOW_MINIMUM' });
    await expect(takas(A, 'SELL', '0.04')).rejects.toMatchObject({ code: 'COIN_NOTIONAL_BELOW_MINIMUM' });
    expect(KASA_ASGARI_P1X).toBe(500);
    const r = await takas(A, 'BUY', '0.042');
    expect(r.exactP1x).toBe('502.446');
  });
  it('adım katı (0,001): 0,0005 → 400 BELOW_MINIMUM; 0,0415 → 400 COIN_PRECISION; 9 hane → 400', async () => {
    await expect(takas(A, 'BUY', '0.0005')).rejects.toMatchObject({ statusCode: 400, code: 'COIN_AMOUNT_BELOW_MINIMUM' });
    await expect(takas(A, 'BUY', '0.0415')).rejects.toMatchObject({ statusCode: 400, code: 'COIN_PRECISION' });
    await expect(takas(A, 'BUY', '0.123456789')).rejects.toMatchObject({ code: 'COIN_PRECISION' });
    await expect(takas(A, 'BUY', '-1')).rejects.toMatchObject({ code: 'COIN_AMOUNT_INVALID' });
    await expect(kasaTakasi(A, { coinSymbol: 'SOL', side: 'BUY', quantity: 1 as unknown as string, clientKey: anahtar() }))
      .rejects.toMatchObject({ code: 'COIN_AMOUNT_INVALID' });
  });
  it('ilan dışı sembol (DOGE) ve tohumsuz coin (PAXG ağı kapalı) → 409 COIN_RAIL_NOT_OPEN', async () => {
    await expect(takas(A, 'BUY', '1', anahtar(), 'DOGE')).rejects.toMatchObject({ statusCode: 409, code: 'COIN_RAIL_NOT_OPEN' });
    await prisma.techNetwork.update({ where: { id: COIN_PAIR_ID('PAXG') }, data: { status: 'PAUSED' } });
    await tikYaz('PAXG', 3_000);
    try {
      await expect(takas(A, 'BUY', '1', anahtar(), 'PAXG')).rejects.toMatchObject({ code: 'COIN_RAIL_NOT_OPEN' });
    } finally {
      await prisma.techNetwork.update({ where: { id: COIN_PAIR_ID('PAXG') }, data: { status: 'ACTIVE' } });
    }
  });
  it('satır tavanı: elde BIGINT−1 iken 1 SOL BUY → 409 COIN_AMOUNT_EXCEEDS_ROW (sessiz taşma yok; para oynamaz)', async () => {
    const T = 'coin_kasa_player_t_00000001';
    await hesapAc(T);
    await dolarVer(T, 10_000);
    await prisma.userItem.create({ data: { userId: T, itemId: sol.id, level: 0, quantity: 0, quantityE8: SATIR_TAVANI - 1n } });
    const once = await p1x(T);
    await expect(takas(T, 'BUY', '1')).rejects.toMatchObject({ statusCode: 409, code: 'COIN_AMOUNT_EXCEEDS_ROW' });
    expect(await coinE8(T)).toBe(SATIR_TAVANI - 1n);
    expect(await p1x(T)).toBe(once);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K8 · genel grant yolları coin için kilitli', () => {
  it('addUserItemByCode(COIN_SOL) → 409 COIN_RAIL_NOT_OPEN; Kasa satırı bundan etkilenmez', async () => {
    const eldeki = await coinE8(A);
    await expect(kod(prisma.$transaction(tx => addUserItemByCode(tx, A, COIN_ITEM_CODE('SOL'), 1, 0, 'EARNED', 'UNKNOWN'))))
      .resolves.toBe('409:COIN_RAIL_NOT_OPEN');
    expect(await coinE8(A)).toBe(eldeki);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K9 · defter donmuş', () => {
  it('CoinKasaIslemi UPDATE ve DELETE trigger ile düşer (COIN_KASA_LEDGER_FROZEN)', async () => {
    const k = await prisma.coinKasaIslemi.findFirstOrThrow({ where: { userId: A } });
    await expect(prisma.coinKasaIslemi.update({ where: { id: k.id }, data: { feeP1x: 0n } })).rejects.toThrow(/COIN_KASA_LEDGER_FROZEN/);
    await expect(prisma.coinKasaIslemi.delete({ where: { id: k.id } })).rejects.toThrow(/COIN_KASA_LEDGER_FROZEN/);
    await expect(prisma.$executeRawUnsafe(`UPDATE "CoinKasaIslemi" SET "netP1x" = 0 WHERE id = '${k.id}'`)).rejects.toThrow(/COIN_KASA_LEDGER_FROZEN/);
    expect((await prisma.coinKasaIslemi.findUniqueOrThrow({ where: { id: k.id } })).feeP1x).toBe(k.feeP1x);
  });
  it('hesap silme istisnası DAR: yalnız transaction-yerel ayar + satırın SAHİBİ + DELETE (göç 20261008120000)', async () => {
    const k = await prisma.coinKasaIslemi.findFirstOrThrow({ where: { userId: A } });
    const ayarla = (tx: Prisma.TransactionClient, uid: string) =>
      tx.$queryRaw`SELECT set_config('sk.hesap_silme_userid', ${uid}, true)`;
    // Başka hesabın silinmesi bu satırı açmaz.
    await expect(prisma.$transaction(async tx => {
      await ayarla(tx, `${A}-baskasi`);
      await tx.coinKasaIslemi.delete({ where: { id: k.id } });
    })).rejects.toThrow(/COIN_KASA_LEDGER_FROZEN/);
    // Sahibin silinmesi sırasında bile UPDATE donuk.
    await expect(prisma.$transaction(async tx => {
      await ayarla(tx, A);
      await tx.coinKasaIslemi.update({ where: { id: k.id }, data: { feeP1x: 0n } });
    })).rejects.toThrow(/COIN_KASA_LEDGER_FROZEN/);
    // Ayar transaction'a yereldir: bir önceki transaction'dan sızmaz.
    await expect(prisma.coinKasaIslemi.delete({ where: { id: k.id } })).rejects.toThrow(/COIN_KASA_LEDGER_FROZEN/);
    // Sahibin silinmesi: DELETE geçer — ama transaction geri alınır, satır yerinde kalır.
    const GERI_AL = new Error('geri al');
    await expect(prisma.$transaction(async tx => {
      await ayarla(tx, A);
      await tx.coinKasaIslemi.delete({ where: { id: k.id } });
      throw GERI_AL;
    })).rejects.toBe(GERI_AL);
    expect(await prisma.coinKasaIslemi.findUnique({ where: { id: k.id } })).not.toBeNull();
  });
  it('DB CHECK: ücret negatif / net ≠ brüt ± ücret / side başka → düşer', async () => {
    const taban = { userId: A, coinSymbol: 'SOL', quantityE8: 1n, priceP1x: 1, tickAt: new Date(), exactP1x: 1, grossP1x: 1n, feeP1x: 0n };
    await expect(prisma.coinKasaIslemi.create({ data: { ...taban, side: 'BUY', netP1x: 1n, feeP1x: -1n, clientKey: anahtar() } })).rejects.toThrow();
    await expect(prisma.coinKasaIslemi.create({ data: { ...taban, side: 'BUY', netP1x: 5n, clientKey: anahtar() } })).rejects.toThrow();
    await expect(prisma.coinKasaIslemi.create({ data: { ...taban, side: 'HOLD', netP1x: 1n, clientKey: anahtar() } })).rejects.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K10 · uç `/marketplace/coins/vault/*`', () => {
  const govde = (side: 'BUY' | 'SELL', quantity: string, clientKey = anahtar()) => ({ coinSymbol: 'SOL', side, quantity, clientKey });

  it('bayrak KAPALI doğar: trade ve history 404', async () => {
    await bayrak(SK_COIN_KASA_BAYRAGI, false);
    const r1 = await request(app).post('/marketplace/coins/vault/trade').set('Authorization', tok(A)).send(govde('BUY', '0.5'));
    const r2 = await request(app).get('/marketplace/coins/vault/history').set('Authorization', tok(A));
    expect([r1.status, r2.status]).toEqual([404, 404]);
  });
  it('bayrak seed satırı kapalı doğar (PHASE_FLAG_SEED)', async () => {
    const { PHASE_FLAG_SEED } = await import('../../src/features/configuration/feature-flag.service');
    const satir = PHASE_FLAG_SEED.find(f => f.key === SK_COIN_KASA_BAYRAGI);
    expect(satir?.description).toMatch(/KAPALI DOĞAR/);
  });
  it('açıkken: 201 (miktar METİN, counterparty Vault), replay 200, sayı değil metin, tarihçe sayfalı', async () => {
    await bayrak(SK_COIN_KASA_BAYRAGI, true);
    const k = anahtar();
    const once = await p1x(B);
    const r = await request(app).post('/marketplace/coins/vault/trade').set('Authorization', tok(B)).send(govde('BUY', '0.5', k));
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ side: 'BUY', coinSymbol: 'SOL', quantity: '0.5', priceP1x: '11963', netP1x: '5988', feeP1x: '6', grossP1x: '5982', exactP1x: '5981.5', counterparty: 'Vault', replayed: false });
    expect(typeof r.body.data.quantity).toBe('string');
    expect(Object.keys(r.body.data).sort()).toEqual(['coinSymbol', 'counterparty', 'createdAt', 'exactP1x', 'feeP1x', 'grossP1x', 'id', 'netP1x', 'priceP1x', 'quantity', 'replayed', 'side', 'tickAt'].sort());
    expect(await p1x(B)).toBe(once - 5988n);

    const r2 = await request(app).post('/marketplace/coins/vault/trade').set('Authorization', tok(B)).send(govde('BUY', '0.5', k));
    expect(r2.status).toBe(200);
    expect(r2.body.data.replayed).toBe(true);
    expect(r2.body.data.id).toBe(r.body.data.id);
    expect(await p1x(B)).toBe(once - 5988n);

    const r3 = await request(app).post('/marketplace/coins/vault/trade').set('Authorization', tok(B)).send({ ...govde('BUY', '0.5'), quantity: 0.5 });
    expect(r3.status).toBe(400);
    const r4 = await request(app).post('/marketplace/coins/vault/trade').set('Authorization', tok(B)).send(govde('BUY', '0.01'));
    expect(r4.status).toBe(400);
    expect(r4.body.code ?? r4.body.error?.code).toBe('COIN_NOTIONAL_BELOW_MINIMUM');

    await tikSil();
    const r5 = await request(app).post('/marketplace/coins/vault/trade').set('Authorization', tok(B)).send(govde('SELL', '0.5'));
    expect(r5.status).toBe(409);
    expect(r5.body.code ?? r5.body.error?.code).toBe('PRICE_OFFLINE');

    const h = await request(app).get('/marketplace/coins/vault/history?limit=2').set('Authorization', tok(B));
    expect(h.status).toBe(200);
    expect(h.body.data.items).toHaveLength(2);
    expect(h.body.data.items[0].id).toBe(r.body.data.id); // en yeni önce
    expect(typeof h.body.data.next).toBe('string');
    const h2 = await request(app).get(`/marketplace/coins/vault/history?limit=2&cursor=${h.body.data.next}`).set('Authorization', tok(B));
    expect(h2.status).toBe(200);
    expect(h2.body.data.items.map((x: { id: string }) => x.id)).not.toContain(r.body.data.id);
    const tumu = await kasaTarihcesi(B, { limit: 200 });
    expect(tumu.next).toBeNull();
    expect(tumu.items.length).toBeGreaterThanOrEqual(h.body.data.items.length + h2.body.data.items.length);
    expect(tumu.items.every(x => x.counterparty === 'Vault' && typeof x.quantity === 'string')).toBe(true);
  });
  it('kimliksiz 401', async () => {
    await bayrak(SK_COIN_KASA_BAYRAGI, true);
    const r = await request(app).post('/marketplace/coins/vault/trade').send(govde('BUY', '0.5'));
    expect(r.status).toBe(401);
  });
});
