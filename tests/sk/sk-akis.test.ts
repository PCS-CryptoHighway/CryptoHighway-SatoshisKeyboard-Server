/**
 * `/sk/flow/*` — perps akışı (M3 · S4-D, 2026-09-28; M3-MIMARI-NOTU §5.6 · §7)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  F1 — KAPALI DOĞAR + EŞİK: `SK_FLOW_ENABLED` kapalıyken üç uç 404. Eşik
 *       tek değişkenden (başlangıç paketi × Fun kaldıracı ÷ 10 = 1.000 $),
 *       `≥`: 999,99 $ akışa girmez, 1.000 $ girer; terminalin eski ucu
 *       (`/sk/terminal/flow`) AYNI eşiği okur.
 *  F2 — ANONİM: satır anahtar kümesi BİREBİR (kimlik alanı yok); `id`
 *       pozisyon kimliği değil, geri çözülmez; boyut tam değil BANT.
 *  F3 — DÜRÜST BOŞ HÂL + KAPSAM: kimse yokken items boş, liq10m 0;
 *       Classic (CH_13) büyük satır, küçük SK satırı ve likidasyon olmayan
 *       kapanış akışa girmez; totals yalnız SAYI taşır.
 *  F4 — GÖZCÜ LİKİDASYONU: gerçek yol (`pozisyonuKapat` 'liquidation') →
 *       `sk:update` kanalına `sk:flow` karesi; büyükse `chat: 'world'`,
 *       küçükse sohbet yok ama liq10m sayar; `/sk/flow/liquidations` listeler;
 *       büyük açılış kare atar, küçük açılış atmaz.
 *
 * ⚠ YAYIN CANLI KANALA ÇIKMAZ: pub/sub Redis db'sinden bağımsızdır (sunucu
 *   geneli); `publisher.publish` casusla yakalanır, gerçek kanala gitmez —
 *   test karesi başka oturumların canlı sunucularına sızmasın.
 * ⚠ FİYAT CANLI ANAHTARA YAZILMAZ: `terminal.fiyat` süreç başına test öneki.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient, { publisher } from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_YAYIN_KANALI } from '../../src/features/sk/sk.yayin';
import { BASLANGIC_PAKETI_DOLAR } from '../../src/features/sk-cekirdek/para.rules';
import { AKIS_ESIK_KODU, AKIS_ESIK_USD, anonimKimlik, boyutBandi } from '../../src/features/sk-akis/akis.rules';
import { akis, akisKaresi } from '../../src/features/sk-akis/akis.service';
import { SK_FLOW_BAYRAGI } from '../../src/features/sk-akis/akis.route';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { FUN_KALDIRACI } from '../../src/features/sk-terminal/terminal.rules';
import { pozisyonuKapat } from '../../src/features/sk-terminal/terminal.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-akis:${process.pid}`),
  };
});
const ONEK = `test:sk-akis:${process.pid}`;

/** Ortak sözleşme (web K10 + iOS I4-D) — anahtar kümeleri birebir. */
const DTO = {
  akis: ['threshold', 'items', 'liq10m', 'windowMs', 'at'],
  esik: ['usd', 'op', 'sourceCode'],
  satir: ['id', 'kind', 'marketId', 'side', 'mode', 'leverage', 'band', 'at'],
  bant: ['minUsd', 'maxUsd'],
  liq: ['longs', 'shorts', 'count'],
  toplam: ['threshold', 'open', 'byMarket', 'liq10m', 'windowMs', 'at'],
  acik: ['count', 'longs', 'shorts'],
  pazar: ['marketId', 'longs', 'shorts'],
  likidasyonlar: ['threshold', 'items', 'sinceMs', 'at'],
  kare: ['kind', 'id', 'large', 'marketId', 'side', 'leverage', 'band', 'chat', 'tur', 'at'],
} as const;
/** Satırda ASLA olmayacak alanlar (kimlik ya da tam boyut). */
const YASAK = ['userId', 'username', 'handle', 'user', 'positionId', 'sizeUsd', 'marginUsd', 'entryPrice'];

