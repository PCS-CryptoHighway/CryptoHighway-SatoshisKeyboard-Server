/**
 * `/sk/arena/*` + worker — iki GERÇEK hesap düello ve 2 koltuklu royale, uçtan uca
 * (M4 · S5-c, 2026-09-29; `M4-MIMARI-NOTU.md` §2.3 · §4.2 · §4.5 · §7 · §9 D5 D6 D7)
 *
 *  R1  — KAPALI DOĞAR: `SK_ARENA_ENABLED` kapalıyken her uç 404.
 *  R2  — OFFLINE (vektör arena.yeni.offline-409-01): tik yokken kuyruk 409
 *        MARKET_OFFLINE; kuyruktaki çift fiyat yokken EŞLEŞMEZ, fiyat gelince eşleşir.
 *  R3  — kuruluş: SkDuel LIVE · iki MAIN −1.000 $ · iki batarya −1 gold · kuyruk boş ·
 *        `sk:arena matched` iki oyuncuya.
 *  R4  — matchId köprüsü (terminal): 201, cüzdan ve gold DEĞİŞMEZ, satır DUEL ·
 *        terminal listesi maç satırını GÖSTERMEZ · maç başına tek açık 409 ·
 *        yanlış piyasa 409 · başkasının maçı 404.
 *  R5  — tik: equity iki tarafa yazılır, görünüm canlı PnL.
 *  R6  — bitiş: DONE · outcome A · ELO toplamı 0 (+16/−16) · gold 10/0 · puan 100/10 ·
 *        PARA KORUNUMU (Σ MAIN farkı = Σ(ödeme − teminat)) · derece/lig · board · geçmiş.
 *  R7  — pes etme: FORFEIT_B, gold ve puan 0, ELO toplamı 0; fiyat yokken 409 (maç açık kalır).
 *  R8  — kopuş ≥ 60 s → VOID + iki tarafa iade; açık pozisyon ilk canlı tikte kapanır, ödeme yok.
 *  R9  — royale iptal (vektör arena.yeni.royale-iptal-01): 1 koltuk → CANCELLED + iade.
 *  R10 — 2 koltuklu royale: kalk/iade/yeniden otur (ikinci stake) → LIVE → 60 s → düşük
 *        equity 2. (30 gold · 400 puan · rare), kalan 1. (50 · 600 · epic) → DONE; korunum.
 *  R11 — worker nabzı `/health` okuyucusunda alive.
 *  R12 — saf kurallar: nakit, pencere, delta korunumu, saat kaydırması yalnız üretim dışı.
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: `terminal.fiyat` süreç başına TEST önekine yönlendirilir.
 * ⚠ Saat: `arena.saat` mock'lanır (`mockSaat.now`); terminal REST'i gerçek saati okur,
 *   bu yüzden tik iki zamana da yazılır ve sahte saat yalnız İLERİ gider.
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
import { ARENA, eloDelta } from '../../src/features/sk-arena/arena.rules';
import { SK_ARENA_BAYRAGI } from '../../src/features/sk-arena/arena.route';
import { duelloPiyasasi } from '../../src/features/sk-arena/duel';
import { EN_AZ_TEMINAT_P1X, KOPUS_VOID_MS, MAC_BANKROLU_P1X, MAC_BATARYASI_GOLD, eslesmeAraligi, nakitP1x, pnlYuzdesi } from '../../src/features/sk-arena/mac.rules';
import { duelloDeltalari } from '../../src/features/sk-arena/rating';
import { royaleTakvimi } from '../../src/features/sk-arena/royale';
import { checkSkArenaWorker } from '../../src/features/health/health.servise';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { pozisyonAc } from '../../src/features/sk-terminal/terminal.service';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { SK_ARENA_HEARTBEAT_KEY, tikle, yeniBellek } from '../../src/workers/sk-arena.worker';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const mockSaat = { now: Date.now() };
jest.mock('../../src/features/sk-arena/arena.saat', () => ({
  arenaSimdi: () => new Date(mockSaat.now),
  saatKaydirmasiMs: () => 0,
}));
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-arena:${process.pid}`),
  };
});
const ONEK = `test:sk-arena:${process.pid}`;
const kaynak = terminalFiyatKaynagi();
const PIYASALAR = ['BTC', 'ETH', 'SOL', 'JUP'] as const;

const A = 'sk_arena_player_a_000000000001';
const B = 'sk_arena_player_b_000000000001';
const C = 'sk_arena_player_c_000000000001';
const G = 'sk_arena_player_g_000000000001'; // gold'suz

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
let anahtarNo = 0;
const simdi = () => new Date(mockSaat.now);
const ilerle = (ms: number) => {
  mockSaat.now += ms;
};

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
}
const goldVer = (uid: string, n: number) => prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
const dolarVer = (uid: string, usd: number) =>
  applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * 100, idempotencyKey: `test:sk-arena:${process.pid}:${uid}:${++anahtarNo}`, pool: 'MAIN' });

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}
async function main(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

/** Tik iki saate de yazılır (sahte arena saati + terminal REST'inin gerçek saati). */
async function tikYaz(price: number) {
  for (const s of PIYASALAR) {
    const k = `${ONEK}:${s}:1s`;
    await redisClient.zAdd(k, [{ score: mockSaat.now, value: `${mockSaat.now}:${price}` }, { score: Date.now(), value: `${Date.now()}:${price}` }]);
    await redisClient.pExpire(k, 600_000);
  }
}
async function tikSil() {
  for (const s of PIYASALAR) await redisClient.del(`${ONEK}:${s}:1s`);
}

