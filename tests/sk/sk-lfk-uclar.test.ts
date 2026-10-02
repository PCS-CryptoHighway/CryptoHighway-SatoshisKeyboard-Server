/**
 * LFK/Arena/Royale UÇLARI (M4, 2026-10-02) — üç küçük bağ, gerçek hesaplarla.
 * Kaynak: web W8 bulgusu (`CryptoHighwayApp-w6-birlesim/DURUM.md` "Açık (1)"),
 * S5-a′ birleşim notu 3 (`board.reader` LFK kurulu `tier/plus: null`), S5-c′
 * "Açık" (royale kaldıracı `royale.ts`te K1 sabit).
 *
 *  U1 — `GET /sk/lfk/focus/:id` AÇIK odak pozisyonunu döner: pozisyon yokken
 *       `position: null`; açılınca terminalin PositionDTO'su — kaldıraç seansa
 *       donmuş (Paragon +3 = 2,3×), `keyboard` seansın klavyesi (varsayılan
 *       yuva değil); `/me.openFocus.position` aynı; başkasının seansı 404;
 *       seans bitince `position: null`.
 *  U2 — bayrak kapalı seansın pozisyonu 1,0×, `keyboard` varsayılan yuva.
 *  U3 — `board.reader` `lfkBoard` satırları kuşanılmış klavyenin tier/plus'ını
 *       taşır (klavyesiz / süresi geçmiş deneme → null); `/me` kurulu klavyesizi
 *       Standard +0 gösterir. Üç kurul TEK yardımcıdan (`kurulaKademe`).
 *  U4 — ROYALE bayrak KAPALI: koltuk bugünkü gibi Fun 1,0× / 1 gold; anlık
 *       görüntü yazılır (null kademe, 1,0×, 1 gold); kalkış iadesi 1 gold.
 *  U5 — ROYALE bayrak AÇIK: Paragon +3 → koltuk 2,3× / 2 gold, klavyesiz 1,0× /
 *       1 gold; kalkış iadesi ÖDENEN batarya (2); görünümde `seats[].keyboard`
 *       ve `you.keyboard`; maç başlayınca terminal royale pozisyonunu koltuğun
 *       kaldıracıyla açar (2,3× ↔ 1,0×); klavye maç ortasında değişse de
 *       kaldıraç donmuş; oyun ortası iptal ÖDENEN bataryayı iade eder.
 *  U6 — göç add-only, damga tekil.
 *  U7 — DÜELLO `you.position.keyboard` maça götürülen klavye (anlık görüntüdeki
 *       kimlik), varsayılan yuva değil; klavyesiz taraf varsayılan yuva. Royale
 *       `you.position.keyboard` aynı kural (U5b).
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: fiyat okuyucular süreç başına TEST önekine yönlendirilir.
 * ⚠ Saat: `arena.saat` mock'lanır (royale); LFK uçları gerçek saati okur → tik iki zamana yazılır.
 */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient, { publisher } from '../../src/core/config/redis';
import { leaderboardQueue } from '../../src/features/leaderboard/leaderboard.queue';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_ARENA_BAYRAGI } from '../../src/features/sk-arena/arena.route';
import { lfkBoard } from '../../src/features/sk-arena/board.reader';
import { royaleKaldiraci } from '../../src/features/sk-arena/mac.klavye';
import { MAC_BATARYASI_GOLD } from '../../src/features/sk-arena/mac.rules';
import { royaleIptal, royaleTakvimi } from '../../src/features/sk-arena/royale';
import { leverageOf } from '../../src/features/sk-klavye/keyboard.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { laserCleanLedger } from '../../src/features/sk-lfk/laser-replay.rules';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { pozisyonAc, pozisyonuKapatUc } from '../../src/features/sk-terminal/terminal.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { seedSkItems } from '../../src/seed/sk-items.seed';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { tikle, yeniBellek } from '../../src/workers/sk-arena.worker';
import { resetDatabase } from '../utils/resetDatabase';