const anahtarlar = (o: object) => Object.keys(o).sort();
const kume = (a: readonly string[]) => [...a].sort();

const A = 'sk_akis_player_a_000000001';
const B = 'sk_akis_player_b_000000001';
const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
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
  await createMemoryCore(id);
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 50, 0, 'EARNED', 'UNKNOWN'));
  await applyMutation({
    userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 50_000 * 100,
    idempotencyKey: `test:sk-akis:${process.pid}:${id}:${++anahtarNo}`, pool: 'MAIN',
  });
}

async function tikYaz(sym: string, price: number, at = Date.now()) {
  const k = `${ONEK}:${sym}:1s`;
  await redisClient.zAdd(k, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(k, 120_000);
}

async function tikSil() {
  for (const s of ['BTC', 'ETH', 'SOL', 'JUP']) await redisClient.del(`${ONEK}:${s}:1s`);
}

async function ac(uid: string, marketId: string, side: 'long' | 'short', margin: number): Promise<string> {
  await tikYaz(marketId, 100_000);
  const r = await request(app)
    .post('/sk/terminal/positions')
    .set('Authorization', tok(uid))
    .send({ marketId, side, margin, mode: 'fun', clientKey: `akis-${uid}-${++anahtarNo}` });
  expect(r.status).toBe(201);
  return r.body.id as string;
}

async function hepsiniKapat() {
  const acik = await prisma.activeMission.findMany({ where: { status: 'OPEN', rulesVersion: 'SK_1' } });
  for (const r of acik) await pozisyonuKapat(r.id, 100_000, new Date(), 'manual');
}

const al = (uid: string, yol: string) => request(app).get(yol).set('Authorization', tok(uid));

/** Yakalanan `sk:flow` kareleri (kanal + gövde). */
let yayinlar: { kanal: string; kare: any }[] = [];
const akisKareleri = () => yayinlar.filter((y) => y.kanal === SK_YAYIN_KANALI && y.kare?.payload?.tur === 'sk:flow');

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gska', slug: 'gska', description: 'akis test', status: 'ACTIVE', icon: '', gameCode: 'GSKA' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'akis test', imageUrl: '', status: 'ACTIVE' },
  });
  for (const u of [A, B]) await hesapAc(u);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_TERMINAL_BAYRAGI, true);
}, 60_000);

beforeEach(async () => {
  await bayrak(SK_FLOW_BAYRAGI, true);
  yayinlar = [];
  jest.spyOn(publisher, 'publish').mockImplementation(async (kanal: any, mesaj: any) => {
    try { yayinlar.push({ kanal: String(kanal), kare: JSON.parse(String(mesaj)) }); } catch { /* yalnız JSON kareler */ }
    return 0;
  });
});

afterEach(async () => {
  await hepsiniKapat();
  await tikSil();
  jest.restoreAllMocks();
});