const yayinlar: Array<{ kind: string; matchId: string; yon?: { room?: string; to?: string[] } }> = [];
let publishSpy: jest.SpyInstance;

const get = (uid: string, yol: string) => request(app).get(`/sk/arena${yol}`).set('Authorization', tok(uid));
const post = (uid: string, yol: string, govde: object = {}) => request(app).post(`/sk/arena${yol}`).set('Authorization', tok(uid)).send(govde);
const del = (uid: string, yol: string) => request(app).delete(`/sk/arena${yol}`).set('Authorization', tok(uid));
const pozisyonAcRest = (uid: string, govde: Record<string, unknown>) =>
  request(app).post('/sk/terminal/positions').set('Authorization', tok(uid)).send({ mode: 'fun', clientKey: `arena-${uid}-${++anahtarNo}`, ...govde });

/** Σ MAIN farkı = Σ(ödeme − teminat) maç satırlarından (para korunumu). */
async function macSatirNeti(matchId: string): Promise<number> {
  const rows = await prisma.activeMission.findMany({ where: { matchId }, select: { baseEnergy: true, payoutP1x: true, status: true } });
  return rows.reduce((n, r) => n + (r.status === 'CLOSED' ? Number(r.payoutP1x ?? 0) : 0) - Number(r.baseEnergy), 0);
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  for (const u of [A, B, C, G]) await hesapAc(u);
  const game = await prisma.game.create({ data: { name: 'gska', slug: 'gska', description: 'arena test', status: 'ACTIVE', icon: '', gameCode: 'GSKA' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'arena test', imageUrl: '', status: 'ACTIVE' } });
  for (const u of [A, B, C]) await goldVer(u, 5);
  for (const u of [A, B, C, G]) await dolarVer(u, 5_000);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_TERMINAL_BAYRAGI, true);
  publishSpy = jest.spyOn(publisher, 'publish').mockImplementation(async (kanal, mesaj) => {
    if (String(kanal) === SK_YAYIN_KANALI) {
      const k = JSON.parse(String(mesaj));
      if (k.payload?.tur === 'sk:arena') yayinlar.push({ kind: k.payload.kind, matchId: k.payload.matchId, yon: k.yon });
    }
    return 0;
  });
}, 60_000);

afterAll(async () => {
  publishSpy?.mockRestore();
  try { await tikSil(); } catch { /* teardown istemciyi kapatmış olabilir; test anahtarları 10 dk'da düşer */ }
});

beforeEach(async () => {
  await bayrak(SK_ARENA_BAYRAGI, true);
});

const PIYASA = () => duelloPiyasasi(simdi());
let duelId = '';

describe('R1 · kapalı doğar', () => {
  it('SK_ARENA_ENABLED kapalıyken her uç 404', async () => {
    await bayrak(SK_ARENA_BAYRAGI, false);
    for (const [m, yol] of [['get', '/me'], ['post', '/queue'], ['get', '/royale'], ['post', '/royale/join'], ['get', '/board']] as const) {
      const r = m === 'get' ? await get(A, yol) : await post(A, yol, { durationS: 60 });
      expect([yol, r.status]).toEqual([yol, 404]);
    }
  });
});