const mockSaat = { now: Date.now() };
jest.mock('../../src/features/sk-arena/arena.saat', () => ({
  arenaSimdi: () => new Date(mockSaat.now),
  saatKaydirmasiMs: () => 0,
}));
jest.mock('../../src/features/sk-onboarding/strike.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return { ...gercek, redisFiyatKaynagi: (r?: unknown) => gercek.redisFiyatKaynagi(r, `test:sk-lfk-uclar:${process.pid}`) };
});
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return { ...gercek, terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-lfk-uclar:${process.pid}`) };
});
const ONEK = `test:sk-lfk-uclar:${process.pid}`;
const kaynak = terminalFiyatKaynagi();
const PIYASALAR = ['BTC', 'ETH', 'SOL', 'JUP'] as const;
const LFK = 'SK_LFK_ENABLED';

const hesap = (k: string) => `sk_lfk_uclar_${k}_00000000001`;
const ODAK = hesap('odakk'); // U1 Paragon +3, bayrak açık
const YABANCI = hesap('yabnc'); // U1 başkasının seansı
const ODAK0 = hesap('odak0'); // U2 bayrak kapalı, Paragon +3
const KURUL_K = hesap('kurlk'); // U3 Paragon +3
const KURUL_S = hesap('kurls'); // U3 klavyesiz
const KURUL_D = hesap('kurld'); // U3 süresi geçmiş deneme
const R0 = hesap('royl0'); // U4 bayrak kapalı, Paragon +3
const RA = hesap('royla'); // U5 Paragon +3
const RB = hesap('roylb'); // U5 klavyesiz
const DA = hesap('duela'); // U7 Paragon +3
const DB = hesap('duelb'); // U7 klavyesiz
const HERKES = [ODAK, YABANCI, ODAK0, KURUL_K, KURUL_S, KURUL_D, R0, RA, RB, DA, DB];

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const get = (yol: string, uid: string) => request(app).get(yol).set('Authorization', tok(uid));
const post = (yol: string, uid: string, body: object = {}) => request(app).post(yol).set('Authorization', tok(uid)).send(body);
let anahtarNo = 0;
const simdi = () => new Date(mockSaat.now);

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(13, 31), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
}
const goldVer = (uid: string, n: number) => prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
const dolarVer = (uid: string, usd: number) =>
  applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * 100, idempotencyKey: `test:sk-lfk-uclar:${process.pid}:${uid}:${++anahtarNo}`, pool: 'MAIN' });
const klavye = (uid: string, tier: 'standard' | 'paragon' | 'ancient', plus: number, trialEndsAt: Date | null = null) =>
  prisma.$transaction((tx) => klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier, plus, equipped: true, trialEndsAt, origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'sk-lfk-uclar' }));

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

/** Fiyat tiki: arena saati (mock) VE gerçek saat — LFK uçları gerçek saati okur. */
async function tikYaz(price: number) {
  for (const m of PIYASALAR) {
    const k = `${ONEK}:${m}:1s`;
    await redisClient.zAdd(k, [{ score: mockSaat.now, value: `${mockSaat.now}:${price}` }, { score: Date.now(), value: `${Date.now()}:${price}` }]);
    await redisClient.pExpire(k, 900_000);
  }
}

/** Temiz bir LASER koşusu (sunucu replay'i) — kurul satırı doğurur. */
async function temizKosu(uid: string) {
  const s = (await post('/sk/lfk/laser/start', uid)).body.data;
  await prisma.skLfkRun.update({ where: { id: s.runId }, data: { startedAt: new Date(Date.now() - 47_000) } });
  const { ledger } = laserCleanLedger(12, 200);
  return post('/sk/lfk/laser/finish', uid, { runId: s.runId, ...ledger });
}

const PARAGON3 = leverageOf('paragon', 3); // 2,3×
let publishSpy: jest.SpyInstance;
let lbSpy: jest.SpyInstance;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  const game = await prisma.game.create({ data: { name: 'gsklfkuclar', slug: 'gsklfkuclar', description: 'lfk uclar test', status: 'ACTIVE', icon: '', gameCode: 'GSKLFKUCLAR' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'lfk uclar test', imageUrl: '', status: 'ACTIVE' } });
  await seedSkItems(prisma);
  for (const u of HERKES) await hesapAc(u);
  for (const u of HERKES) {
    await goldVer(u, 20);
    await dolarVer(u, 5_000);
  }
  for (const b of [SK_KAPI_BAYRAGI, LFK, SK_TERMINAL_BAYRAGI, SK_ARENA_BAYRAGI]) await bayrak(b, true);
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
  publishSpy = jest.spyOn(publisher, 'publish').mockImplementation(async () => 0);
  lbSpy = jest.spyOn(leaderboardQueue, 'add').mockImplementation(async () => ({}) as never);
}, 120_000);

afterAll(async () => {
  publishSpy?.mockRestore();
  lbSpy?.mockRestore();
  try {
    for (const m of PIYASALAR) await redisClient.del(`${ONEK}:${m}:1s`);
  } catch { /* teardown istemciyi kapatmış olabilir */ }
  await leaderboardQueue.close();
});

describe('U1–U2 · GET /sk/lfk/focus/:id açık odak pozisyonu', () => {
  it('U1 · pozisyon yok → null; açılınca PositionDTO (donmuş 2,3×, seansın klavyesi); /me aynı; yabancı 404; bitince null', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    try {
      mockSaat.now = Date.now();
      await tikYaz(100_000);
      const kb = await klavye(ODAK, 'paragon', 3);
      const s = (await post('/sk/lfk/focus/start', ODAK, { durationS: 300, market: 'BTC' })).body.data;
      expect([s.leverage, s.keyboardId, s.position]).toEqual([PARAGON3, kb.id, null]);

      const bos = await get(`/sk/lfk/focus/${s.sessionId}`, ODAK);
      expect([bos.status, bos.body.data.position]).toEqual([200, null]);

      const ac = await pozisyonAc(ODAK, { marketId: 'BTC', side: 'long', margin: 100, mode: 'fun', clientKey: `uclar-odak-${++anahtarNo}`, matchId: s.sessionId } as never, kaynak, new Date());
      expect(ac.yeni).toBe(true);
      // Seans içinde klavye değişir: pozisyon/seans kaldıracı donmuş kalır, klavye kimliği seansınki.
      await prisma.skKeyboard.update({ where: { id: kb.id }, data: { plus: 7 } });

      const g = await get(`/sk/lfk/focus/${s.sessionId}`, ODAK);
      expect(g.status).toBe(200);
      const p = g.body.data.position;
      expect(p).toMatchObject({ id: ac.dto.id, marketId: 'BTC', side: 'long', rulesVersion: 'SK_1', status: 'OPEN', leverage: PARAGON3, entryPrice: expect.any(Number), marginUsd: expect.any(Number) });
      expect(p.keyboard).toMatchObject({ id: kb.id, tier: 'paragon', serial: kb.serial });
      expect(p.keyboard.id).not.toBeNull(); // varsayılan yuva DEĞİL
      // Terminal listesi maç pozisyonunu göstermez (not §3.1) — tek okuma yolu bu uç.
      expect((await get('/sk/terminal/positions', ODAK)).body.open).toEqual([]);

      const me = (await get('/sk/lfk/me', ODAK)).body.data;
      expect(me.openFocus.position.id).toBe(ac.dto.id);
      expect(me.openFocus.position.leverage).toBe(PARAGON3);

      expect((await get(`/sk/lfk/focus/${s.sessionId}`, YABANCI)).status).toBe(404);

      // Seans içinde kapanan pozisyon artık "açık" değildir; yeni açılan döner.
      await tikYaz(100_000);
      await pozisyonuKapatUc(ODAK, ac.dto.id, `uclar-kapat-${++anahtarNo}`, kaynak, new Date());
      expect((await get(`/sk/lfk/focus/${s.sessionId}`, ODAK)).body.data.position).toBeNull();
      const ac2 = await pozisyonAc(ODAK, { marketId: 'BTC', side: 'short', margin: 50, mode: 'fun', clientKey: `uclar-odak-${++anahtarNo}`, matchId: s.sessionId } as never, kaynak, new Date());
      expect((await get(`/sk/lfk/focus/${s.sessionId}`, ODAK)).body.data.position).toMatchObject({ id: ac2.dto.id, side: 'short', leverage: PARAGON3 });

      await tikYaz(100_000);
      const son = await post(`/sk/lfk/focus/${s.sessionId}/end`, ODAK);
      expect([son.status, son.body.data.status, son.body.data.position]).toEqual([200, 'DONE', null]);
      expect((await get(`/sk/lfk/focus/${s.sessionId}`, ODAK)).body.data.position).toBeNull();
    } finally {
      await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    }
  });

  it('U2 · bayrak kapalı seans → pozisyon 1,0×, keyboard varsayılan yuva (Standard +0)', async () => {
    mockSaat.now = Date.now();
    await tikYaz(100_000);
    await klavye(ODAK0, 'paragon', 3);
    const s = (await post('/sk/lfk/focus/start', ODAK0, { durationS: 60, market: 'ETH' })).body.data;
    expect([s.leverage, s.keyboardId]).toEqual([1, null]);
    const ac = await pozisyonAc(ODAK0, { marketId: 'ETH', side: 'short', margin: 50, mode: 'fun', clientKey: `uclar-odak0-${++anahtarNo}`, matchId: s.sessionId } as never, kaynak, new Date());
    const p = (await get(`/sk/lfk/focus/${s.sessionId}`, ODAK0)).body.data.position;
    expect(p).toMatchObject({ id: ac.dto.id, side: 'short', leverage: 1 });
    expect(p.keyboard).toMatchObject({ id: null, tier: 'standard', plus: 0, leverage: 1 });
  });
});

describe('U3 · LFK kurulu board.reader satırında kademe', () => {
  it('lfkBoard tier/plus kuşanılmış klavyeden; klavyesiz ve bitmiş deneme null; /me klavyesizi Standard +0 gösterir', async () => {
    await klavye(KURUL_K, 'paragon', 3);
    await klavye(KURUL_D, 'ancient', 0, new Date(Date.now() - 60_000));
    for (const u of [KURUL_K, KURUL_S, KURUL_D]) expect((await temizKosu(u)).status).toBe(200);
    const now = new Date(Date.now() + 1);
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const b = await lfkBoard({ dayStart, now, viewerId: KURUL_S });
    const satir = (uid: string) => b.rows.find((r) => r.userId === uid)!;
    expect([satir(KURUL_K).tier, satir(KURUL_K).plus]).toEqual(['paragon', 3]);
    expect([satir(KURUL_S).tier, satir(KURUL_S).plus]).toEqual([null, null]);
    expect([satir(KURUL_D).tier, satir(KURUL_D).plus]).toEqual([null, null]);
    expect([b.you!.userId, b.you!.tier]).toEqual([KURUL_S, null]);

    const me = (await get('/sk/lfk/me', KURUL_S)).body.data.board;
    const ms = (uid: string) => me.rows.find((r: { userId: string }) => r.userId === uid);
    expect([ms(KURUL_K).tier, ms(KURUL_K).plus]).toEqual(['paragon', 3]);
    expect([ms(KURUL_S).tier, ms(KURUL_S).plus]).toEqual(['standard', 0]);
    expect([me.you.tier, me.you.plus]).toEqual(['standard', 0]);
  });

  it('üç kurul TEK yardımcıdan: LFK okuyucuda, Merge Fall/Arena uç katmanında `kurulaKademe`; ikinci yardımcı yok', () => {
    const KOK = join(__dirname, '../..');
    const oku = (y: string) => readFileSync(join(KOK, y), 'utf8');
    const okuyucu = oku('src/features/sk-arena/board.reader.ts');
    expect(okuyucu).toMatch(/return kurulaKademe\(await kurul\(ham, args, \(o, h\) => \(\{ \.\.\.o, score: h\.deger, runs: h\.adet \}\)\), args\.now\);/);
    expect(oku('src/features/sk-arena/arena.controller.ts')).toMatch(/kurulaKademe\(await arenaBoard\(/);
    expect(oku('src/features/sk-merge-fall/merge-fall.service.ts')).toMatch(/kurulaKademe\(await mergeFallBoard\(/);
    expect(oku('src/features/sk-lfk/lfk.klavye.ts')).not.toMatch(/export async function kurulKlavyeleri/);
    expect(oku('src/features/sk-lfk/lfk.service.ts')).not.toMatch(/kurulKlavyeleri/);
  });
});

let royaleId = '';

describe('U4–U5 · royale kaldıracı maç klavyesinden (düelloyla aynı kural)', () => {
  it('U4 · bayrak kapalı: Paragon +3 kuşanılı olsa da Fun 1,0× / 1 gold; anlık görüntü yazılır; kalkış iadesi 1 gold', async () => {
    mockSaat.now = Date.now();
    await tikYaz(100_000);
    await klavye(R0, 'paragon', 3);
    const g0 = await gold(R0);
    const j = await post('/sk/arena/royale/join', R0);
    expect(j.status).toBe(201);
    const k = await prisma.skRoyaleSeat.findUniqueOrThrow({ where: { royaleId_userId: { royaleId: j.body.id, userId: R0 } } });
    expect([k.tier, k.plus, Number(k.leverage), k.batteryGold]).toEqual([null, null, 1, MAC_BATARYASI_GOLD]);
    expect(await gold(R0)).toBe(g0 - MAC_BATARYASI_GOLD);
    expect(j.body.you.keyboard).toEqual({ tier: null, plus: null, leverage: 1, batteryGold: 1 });
    expect((await post('/sk/arena/royale/leave', R0)).body).toEqual({ removed: true, refunded: true });
    expect(await gold(R0)).toBe(g0);
  });

  it('U5a · bayrak açık: Paragon +3 koltuğu 2,3× / 2 gold, klavyesiz 1,0× / 1 gold; kalkış iadesi ÖDENEN batarya; görünümde klavyeler', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    mockSaat.now += 1_000;
    await tikYaz(100_000);
    await klavye(RA, 'paragon', 3);
    const gA = await gold(RA);
    const gB = await gold(RB);

    expect((await post('/sk/arena/royale/join', RA)).status).toBe(201);
    expect(await gold(RA)).toBe(gA - 2);
    expect((await post('/sk/arena/royale/leave', RA)).body).toEqual({ removed: true, refunded: true });
    expect(await gold(RA)).toBe(gA); // ödenen 2 gold geri, K1'in 1'i değil

    mockSaat.now += 1_000;
    const ja = await post('/sk/arena/royale/join', RA);
    const jb = await post('/sk/arena/royale/join', RB);
    expect([ja.status, jb.status]).toEqual([201, 201]);
    royaleId = jb.body.id;
    expect(await gold(RA)).toBe(gA - 2);
    expect(await gold(RB)).toBe(gB - MAC_BATARYASI_GOLD);
    const koltuk = (uid: string) => prisma.skRoyaleSeat.findUniqueOrThrow({ where: { royaleId_userId: { royaleId, userId: uid } } });
    const ka = await koltuk(RA);
    const kb = await koltuk(RB);
    expect([ka.tier, ka.plus, Number(ka.leverage), ka.batteryGold]).toEqual(['paragon', 3, PARAGON3, 2]);
    expect([kb.tier, kb.plus, Number(kb.leverage), kb.batteryGold]).toEqual([null, null, 1, 1]);

    const v = await get(`/sk/arena/royale/${royaleId}`, RA);
    expect(v.body.you.keyboard).toEqual({ tier: 'paragon', plus: 3, leverage: PARAGON3, batteryGold: 2 });
    const sk = (uid: string) => v.body.seats.find((s: { userId: string }) => s.userId === uid).keyboard;
    expect(sk(RA)).toEqual({ tier: 'paragon', plus: 3, leverage: PARAGON3, batteryGold: 2 });
    expect(sk(RB)).toEqual({ tier: null, plus: null, leverage: 1, batteryGold: 1 });
  });

  it('U5b · maç başlar: terminal royale pozisyonunu koltuğun kaldıracıyla açar (2,3× ↔ 1,0×); klavye değişse de donmuş', async () => {
    const t = royaleTakvimi(new Date(mockSaat.now - 2_000));
    mockSaat.now = t.slotAt.getTime();
    await tikYaz(100_000);
    expect((await tikle(kaynak, simdi(), yeniBellek(mockSaat.now))).royale).toBe(1);
    expect((await prisma.skRoyale.findUniqueOrThrow({ where: { id: royaleId } })).status).toBe('LIVE');

    // Maç ortasında kuşanılı klavye güçlenir → koltuğun kaldıracı DEĞİŞMEZ.
    const kbA = await prisma.skKeyboard.findFirstOrThrow({ where: { userId: RA, equipped: true } });
    await prisma.skKeyboard.update({ where: { id: kbA.id }, data: { plus: 9 } });
    expect(await royaleKaldiraci(royaleId, RA)).toBe(PARAGON3);
    expect(await royaleKaldiraci(royaleId, RB)).toBe(1);
    expect(await royaleKaldiraci(royaleId, R0)).toBeNull(); // koltuğu yok

    const pa = await pozisyonAc(RA, { marketId: t.market, side: 'long', margin: 100, mode: 'fun', clientKey: `uclar-royale-${++anahtarNo}`, matchId: royaleId } as never, kaynak, simdi());
    const pb = await pozisyonAc(RB, { marketId: t.market, side: 'short', margin: 100, mode: 'fun', clientKey: `uclar-royale-${++anahtarNo}`, matchId: royaleId } as never, kaynak, simdi());
    expect([pa.yeni, pa.dto.leverage, pb.yeni, pb.dto.leverage]).toEqual([true, PARAGON3, true, 1]);
    expect((await prisma.skRoyaleSeat.findUniqueOrThrow({ where: { royaleId_userId: { royaleId, userId: RA } } })).keyboardId).toBe(kbA.id);
    const v = await get(`/sk/arena/royale/${royaleId}`, RA);
    expect(v.body.you.position).toMatchObject({ id: pa.dto.id, leverage: PARAGON3 });
    expect(v.body.you.position.keyboard).toMatchObject({ id: kbA.id, tier: 'paragon', serial: kbA.serial });
    const vb = await get(`/sk/arena/royale/${royaleId}`, RB);
    expect(vb.body.you.position.keyboard).toMatchObject({ id: null, tier: 'standard', plus: 0 });
    expect(v.body.seats.every((x: Record<string, unknown>) => !('_keyboardId' in x))).toBe(true);
  });

  it('U5c · oyun ortası iptal: ayaktaki koltuklara ÖDENEN batarya (RA 2, RB 1) iade edilir', async () => {
    const gA = await gold(RA);
    const gB = await gold(RB);
    expect(await royaleIptal(royaleId, simdi(), 'test')).toBe(true);
    expect(await gold(RA)).toBe(gA + 2);
    expect(await gold(RB)).toBe(gB + 1);
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
  });
});

describe('U7 · düello pozisyonunun klavyesi maça götürülen klavye', () => {
  it('Paragon +3 tarafı: anlık görüntüde kimlik, you.position.keyboard o klavye (2,3×); klavyesiz taraf varsayılan yuva', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    try {
      mockSaat.now += 1_000;
      await tikYaz(100_000);
      const kb = await klavye(DA, 'paragon', 3);
      expect((await post('/sk/arena/queue', DA, { durationS: 60, market: 'BTC' })).status).toBe(201);
      expect((await post('/sk/arena/queue', DB, { durationS: 60, market: 'BTC' })).status).toBe(201);
      expect((await tikle(kaynak, simdi(), yeniBellek(mockSaat.now))).eslesen).toBe(1);
      const d = await prisma.skDuel.findFirstOrThrow({ where: { status: 'LIVE', OR: [{ aUserId: DA }, { bUserId: DA }] } });
      const benA = d.aUserId === DA;
      expect([benA ? d.aKeyboardId : d.bKeyboardId, benA ? d.bKeyboardId : d.aKeyboardId]).toEqual([kb.id, null]);

      // Maç ortasında kuşanılı klavye güçlenir: pozisyon kaldıracı donmuş, klavye kimliği aynı.
      await prisma.skKeyboard.update({ where: { id: kb.id }, data: { plus: 8 } });
      const pa = await pozisyonAc(DA, { marketId: 'BTC', side: 'long', margin: 100, mode: 'fun', clientKey: `uclar-duel-${++anahtarNo}`, matchId: d.id } as never, kaynak, simdi());
      const pb = await pozisyonAc(DB, { marketId: 'BTC', side: 'short', margin: 100, mode: 'fun', clientKey: `uclar-duel-${++anahtarNo}`, matchId: d.id } as never, kaynak, simdi());
      expect([pa.dto.leverage, pb.dto.leverage]).toEqual([PARAGON3, 1]);

      const ga = await get(`/sk/arena/duel/${d.id}`, DA);
      expect(ga.body.you.position).toMatchObject({ id: pa.dto.id, leverage: PARAGON3 });
      expect(ga.body.you.position.keyboard).toMatchObject({ id: kb.id, tier: 'paragon', serial: kb.serial });
      expect(ga.body.you.keyboard).toEqual({ tier: 'paragon', plus: 3, leverage: PARAGON3, batteryGold: 2 }); // DTO biçimi değişmedi
      const gb = await get(`/sk/arena/duel/${d.id}`, DB);
      expect(gb.body.you.position.keyboard).toMatchObject({ id: null, tier: 'standard', plus: 0, leverage: 1 });
    } finally {
      await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    }
  });
});

describe('U6 · göç add-only', () => {
  const KOK = join(__dirname, '../..');
  const sql = readFileSync(join(KOK, 'prisma/migrations/20261011200000_sk_royale_klavye/migration.sql'), 'utf8');
  const kod = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

  it('yalnız IF NOT EXISTS boş-olabilir sütun; DROP/RENAME/veri yazımı yok; damga tekil', () => {
    expect(kod).not.toMatch(/\bDROP\b|\bRENAME\b|\bALTER\s+COLUMN\b|\bSET\s+NOT\s+NULL\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bUPDATE\s+"|NOT NULL/i);
    const eklemeler = kod.match(/ADD COLUMN[^\n;]*/g) ?? [];
    expect(eklemeler.length).toBe(7); // SkRoyaleSeat 5 + SkDuel 2
    for (const e of eklemeler) expect(e).toMatch(/^ADD COLUMN IF NOT EXISTS "(tier|plus|leverage|batteryGold|keyboardId|aKeyboardId|bKeyboardId)"/);
    const damgalar = readdirSync(join(KOK, 'prisma/migrations')).filter((d) => /^\d{14}_/.test(d)).map((d) => d.slice(0, 14));
    expect(new Set(damgalar).size).toBe(damgalar.length);
  });
});