afterAll(async () => {
  if (redisClient.isOpen) {
    await tikSil();
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('F1 · kapalı doğar + eşik', () => {
  it('SK_FLOW_ENABLED kapalı → üç uç 404', async () => {
    await bayrak(SK_FLOW_BAYRAGI, false);
    for (const y of ['/sk/flow', '/sk/flow/totals', '/sk/flow/liquidations']) {
      expect((await al(A, y)).status).toBe(404);
    }
  });

  it('eşik = başlangıç paketi × Fun kaldıracı ÷ 10 = 1.000 $, kaynak izi EPMAMFDP', async () => {
    expect(AKIS_ESIK_USD).toBe(Math.round(BASLANGIC_PAKETI_DOLAR * FUN_KALDIRACI / 10));
    expect(AKIS_ESIK_USD).toBe(1_000);
    const r = await al(A, '/sk/flow');
    expect(r.status).toBe(200);
    expect(r.body.threshold).toEqual({ usd: 1_000, op: 'gte', sourceCode: AKIS_ESIK_KODU });
    expect(AKIS_ESIK_KODU).toBe('EPMAMFDP');
  });

  it('≥: 999,99 $ girmez, 1.000 $ girer — terminalin eski ucu aynı eşiği okur', async () => {
    await ac(A, 'BTC', 'long', 999.99);
    let r = await al(A, '/sk/flow');
    expect(r.body.items).toEqual([]);
    expect((await al(A, '/sk/terminal/flow')).body.items).toEqual([]);

    await hepsiniKapat();
    await ac(A, 'BTC', 'long', 1_000);
    r = await al(A, '/sk/flow');
    expect(r.body.items).toHaveLength(1);
    expect(r.body.items[0].band).toEqual({ minUsd: 1_000, maxUsd: 10_000 });
    const eski = await al(A, '/sk/terminal/flow');
    expect(eski.status).toBe(200);
    expect(eski.body.items).toHaveLength(1); // M1-D sözleşmesi kalır, eşik ortak
  });
});

describe('F2 · anonim', () => {
  it('satır anahtar kümesi birebir; kimlik alanı yok; id pozisyon kimliği değil; boyut bant', async () => {
    const id = await ac(B, 'ETH', 'short', 12_345);
    const r = await al(A, '/sk/flow');
    expect(anahtarlar(r.body)).toEqual(kume(DTO.akis));
    expect(anahtarlar(r.body.threshold)).toEqual(kume(DTO.esik));
    expect(anahtarlar(r.body.liq10m)).toEqual(kume(DTO.liq));
    expect(r.body.items).toHaveLength(1);
    const s = r.body.items[0];
    expect(anahtarlar(s)).toEqual(kume(DTO.satir));
    expect(anahtarlar(s.band)).toEqual(kume(DTO.bant));
    for (const y of YASAK) expect(s).not.toHaveProperty(y);
    const govde = JSON.stringify(r.body);
    expect(govde).not.toContain(id);
    expect(govde).not.toContain(B);
    expect(govde).not.toContain('12345');
    expect(s).toMatchObject({ id: anonimKimlik(id), kind: 'open', marketId: 'ETH', side: 'short', mode: 'fun', leverage: 1 });
    expect(s.band).toEqual({ minUsd: 10_000, maxUsd: 100_000 });
    expect(s.id).toMatch(/^[0-9a-f]{16}$/);
  });

  it('bantlar onluk: eşik altı null, 1M ve üstü açık uç', () => {
    expect(boyutBandi(999.99)).toBeNull();
    expect(boyutBandi(1_000)).toEqual({ minUsd: 1_000, maxUsd: 10_000 });
    expect(boyutBandi(99_999)).toEqual({ minUsd: 10_000, maxUsd: 100_000 });
    expect(boyutBandi(100_000)).toEqual({ minUsd: 100_000, maxUsd: 1_000_000 });
    expect(boyutBandi(5_000_000)).toEqual({ minUsd: 1_000_000, maxUsd: null });
  });
});

describe('F3 · dürüst boş hâl + kapsam', () => {
  it('kimse yokken: items boş, liq10m 0, totals 0 — sayı uydurulmaz', async () => {
    const r = await al(A, '/sk/flow');
    expect(r.body.items).toEqual([]);
    const t = await al(A, '/sk/flow/totals');
    expect(anahtarlar(t.body)).toEqual(kume(DTO.toplam));
    expect(t.body.open).toEqual({ count: 0, longs: 0, shorts: 0 });
    expect(t.body.byMarket).toEqual([]);
  });

  it('Classic CH_13 büyük satır, küçük SK satırı, manuel kapanış akışa girmez; totals yalnız sayı', async () => {
    await prisma.activeMission.create({
      data: { userId: A, symbol: 'BTC', side: 'REINFORCE', deploymentIndex: '100000', energyP1x: '500000000', baseEnergy: '5000000' },
    });
    await ac(A, 'SOL', 'long', 50); // küçük
    const kapanan = await ac(B, 'SOL', 'long', 2_000);
    await pozisyonuKapat(kapanan, 100_000, new Date(), 'manual');
    await ac(B, 'BTC', 'short', 3_000);

    const r = await al(A, '/sk/flow');
    expect(r.body.items.map((s: any) => [s.marketId, s.side, s.kind])).toEqual([['BTC', 'short', 'open']]);
    const t = await al(A, '/sk/flow/totals');
    expect(t.body.open).toEqual({ count: 1, longs: 0, shorts: 1 });
    expect(t.body.byMarket).toEqual([{ marketId: 'BTC', longs: 0, shorts: 1 }]);
    for (const p of t.body.byMarket) expect(anahtarlar(p)).toEqual(kume(DTO.pazar));
    expect(JSON.stringify(t.body)).not.toContain('3000');
    await prisma.activeMission.deleteMany({ where: { rulesVersion: 'CH_13' } });
  });
});

describe('F4 · gözcü likidasyonu → sk:flow + dünya sohbeti', () => {
  it('büyük likidasyon: kare chat=world, liquidations listeler, liq10m sayar', async () => {
    const id = await ac(A, 'SOL', 'long', 4_000);
    const acilis = akisKareleri();
    expect(acilis).toHaveLength(1);
    expect(acilis[0].kare.payload).toMatchObject({ kind: 'open', large: true, chat: null, id: anonimKimlik(id) });

    yayinlar = [];
    const k = await pozisyonuKapat(id, 1, new Date(), 'liquidation');
    expect(k).not.toBeNull();
    const kareler = akisKareleri();
    expect(kareler).toHaveLength(1);
    const { kare } = kareler[0];
    expect(kare.type).toBe('sk:update');
    expect(anahtarlar(kare.payload)).toEqual(kume(DTO.kare));
    expect(kare.payload).toMatchObject({
      tur: 'sk:flow', kind: 'liquidation', id: anonimKimlik(id), large: true, marketId: 'SOL', side: 'long', chat: 'world',
      band: { minUsd: 1_000, maxUsd: 10_000 },
    });
    expect(JSON.stringify(kare)).not.toContain(A);

    const l = await al(B, '/sk/flow/liquidations');
    expect(anahtarlar(l.body)).toEqual(kume(DTO.likidasyonlar));
    expect(l.body.items).toHaveLength(1);
    expect(l.body.items[0]).toMatchObject({ id: anonimKimlik(id), kind: 'liquidation', marketId: 'SOL', side: 'long' });

    const f = await al(B, '/sk/flow');
    expect(f.body.items.map((s: any) => s.kind)).toEqual(['liquidation']);
    expect(f.body.liq10m).toEqual({ longs: 4_000, shorts: 0, count: 1 });
  });

  it('küçük likidasyon: kare var (liq10m değişti) ama sohbet yok, listeye girmez; küçük açılış kare atmaz', async () => {
    const id = await ac(B, 'ETH', 'short', 20);
    expect(akisKareleri()).toHaveLength(0);
    await pozisyonuKapat(id, 10_000_000, new Date(), 'liquidation');
    const kareler = akisKareleri();
    expect(kareler).toHaveLength(1);
    expect(kareler[0].kare.payload).toMatchObject({ kind: 'liquidation', large: false, chat: null, band: null });
    const f = await akis();
    expect(f.items.filter((s) => s.kind === 'liquidation')).toHaveLength(1); // yalnız önceki büyük
    expect(f.liq10m.count).toBe(2);
    expect(f.liq10m.shorts).toBe(20);
  });

  it('UPDATED ve Classic satır kare üretmez; kare kurulamazsa fırlatmaz', () => {
    const r = { id: 'x', rulesVersion: 'SK_1', skMode: 'FUN', symbol: 'BTC', side: 'REINFORCE', energyP1x: '500000', baseEnergy: '500000', status: 'OPEN', closeReason: null } as any;
    expect(akisKaresi('UPDATED', r)).toBeNull();
    expect(akisKaresi('CREATED', { ...r, rulesVersion: 'CH_13' })).toBeNull();
    expect(akisKaresi('CREATED', { ...r, skMode: null })).toBeNull();
    expect(akisKaresi('CREATED', r)).toMatchObject({ kind: 'open', large: true });
    expect(akisKaresi('CLOSED', { ...r, status: 'CLOSED', closeReason: 'MANUAL' })).toMatchObject({ kind: 'close', chat: null });
  });
});