describe('R2 · OFFLINE (arena.yeni.offline-409-01)', () => {
  it('tik yokken kuyruğa girilmez: 409 MARKET_OFFLINE', async () => {
    await tikSil();
    const r = await post(A, '/queue', { durationS: 60 });
    expect([r.status, r.body.code]).toEqual([409, 'MARKET_OFFLINE']);
    expect(r.body.details.marketId).toBe(PIYASA());
    expect(await prisma.skArenaQueue.count()).toBe(0);
  });

  it('kuyruktaki çift fiyat yokken eşleşmez; fiyat gelince eşleşir', async () => {
    await tikYaz(100_000);
    expect((await post(A, '/queue', { durationS: 60 })).status).toBe(201);
    const qb = await post(B, '/queue', { durationS: 60 });
    expect(qb.status).toBe(201);
    expect(qb.body).toMatchObject({ inQueue: true, durationS: 60, elo: ARENA.eloStart, windowElo: eslesmeAraligi(0), queued: 2 });
    expect(yayinlar.filter((y) => y.kind === 'queued' && y.yon?.to?.includes(B))).toHaveLength(1);

    await tikSil();
    const bellek = yeniBellek(mockSaat.now);
    const kor = await tikle(kaynak, simdi(), bellek);
    expect(kor.eslesen).toBe(0);
    expect(await prisma.skArenaQueue.count()).toBe(2);
    expect(await prisma.skDuel.count()).toBe(0);
  });
});

describe('R3 · kuruluş', () => {
  it('eşleşme: SkDuel LIVE, iki stake, iki batarya, kuyruk boş, matched iki oyuncuya', async () => {
    const mainA = await main(A);
    const mainB = await main(B);
    const goldA = await gold(A);
    await tikYaz(100_000);
    const ozet = await tikle(kaynak, simdi(), yeniBellek(mockSaat.now));
    expect(ozet.eslesen).toBe(1);
    const d = await prisma.skDuel.findFirstOrThrow();
    duelId = d.id;
    expect([d.status, d.durationS, d.market, Number(d.bankrollP1x)]).toEqual(['LIVE', 60, PIYASA(), MAC_BANKROLU_P1X]);
    expect(new Set([d.aUserId, d.bUserId])).toEqual(new Set([A, B]));
    expect(d.endsAt.getTime() - d.startedAt.getTime()).toBe(60_000);
    expect(await main(A)).toBe(mainA - MAC_BANKROLU_P1X);
    expect(await main(B)).toBe(mainB - MAC_BANKROLU_P1X);
    expect(await gold(A)).toBe(goldA - MAC_BATARYASI_GOLD);
    expect(await prisma.skArenaQueue.count()).toBe(0);
    const m = yayinlar.find((y) => y.kind === 'matched');
    expect(m).toBeDefined();
    expect([m!.matchId, m!.yon?.room, new Set(m!.yon?.to)]).toEqual([d.id, `sk:match:${d.id}`, new Set([A, B])]);
    const me = await get(A, '/me');
    expect(me.status).toBe(200);
    expect(me.body.duelId).toBe(d.id);
    expect(me.body.rating).toEqual({ elo: 1200, league: { id: 'iron', name: 'Iron', from: 1100 }, wins: 0, losses: 0, draws: 0 });
  });

  it('süren maçı olan kuyruğa giremez (ARENA_BUSY); royale koltuğu da alamaz', async () => {
    const r = await post(A, '/queue', { durationS: 60 });
    expect([r.status, r.body.code, r.body.details.duelId]).toEqual([409, 'ARENA_BUSY', duelId]);
    const k = await post(A, '/royale/join');
    expect([k.status, k.body.code]).toEqual([409, 'ARENA_BUSY']);
  });
});

describe('R4 · matchId köprüsü (terminal)', () => {
  it('maç pozisyonu: 201, cüzdan/gold değişmez, satır DUEL, terminal listesinde yok', async () => {
    const mainA = await main(A);
    const goldA = await gold(A);
    const r = await pozisyonAcRest(A, { marketId: PIYASA(), side: 'long', margin: 1_000, matchId: duelId });
    expect([r.status, r.body.marginUsd, r.body.rulesVersion]).toEqual([201, 1_000, 'SK_1']);
    expect(await main(A)).toBe(mainA);
    expect(await gold(A)).toBe(goldA);
    const satir = await prisma.activeMission.findUniqueOrThrow({ where: { id: r.body.id } });
    expect([satir.matchContext, satir.matchId, satir.source]).toEqual(['DUEL', duelId, 'SK_TERMINAL']);
    const liste = await request(app).get('/sk/terminal/positions').set('Authorization', tok(A));
    expect(liste.body.open).toEqual([]);
    const gorunum = await get(A, `/duel/${duelId}`);
    expect(gorunum.body.you.position.id).toBe(r.body.id);
    expect(gorunum.body.you.cashUsd).toBe(0);
    expect(gorunum.body.them.hasPosition).toBe(false);
  });

  it('maç başına tek açık 409 · yanlış piyasa 409 MATCH_MARKET · başkasının maçı 404 · fazla teminat 402', async () => {
    const ikinci = await pozisyonAcRest(A, { marketId: PIYASA(), side: 'short', margin: 10, matchId: duelId });
    expect([ikinci.status, ikinci.body.code]).toEqual([409, 'POSITION_OPEN']);
    const baska = PIYASALAR.find((p) => p !== PIYASA())!;
    const yanlis = await pozisyonAcRest(B, { marketId: baska, side: 'short', margin: 10, matchId: duelId });
    expect([yanlis.status, yanlis.body.code]).toEqual([409, 'MATCH_MARKET']);
    // Blok 136 (KARAR 85): istemci "Bu maç {{market}} üzerinde oynanıyor." der — piyasa adı gövdede, iç bilgi yok.
    expect(yanlis.body.details).toEqual({ marketId: PIYASA() });
    const yabanci = await pozisyonAcRest(C, { marketId: PIYASA(), side: 'short', margin: 10, matchId: duelId });
    expect([yabanci.status, yabanci.body.code]).toEqual([404, 'MATCH_NOT_FOUND']);
    const fazla = await pozisyonAcRest(B, { marketId: PIYASA(), side: 'short', margin: 1_000.01, matchId: duelId });
    expect([fazla.status, fazla.body.code]).toEqual([402, 'NO_FUNDS']);
    const b = await pozisyonAcRest(B, { marketId: PIYASA(), side: 'short', margin: 400, matchId: duelId });
    expect(b.status).toBe(201);
    expect(await prisma.activeMission.count({ where: { matchId: duelId, status: 'OPEN' } })).toBe(2);
  });
});

describe('R5 · tik', () => {
  it('fiyat %1 yükselir: uzun taraf kârda, kısa taraf zararda; equity yazılır, görünüm canlı', async () => {
    ilerle(1_000);
    await tikYaz(101_000);
    const ozet = await tikle(kaynak, simdi(), yeniBellek(mockSaat.now));
    expect(ozet.duello).toBe(1);
    const d = await prisma.skDuel.findUniqueOrThrow({ where: { id: duelId } });
    const eA = Number(d.aUserId === A ? d.aEquityP1x : d.bEquityP1x);
    const eB = Number(d.aUserId === A ? d.bEquityP1x : d.aEquityP1x);
    expect(eA).toBeGreaterThan(MAC_BANKROLU_P1X);
    expect(eB).toBeLessThan(MAC_BANKROLU_P1X);
    const g = await get(A, `/duel/${duelId}`);
    expect(g.body.live).toBe(true);
    expect(g.body.you.pnlPct).toBeGreaterThan(0);
    expect(g.body.them.pnlPct).toBeLessThan(0);
    // kuruluş tiki (R3) + bu tik: her tikte tek kare (≤ 1 msj/s)
    expect(yayinlar.filter((y) => y.kind === 'tick' && y.matchId === duelId)).toHaveLength(2);
  });
});

describe('R6 · bitiş', () => {
  it('endsAt: pozisyonlar kapanır, A kazanır, ELO toplamı 0, gold/puan prototip, para korunur', async () => {
    const mainA = await main(A);
    const mainB = await main(B);
    const goldA = await gold(A);
    const goldB = await gold(B);
    ilerle(60_000);
    await tikYaz(101_000);
    const ozet = await tikle(kaynak, simdi(), yeniBellek(mockSaat.now));
    expect(ozet.duello).toBe(1);
    const d = await prisma.skDuel.findUniqueOrThrow({ where: { id: duelId } });
    const benA = d.aUserId === A;
    expect(d.status).toBe('DONE');
    expect(d.outcome).toBe(benA ? 'A' : 'B');
    expect(d.eloDeltaA! + d.eloDeltaB!).toBe(0);
    expect(benA ? d.eloDeltaA : d.eloDeltaB).toBe(16);
    expect([benA ? d.goldA : d.goldB, benA ? d.goldB : d.goldA]).toEqual([10, 0]);
    expect([benA ? d.pointsA : d.pointsB, benA ? d.pointsB : d.pointsA]).toEqual([100, 10]);
    expect(d.idempotency).toBe(`sk-arena-result:${duelId}`);
    expect(await prisma.activeMission.count({ where: { matchId: duelId, status: 'OPEN' } })).toBe(0);

    // Para korunumu: iki MAIN'in toplam farkı = 2 bankrol + Σ(ödeme − teminat).
    const net = await macSatirNeti(duelId);
    expect(await main(A) + await main(B) - mainA - mainB).toBe(2 * MAC_BANKROLU_P1X + net);
    expect(await gold(A)).toBe(goldA + 10);
    expect(await gold(B)).toBe(goldB);

    const rA = await prisma.skArenaRating.findUniqueOrThrow({ where: { userId: A } });
    const rB = await prisma.skArenaRating.findUniqueOrThrow({ where: { userId: B } });
    expect([rA.elo, rA.league, rA.wins, rB.elo, rB.league, rB.losses]).toEqual([1216, 'iron', 1, 1184, 'iron', 1]);

    const g = await get(B, `/duel/${duelId}`);
    expect(g.body.result).toEqual({ outcome: 'loss', forfeit: false, forfeitedByYou: false, eloDelta: -16, gold: 0, points: 10 });
    expect(g.body.status).toBe('DONE');
    const board = await get(A, '/board');
    expect(board.body.total).toBe(2);
    expect(board.body.rows.map((r: { userId: string; points: number }) => [r.userId, r.points])).toEqual([[A, 100], [B, 10]]);
    const me = await get(A, '/me');
    expect(me.body.duelId).toBeNull();
    expect(me.body.history.duels[0]).toMatchObject({ id: duelId, result: { outcome: 'win', eloDelta: 16, gold: 10, points: 100 } });
    expect(yayinlar.filter((y) => y.kind === 'ended' && y.matchId === duelId)).toHaveLength(1);
    // ikinci tik ikinci kez ödemez
    const once = await main(A);
    await tikle(kaynak, simdi(), yeniBellek(mockSaat.now));
    expect(await main(A)).toBe(once);
  });
});

describe('R7 · pes etme', () => {
  it('B pes eder: FORFEIT_B, B gold/puan 0, ELO toplamı 0; fiyat yokken 409 ve maç açık kalır', async () => {
    await tikYaz(100_000);
    expect((await post(A, '/queue', { durationS: 180 })).status).toBe(201);
    expect((await post(B, '/queue', { durationS: 180 })).status).toBe(201);
    ilerle(2_000);
    await tikYaz(100_000);
    expect((await tikle(kaynak, simdi(), yeniBellek(mockSaat.now))).eslesen).toBe(1);
    const d = await prisma.skDuel.findFirstOrThrow({ where: { status: 'LIVE' } });
    const goldA = await gold(A);
    const goldB = await gold(B);

    await tikSil();
    const kapali = await post(B, `/duel/${d.id}/forfeit`);
    expect([kapali.status, kapali.body.code]).toEqual([409, 'MARKET_OFFLINE']);
    expect((await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('LIVE');

    await tikYaz(100_000);
    const r = await post(B, `/duel/${d.id}/forfeit`);
    expect(r.status).toBe(200);
    expect(r.body.result).toMatchObject({ outcome: 'loss', forfeit: true, forfeitedByYou: true, gold: 0, points: 0 });
    const son = await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } });
    const bA = son.aUserId === A;
    expect(son.outcome).toBe(bA ? 'FORFEIT_B' : 'FORFEIT_A');
    expect(son.eloDeltaA! + son.eloDeltaB!).toBe(0);
    expect(bA ? son.eloDeltaA : son.eloDeltaB).toBe(eloDelta(1216, 1184, 1));
    expect(await gold(A)).toBe(goldA + 10);
    expect(await gold(B)).toBe(goldB);
    const tekrar = await post(B, `/duel/${d.id}/forfeit`);
    expect([tekrar.status, tekrar.body.code]).toEqual([409, 'DUEL_OVER']);
  });
});

describe('R8 · kopuş ≥ 60 s → VOID + iade', () => {
  it('fiyat 61 s kesilir: VOID, iki tarafa bankrol + batarya geri; açık pozisyon ilk canlı tikte kapanır, ödeme yok', async () => {
    const mainA = await main(A);
    const mainB = await main(B);
    const goldA = await gold(A);
    await tikYaz(100_000);
    expect((await post(A, '/queue', { durationS: 300 })).status).toBe(201);
    expect((await post(B, '/queue', { durationS: 300 })).status).toBe(201);
    // ELO farkı artık 62 (1231 ↔ 1169) > 50: pencere bekleyerek genişler — 30 s sonra 200.
    ilerle(2_000);
    await tikYaz(100_000);
    const bellek = yeniBellek(mockSaat.now);
    expect((await tikle(kaynak, simdi(), bellek)).eslesen).toBe(0);
    expect((await get(A, '/queue')).body).toMatchObject({ inQueue: true, waitedSeconds: 2, windowElo: 50, queued: 2 });
    ilerle(28_000);
    await tikYaz(100_000);
    expect((await tikle(kaynak, simdi(), bellek)).eslesen).toBe(1);
    const d = await prisma.skDuel.findFirstOrThrow({ where: { status: 'LIVE' } });
    const p = await pozisyonAc(A, { marketId: d.market, side: 'long', margin: 500, mode: 'fun', clientKey: `void-${++anahtarNo}`, matchId: d.id } as never, kaynak, simdi());
    expect(p.yeni).toBe(true);

    await tikSil();
    ilerle(61_000); // eşik 60 s (D5) — sabit değil, sözleşme sayısı
    const ozet = await tikle(kaynak, simdi(), bellek);
    expect(ozet.duello).toBe(1);
    const v = await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } });
    expect([v.status, v.voidReason?.startsWith('MARKET_OFFLINE')]).toEqual(['VOID', true]);
    expect(await main(A)).toBe(mainA);
    expect(await main(B)).toBe(mainB);
    expect(await gold(A)).toBe(goldA);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: p.dto.id } })).status).toBe('OPEN');

    await tikYaz(100_000);
    const sup = await tikle(kaynak, simdi(), bellek);
    expect(sup.supurulen).toBe(1);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: p.dto.id } })).status).toBe('CLOSED');
    expect(await main(A)).toBe(mainA); // VOID maçın işlemi ödenmez
    expect((await get(A, `/duel/${d.id}`)).body.status).toBe('VOID');
  });
});

describe('R9 · royale iptal (arena.yeni.royale-iptal-01)', () => {
  it('tek gerçek koltuk: slotta CANCELLED, bankrol + batarya iade, sahte oyuncu yok', async () => {
    await tikYaz(100_000);
    const mainC = await main(C);
    const goldC = await gold(C);
    const t = royaleTakvimi(simdi());
    expect(t.slotAt.getTime() % ARENA.royaleEveryMs).toBe(0);
    expect(t.slotAt.getTime() - t.lobbyOpenAt.getTime()).toBe(ARENA.royaleLobbyMs);
    const r = await post(C, '/royale/join');
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: 'LOBBY', market: t.market, seatCount: 1, seatsMax: 20, standing: 1 });
    expect(r.body.seats[0]).toMatchObject({ userId: C, you: true, out: false, hasPosition: false });
    expect(await main(C)).toBe(mainC - MAC_BANKROLU_P1X);
    const durum = await get(C, '/royale');
    expect(durum.body.next).toMatchObject({ id: r.body.id, seatCount: 1, seated: true, live: true });
    const gsuz = await post(G, '/royale/join');
    expect([gsuz.status, gsuz.body.code]).toEqual([409, 'NO_BATTERY']);

    mockSaat.now = t.slotAt.getTime();
    await tikYaz(100_000);
    const ozet = await tikle(kaynak, simdi(), yeniBellek(mockSaat.now));
    expect(ozet.royale).toBe(1);
    const ry = await prisma.skRoyale.findUniqueOrThrow({ where: { id: r.body.id }, include: { seats: true } });
    expect([ry.status, ry.seats[0].refunded]).toEqual(['CANCELLED', true]);
    expect(await main(C)).toBe(mainC);
    expect(await gold(C)).toBe(goldC);
    expect(yayinlar.filter((y) => y.kind === 'royale_cancelled' && y.matchId === ry.id)).toHaveLength(1);
    expect((await get(C, '/me')).body.history.royales[0]).toMatchObject({ id: ry.id, status: 'CANCELLED' });
  });
});

describe('R10 · 2 koltuklu royale', () => {
  it('kalk/iade/yeniden otur → LIVE → 60 s → düşük equity 2., kalan 1. → DONE; para korunur', async () => {
    ilerle(1_000);
    await tikYaz(100_000);
    const mainA = await main(A);
    const mainB = await main(B);
    const goldA = await gold(A);
    const goldB = await gold(B);
    const t = royaleTakvimi(simdi());
    const aj = await post(A, '/royale/join');
    expect([aj.status, aj.body.code]).toEqual([201, undefined]);
    const bj = await post(B, '/royale/join');
    expect([bj.status, bj.body.code]).toEqual([201, undefined]);
    const id: string = bj.body.id;
    expect(bj.body.seatCount).toBe(2);
    const tekrar = await post(B, '/royale/join');
    expect([tekrar.body.code, tekrar.body.details.royaleId]).toEqual(['ARENA_BUSY', id]); // ALREADY_SEATED yalnız yarışta

    // Başlamadan kalk: iade; yeniden otur: yeni stake (aynı slota bedava koltuk yok).
    expect((await post(B, '/royale/leave')).body).toEqual({ removed: true, refunded: true });
    expect(await main(B)).toBe(mainB);
    expect(await gold(B)).toBe(goldB);
    expect((await get(B, '/royale')).body.next.seatCount).toBe(1);
    expect(await prisma.skRoyaleSeat.count({ where: { royaleId: id } })).toBe(1);
    ilerle(1_000);
    await tikYaz(100_000);
    expect((await post(B, '/royale/join')).status).toBe(201);
    expect(await main(B)).toBe(mainB - MAC_BANKROLU_P1X);
    expect((await prisma.skRoyale.findUniqueOrThrow({ where: { id } })).seatCount).toBe(2);

    mockSaat.now = t.slotAt.getTime();
    await tikYaz(100_000);
    const bellek = yeniBellek(mockSaat.now);
    expect((await tikle(kaynak, simdi(), bellek)).royale).toBe(1);
    const canli = await prisma.skRoyale.findUniqueOrThrow({ where: { id } });
    expect([canli.status, canli.nextOutAt?.getTime()]).toEqual(['LIVE', t.slotAt.getTime() + ARENA.eliminationMs]);
    expect((await post(A, '/royale/leave')).body.code).toBe('ROYALE_STARTED');
    // Bu slota geç kalan SONRAKİ slotun lobisine oturur (ayrı satır); başlayan maça koltuk yok.
    const cj = await post(C, '/royale/join');
    expect([cj.status, cj.body.id === id, cj.body.status]).toEqual([201, false, 'LOBBY']);
    expect((await post(C, '/royale/leave')).body).toEqual({ removed: true, refunded: true });

    // A uzun açar, fiyat %1 düşer → A en düşük equity.
    const p = await pozisyonAc(A, { marketId: t.market, side: 'long', margin: 1_000, mode: 'fun', clientKey: `royale-${++anahtarNo}`, matchId: id } as never, kaynak, simdi());
    expect(p.yeni).toBe(true);
    ilerle(1_000);
    await tikYaz(99_000);
    expect((await tikle(kaynak, simdi(), bellek)).royale).toBe(1);
    const g1 = await get(A, `/royale/${id}`);
    expect(g1.body.standing).toBe(2);
    expect(g1.body.seats.map((s: { userId: string }) => s.userId)).toEqual([B, A]); // equity sırası

    mockSaat.now = t.slotAt.getTime() + ARENA.eliminationMs;
    await tikYaz(99_000);
    expect((await tikle(kaynak, simdi(), bellek)).royale).toBe(1);
    const bitti = await prisma.skRoyale.findUniqueOrThrow({ where: { id }, include: { seats: { orderBy: { place: 'asc' } } } });
    expect([bitti.status, bitti.nextOutAt]).toEqual(['DONE', null]);
    const [birinci, ikinci] = bitti.seats;
    expect([birinci.userId, birinci.place, birinci.gold, birinci.points, birinci.cosmeticRarity]).toEqual([B, 1, 50, 600, 'epic']);
    expect([ikinci.userId, ikinci.place, ikinci.gold, ikinci.points, ikinci.cosmeticRarity]).toEqual([A, 2, 30, 400, 'rare']);
    expect(ikinci.outAt?.getTime()).toBe(t.slotAt.getTime() + ARENA.eliminationMs);
    expect(await prisma.activeMission.count({ where: { matchId: id, status: 'OPEN' } })).toBe(0);
    // Bakiyeler stake'ten ÖNCE alındı: Σ MAIN farkı = −2 bankrol + 2 bankrol + Σ(ödeme − teminat) = net (B'nin kalk/otur çifti sıfırlanır).
    const net = await macSatirNeti(id);
    expect(net).toBeLessThan(0); // A'nın uzun pozisyonu %1 düşüşte zarar etti
    expect(await main(A) + await main(B) - mainA - mainB).toBe(net);
    expect(await gold(A)).toBe(goldA - MAC_BATARYASI_GOLD + 30);
    expect(await gold(B)).toBe(goldB - MAC_BATARYASI_GOLD + 50);
    expect(yayinlar.filter((y) => y.matchId === id).map((y) => y.kind)).toEqual(expect.arrayContaining(['royale_lobby', 'tick', 'royale_out', 'ended']));

    const g2 = await get(A, `/royale/${id}`);
    expect(g2.body.you).toMatchObject({ place: 2, out: true, gold: 30, points: 400 });
    expect(g2.body.seats.map((s: { userId: string; place: number }) => [s.userId, s.place])).toEqual([[B, 1], [A, 2]]);
    const board = await get(A, '/board');
    expect(board.body.rows.find((r: { userId: string }) => r.userId === B).points).toBeGreaterThanOrEqual(600);
    // ikinci tik ikinci kez ödemez
    const once = await main(B);
    await tikle(kaynak, simdi(), bellek);
    expect(await main(B)).toBe(once);
  });
});

describe('R11 · worker nabzı', () => {
  it('tikle nabız yazar; /health okuyucusu alive', async () => {
    const ham = await redisClient.get(SK_ARENA_HEARTBEAT_KEY);
    expect(Number(ham)).toBe(mockSaat.now);
    expect((await checkSkArenaWorker()).ok).toBe(true);
  });
});

describe('R12 · saf kurallar', () => {
  it('nakit: bankrol − Σ teminat + Σ ödeme; açık pozisyonun teminatı nakitte değil', () => {
    expect(nakitP1x(100_000, [])).toBe(100_000);
    expect(nakitP1x(100_000, [{ status: 'OPEN', baseEnergy: '40000', payoutP1x: null }])).toBe(60_000);
    expect(nakitP1x(100_000, [{ status: 'CLOSED', baseEnergy: '40000', payoutP1x: '43000' }, { status: 'OPEN', baseEnergy: '10000', payoutP1x: null }])).toBe(93_000);
    expect(pnlYuzdesi(101_000, 100_000)).toBeCloseTo(1);
    expect(EN_AZ_TEMINAT_P1X).toBe(100);
    expect(KOPUS_VOID_MS).toBe(60_000);
  });

  it('pencere 50 × (1 + ⌊bekleme/10 s⌋); delta korunumu her eşleşmede', () => {
    expect([eslesmeAraligi(0), eslesmeAraligi(9), eslesmeAraligi(10), eslesmeAraligi(25)]).toEqual([50, 50, 100, 150]);
    for (const [a, b] of [[1200, 1300], [1300, 1200], [1216, 1184], [1000, 1900]]) {
      for (const o of [0, 0.5, 1] as const) {
        const { dA, dB } = duelloDeltalari(a, b, o);
        expect(dA + dB).toBe(0);
        expect(dA).toBe(eloDelta(a, b, o));
      }
    }
    // Ölçüldü: iki bağımsız yuvarlama yalnız tam ½ kesirde ayrışır (Math.round(0.5)=1, (−0.5)=−0);
    // korunum yine de kodda — kabul ölçütü yuvarlama tesadüfüne bırakılmaz.
    expect(duelloDeltalari(1200, 1300, 1)).toEqual({ dA: 20, dB: -20 });
  });

  it('saat kaydırması yalnız üretim dışı', () => {
    const gercek = jest.requireActual('../../src/features/sk-arena/arena.saat');
    const env = process.env.NODE_ENV;
    process.env.SK_CLOCK_OFFSET_MS = '5000';
    expect(gercek.saatKaydirmasiMs()).toBe(5000);
    process.env.NODE_ENV = 'production';
    expect(gercek.saatKaydirmasiMs()).toBe(0);
    process.env.NODE_ENV = env;
    delete process.env.SK_CLOCK_OFFSET_MS;
    expect(gercek.saatKaydirmasiMs()).toBe(0);
  });
});
