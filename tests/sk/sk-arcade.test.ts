/**
 * `/sk/arcade/*` (+ takma ad `/sk/onboarding/arcade/*`) — arcade
 * (M1-C · C5d, 2026-09-26 → M3 · S4-A, 2026-09-28)
 *
 * Sözleşme: `Server-m3-arcade/DURUM.md` › "S4-A sözleşme" (I4-A birebir).
 * Bu süit o tabloyu ALAN ALAN ölçer: uç çıktısının anahtar kümesi tablodaki
 * kümeyle BİREBİR eşit olmalı (fazla alan da eksik alan da kırmızı).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  A1 — KAPALI DOĞAR: `SK_ARCADE_ENABLED` kapalıyken uçlar 404 (yeni kök ve
 *       takma ad); onboarding şemsiyesi yalnız takma adı kapatır. Satır yazılmaz.
 *  A2 — GET round: sözleşme anahtarları · BTC-1m · 60 sn · kilit en az
 *       `callLeadMs` ilerde · saat hizalı M3 kimliği `BTC-1m-<lockAt>` ·
 *       havuz 0/0, giriş 0, `myEntryId` null · fiyat yoksa `live:false` ·
 *       takma ad aynı gövdeyi döner.
 *  A3 — POST entry: 201 gövdesi · gold −1 · sanal $ −stake (100 P1X = 1 $,
 *       h.34) · havuz YALNIZ gerçek girişten · `myEntryId` dolar ·
 *       ikinci giriş 409 ALREADY_IN · başka turun kimliği (eski biçim dâhil)
 *       409 ROUND_LOCKED · stake listede değilse 400 · side geçersiz 400 ·
 *       `poolId` ile giriş = çağrılan tur.
 *  A4 — NO_GOLD: gold'suz hesap 409, para oynamaz, satır yok.
 *       NO_FUNDS: gold var ama $ yetmez → 409, gold DÜŞMEZ (tek transaction).
 *  A5 — PRICE_OFFLINE: taze tik yoksa giriş 409, round `live:false`.
 *  A6 — GET entry/:id OPEN gövdesi: sözleşme anahtarları, `multiple` kendi
 *       stake'i dâhil havuzdan; başkasının girişi 404.
 *  A7 — Kilit `lockAt` ANININ fiyatıyla (geç işlense bile) → LOCKED,
 *       `lockPrice`; seri CH kapısından (`UserMissionProgress.currentStreak`).
 *  A8 — Kapanış `closeAt` anının fiyatıyla → SETTLED: kural `settle`
 *       birebir (win/loss), ödeme bir kez, `finalPools` iki gerçek oyuncu,
 *       kazanan küçük havuzdaysa `jackpot`.
 *  A9 — VOID: kilit/kapanış anında fiyat ölçülemezse tur VOID, stake ve
 *       gold İADE (`refundedGold:true`). Sonuç uydurulmaz.
 *  A10 — Kalabalık YOK: `crowdPools`/`poolScale`… servise girmez; süreç içi
 *       `setTimeout` yok (kaynak metin).
 *  A11 — D1 TEK TARAFLI TUR: kazanan tarafta giriş yoksa her giriş `refund`,
 *       `winningSide` dolu, stake geri (`SK_ARCADE_PAYOUT`), gold KALIR,
 *       `refundedGold:false`; yön ne olursa olsun.
 *  A12 — BERABERLİK: stake iade, gold KALIR, `refundedGold:false` (D1 ile
 *       aynı kural; VOID'den farkı).
 *  A13 — 22 HAVUZ: config'te 22 durur; yayında 12 — yalnız ilan edilen coinler
 *       (KAPSAM 2026-10-01: SIM SPCX/KEYS/H2O ve hisse AAPL/NVDA listelenmez);
 *       BTC-1m ilk, piyasaya göre gruplu; her havuz kendi saat hizasında;
 *       `?pool=` ile tur; kapsam dışı havuz 404; eski kimlik okunur.
 *  A14 — OFFLINE PİYASA: tiki olmayan piyasa `live:false`, giriş
 *       PRICE_OFFLINE, satır yok. HİSSE (KAPSAM): fiyat akışı olsa ve ABD
 *       seansı açık olsa bile listelenmez, `?pool=` 404, tur kimliği 409,
 *       satır doğmaz; hisse seans kuralı tasarım tablosu için yerinde.
 *  A15 — WORKER: `tikle()` vadesi gelen turu kilitler ve uzlaştırır;
 *       `run-worker.ts` worker'ı kurar; WS `sk:arcade` yayını LOCKED/SETTLED.
 *  A16 — entries · results · board: yalnız gerçek satırlar; keyset; seri
 *       gerçek sonuçlardan (VOID sayılmaz); board bugünün kârı, `you`.
 *  A17 — GÖÇ YOK (KAPSAM 2026-10-01): kapsam öncesinden kalan bir hisse
 *       turu satırı listeden bağımsız, kendi `market`iyle kilitlenir ve
 *       uzlaşır (fiyat varsa SETTLED, yoksa VOID + iade); girişi okunur.
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: fiyat okuyucu strike'ınkiyle AYNI modüldür
 *   (`strike.fiyat`) ve `jest.mock` onu süreç başına bir TEST anahtarına
 *   yönlendirir (bütün piyasalar aynı anahtara); tikler oraya yazılır ve silinir.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_ONBOARDING_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { SK_YAYIN_KANALI } from '../../src/features/sk/sk.yayin';
import { board, girisDurumu, girislerim, girisYap, havuzlariOku, sonuclar, turleriIsle, turuOku } from '../../src/features/sk-arcade/arcade.service';
import {
  ARCADE_CAGRI_MS,
  YAYIN_HAVUZLARI,
  cagriTuru,
  havuzBul,
  havuzTuru,
  turAcilabilirMi,
  turKimligiCoz,
  uzlas,
  type ArcadeMarketId,
  type ArcadePool,
} from '../../src/features/sk-arcade/arcade-tur.rules';
import type { ArcadeFiyatKaynagi } from '../../src/features/sk-arcade/arcade.fiyat';
import { settle } from '../../src/features/sk-arena/arcade.rules';
import { ARCADE_POOLS, arcadeDesignPool } from '../../src/features/sk-cekirdek/sk.config';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { tikle } from '../../src/workers/sk-arcade.worker';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';
import { SK_KESIM_BAYRAGI } from '../../src/features/sk-kesim/kesim.route';
import { board as kesimBoard } from '../../src/features/sk-kesim/kesim.service';
import { laneReward } from '../../src/features/sk-ilerleme/rewards.rules';

jest.mock('../../src/features/sk-onboarding/strike.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return {
    ...gercek,
    redisFiyatKaynagi: (r?: unknown) => gercek.redisFiyatKaynagi(r, `test:sk-arcade:${process.pid}`),
  };
});
const TIK = `test:sk-arcade:${process.pid}`;

/** Sözleşme tablosu (Server-m3-arcade/DURUM.md › S4-A) — anahtar kümeleri, birebir. */
const SOZLESME = {
  round: ['id', 'poolId', 'market', 'openAt', 'lockAt', 'closeAt', 'roundMs', 'callLeadMs', 'entryGold', 'stakes', 'defaultStake', 'pools', 'entries', 'live', 'myEntryId'],
  entry201: ['id', 'round', 'poolId', 'side', 'stake', 'lockAt', 'closeAt'],
  durumOrtak: ['status', 'poolId', 'market', 'side', 'stake', 'lockAt', 'closeAt', 'remainingMs', 'live'],
  durumOpen: ['multiple'],
  durumLocked: ['lockPrice', 'price', 'multiple', 'streakDays'],
  durumSettled: ['lockPrice', 'finalPools', 'multiple', 'outcome', 'winningSide', 'payout', 'profit', 'jackpot', 'closePrice', 'refundedGold', 'streakDays'],
  pools: ['pools', 'entryGold', 'stakes', 'defaultStake', 'callLeadMs'],
  havuzKarti: ['id', 'market', 'name', 'symbol', 'source', 'roundMs', 'stock', 'live', 'round', 'pools', 'entries', 'myEntryId'],
  girisler: ['entries', 'nextCursor', 'winsInARow'],
  girisOzeti: ['id', 'roundId', 'poolId', 'market', 'side', 'stake', 'status', 'lockAt', 'closeAt', 'outcome', 'payout', 'profit', 'jackpot', 'createdAt'],
  sonuclar: ['poolId', 'results', 'streak'],
  sonucSatiri: ['roundId', 'lockAt', 'closeAt', 'lockPrice', 'closePrice', 'result', 'pools', 'entries'],
  board: ['window', 'windowStart', 'rows', 'me', 'players'],
  boardSatiri: ['rank', 'userId', 'handle', 'profit', 'rounds', 'you', 'reward'], // #272: + reward
} as const;

const ARCADE_BAYRAGI = 'SK_ARCADE_ENABLED';
const P1X_PER_DOLAR = 100; // h.34 KARAR: 100 P1X = 1 $

const A = 'sk_arcade_player_a_0000000001';
const B = 'sk_arcade_player_b_0000000001';
const C = 'sk_arcade_player_c_0000000001'; // gold'suz

const BTC_1M = havuzBul('BTC-1m') as ArcadePool;
const SOL_1M = havuzBul('SOL-1m') as ArcadePool;
// Tasarım tablosunun hisse havuzu (KAPSAM: yayında değil, `havuzBul` onu çözmez).
const AAPL_5M = arcadeDesignPool('AAPL-5m') as ArcadePool;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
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

async function goldVer(uid: string, n: number) {
  await prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
}

async function dolarVer(uid: string, usd: number, anahtar: string) {
  await applyMutation({
    userId: uid,
    kind: 'GENERIC_REWARD',
    source: 'GAMEPLAY',
    deltaP1x: usd * P1X_PER_DOLAR,
    idempotencyKey: `test:sk-arcade:${process.pid}:${anahtar}`,
    pool: 'MAIN',
  });
}

async function tikYaz(price: number, at = Date.now()) {
  await redisClient.zAdd(TIK, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK, 120_000);
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

/** Toplam P1X (havuzların toplamı, `MemoryCore.p1xBalance`). */
async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

const anahtarlar = (o: object) => Object.keys(o).sort();

/** Servis testleri için: ana (ve piyasaya) göre fiyat; `null` = o an ölçüm yok. */
function kaynak(fiyat: (t: number, market: ArcadeMarketId) => number | null): ArcadeFiyatKaynagi & { sorulan: number[] } {
  const sorulan: number[] = [];
  return {
    sorulan,
    olc: async (market, t) => {
      sorulan.push(t);
      const p = fiyat(t, market);
      return p == null ? null : { price: p, at: t };
    },
  };
}

/** Sabit bir andan çağrılan tur ve o turun anları. */
function turAnlari(t0: Date, pool: ArcadePool = BTC_1M) {
  const r = cagriTuru(t0.getTime(), pool);
  return { r, t0, lockAt: r.lockAt, closeAt: r.closeAt, kilitSonrasi: new Date(r.lockAt + 40_000), kapanisSonrasi: new Date(r.closeAt + 5 * 60_000) };
}

/** Tablo sayımı ham SQL ile: tablo yoksa (uç henüz yokken) test KIRMIZI düşer, derleme değil. */
async function sayim(tablo: 'SkArcadeEntry' | 'SkArcadeRound', kosul = ''): Promise<number> {
  const r = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*)::bigint AS n FROM "${tablo}" ${kosul}`);
  return Number(r[0].n);
}

/** WS yayını: gerçek kanala abone bir ikinci istemci. */
const kareler: { type: string; payload: { tur: string; poolId?: string; roundId?: string; status?: string } }[] = [];
let abone: ReturnType<typeof redisClient.duplicate> | null = null;
const yayinBekle = async (ms = 150) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await redisClient.del(TIK);
  abone = redisClient.duplicate();
  await abone.connect();
  await abone.subscribe(SK_YAYIN_KANALI, (m) => kareler.push(JSON.parse(m)));
  await resetDatabase();
  for (const id of [A, B, C]) await hesapAc(id);
  const game = await prisma.game.create({
    data: { name: 'gska', slug: 'gska', description: 'arcade test', status: 'ACTIVE', icon: '', gameCode: 'GSKA' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'arcade test', imageUrl: '', status: 'ACTIVE' },
  });
  await goldVer(A, 12);
  await goldVer(B, 12);
  await dolarVer(A, 1_000, 'a'); // 30 + 1.000 $
  await dolarVer(B, 1_000, 'b');
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_ONBOARDING_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  // #416: dosya sonraki dosyaya artık bırakmaz (A/B/C + x272 kullanıcıları, oyun, bayraklar) — her yolda
  // (test kırmızı olsa da) temizlenir; bayrak önbelleği de silinir ki sonraki dosya bayat bayrak okumasın.
  try {
    await resetDatabase();
    if (redisClient.isOpen) await redisClient.del('feature-flags:all');
  } finally {
    if (abone?.isOpen) {
      await abone.unsubscribe(SK_YAYIN_KANALI);
      await abone.close();
    }
    if (redisClient.isOpen) {
      await redisClient.del(TIK);
      await redisClient.close();
    }
    await prisma.$disconnect();
  }
});

describe('/sk/arcade (HTTP)', () => {
  it('A1 · kapalı doğar: modül kapalı → yeni kök ve takma ad 404; onboarding şemsiyesi yalnız takma adı kapatır; satır yok', async () => {
    await tikYaz(100_000);
    await bayrak(ARCADE_BAYRAGI, false);
    for (const yol of ['/sk/arcade/pools', '/sk/arcade/round', '/sk/arcade/entries', '/sk/arcade/results?pool=BTC-1m', '/sk/arcade/board', '/sk/arcade/entry/x', '/sk/onboarding/arcade/round', '/sk/onboarding/arcade/entry/x']) {
      expect({ yol, status: (await request(app).get(yol).set('Authorization', tok(A))).status }).toEqual({ yol, status: 404 });
    }
    expect((await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ poolId: 'BTC-1m', side: 'up', stake: 10 })).status).toBe(404);
    expect((await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: 'x', side: 'up', stake: 10 })).status).toBe(404);

    await bayrak(ARCADE_BAYRAGI, true);
    await bayrak(SK_ONBOARDING_BAYRAGI, false);
    expect((await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).get('/sk/arcade/round').set('Authorization', tok(A))).status).toBe(200); // kendi kökü şemsiyeye bağlı değil
    await bayrak(SK_ONBOARDING_BAYRAGI, true);

    expect(await sayim('SkArcadeEntry')).toBe(0);
    expect(await sayim('SkArcadeRound')).toBe(0);
  });

  it('A2 · GET round: sözleşme anahtarları, saat hizalı BTC-1m turu, en az callLeadMs ilerde, dürüst boş havuz; takma ad aynı gövde', async () => {
    await tikYaz(100_000);
    const once = Date.now();
    const r = await request(app).get('/sk/arcade/round').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual([...SOZLESME.round].sort());
    expect(r.body).toMatchObject({
      poolId: 'BTC-1m',
      market: 'BTC',
      roundMs: 60_000,
      callLeadMs: 12_000,
      entryGold: 1,
      stakes: [10, 50, 100, 500],
      defaultStake: 100,
      pools: { up: 0, down: 0 },
      entries: 0,
      live: true,
      myEntryId: null,
    });
    const lockAt = new Date(r.body.lockAt).getTime();
    const closeAt = new Date(r.body.closeAt).getTime();
    const openAt = new Date(r.body.openAt).getTime();
    expect(lockAt % 60_000).toBe(0); // saat hizalı: dakikanın başında kilit
    expect(lockAt - once).toBeGreaterThanOrEqual(12_000);
    expect(lockAt - once).toBeLessThanOrEqual(72_000 + 2_000);
    expect(closeAt - lockAt).toBe(60_000);
    expect(lockAt - openAt).toBe(60_000);
    expect(r.body.id).toBe(`BTC-1m-${lockAt}`); // M3 kimliği; eski `BTC-60s-…` yazılmaz

    // Takma ad: uyanış beat'i aynı turu görür
    const eski = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A));
    expect(eski.status).toBe(200);
    expect(anahtarlar(eski.body)).toEqual([...SOZLESME.round].sort());
    expect(eski.body.id).toBe(r.body.id);

    // Fiyat yoksa tur var ama canlı değil — tuşlar bekler (iOS `tur.live`).
    await redisClient.del(TIK);
    const kapali = await request(app).get('/sk/arcade/round').set('Authorization', tok(A));
    expect(kapali.status).toBe(200);
    expect(kapali.body.live).toBe(false);
  });

  it('A5 · fiyat yok ya da bayat → giriş 409 PRICE_OFFLINE, satır yok', async () => {
    await redisClient.del(TIK);
    const t = await request(app).get('/sk/arcade/round').set('Authorization', tok(A));
    let r = await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 10 });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('PRICE_OFFLINE');
    await tikYaz(100_000, Date.now() - TAZE_MS - 1_000);
    r = await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 10 });
    expect(r.status).toBe(409);
    expect(await sayim('SkArcadeEntry')).toBe(0);
  });

  it('A3 · A4 · A6 · giriş 201 → gold −1, $ −stake → havuz gerçek → ALREADY_IN → NO_GOLD/NO_FUNDS → OPEN gövdesi', async () => {
    // X53: uçlar "şimdi"yi parametre almaz (controller `new Date()`); test gerçek saatle koşunca yük altında
    // 60 sn'lik tur testin ortasında kilide giriyor, NO_GOLD yerine 409 ROUND_LOCKED dönüyordu. Yalnız `Date`
    // dondurulur (sk-efsane G10 emsali): dakika başı + 1 sn → çağrılan tur kilide ~59 sn uzakta ve test boyunca
    // orada kalır. Zamanlayıcılar, Redis ve Postgres gerçek; ürün davranışı değişmez.
    jest.useFakeTimers({
      now: Math.floor(Date.now() / 60_000) * 60_000 + 1_000,
      doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
    });
    try {
      await tikYaz(100_000);
      const t = await request(app).get('/sk/arcade/round').set('Authorization', tok(A));
      expect(t.status).toBe(200);
      const goldOnce = await gold(A);
      const p1xOnce = await p1x(A);

      // Gövde doğrulaması
      expect((await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'long', stake: 10 })).status).toBe(400);
      expect((await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 33 })).status).toBe(400);
      expect((await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ side: 'up', stake: 10 })).status).toBe(400); // roundId ya da poolId
      expect((await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ poolId: 'BTC-1m', side: 'up', stake: 10 })).status).toBe(400); // takma ad roundId ister

      const g = await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 100 });
      expect(g.status).toBe(201);
      expect(anahtarlar(g.body)).toEqual([...SOZLESME.entry201].sort());
      expect(g.body).toMatchObject({ round: t.body.id, poolId: 'BTC-1m', side: 'up', stake: 100, lockAt: t.body.lockAt, closeAt: t.body.closeAt });
      expect(await gold(A)).toBe(goldOnce - 1);
      expect(await p1x(A)).toBe(p1xOnce - 100 * P1X_PER_DOLAR);

      // Havuz YALNIZ gerçek girişten; kendi girişin görünür (iki yoldan)
      const t2 = await request(app).get('/sk/arcade/round').set('Authorization', tok(A));
      expect(t2.body).toMatchObject({ id: t.body.id, pools: { up: 100, down: 0 }, entries: 1, myEntryId: g.body.id });
      const tb = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(B));
      expect(tb.body).toMatchObject({ id: t.body.id, pools: { up: 100, down: 0 }, entries: 1, myEntryId: null });

      // ALREADY_IN — para oynamaz
      const iki = await request(app).post('/sk/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'down', stake: 10 });
      expect(iki.status).toBe(409);
      expect(JSON.stringify(iki.body)).toContain('ALREADY_IN');
      expect(await gold(A)).toBe(goldOnce - 1);
      expect(await p1x(A)).toBe(p1xOnce - 100 * P1X_PER_DOLAR);

      // Başka (geçmiş) turun kimliği → ROUND_LOCKED; eski biçim de okunur ve aynı kapıya düşer
      const lockAt = new Date(t.body.lockAt).getTime();
      for (const eski of [`BTC-1m-${lockAt - 60_000}`, `BTC-60s-${lockAt - 60_000}`, 'BTC-1m-123', 'bilinmeyen']) {
        const kilitli = await request(app).post('/sk/arcade/entry').set('Authorization', tok(B)).send({ roundId: eski, side: 'up', stake: 10 });
        expect({ eski, status: kilitli.status, kod: JSON.stringify(kilitli.body).includes('ROUND_LOCKED') }).toEqual({ eski, status: 409, kod: true });
      }

      // NO_GOLD — C'nin gold'u yok; $ ve satır dokunulmaz
      const cP1x = await p1x(C);
      const goldsuz = await request(app).post('/sk/arcade/entry').set('Authorization', tok(C)).send({ roundId: t.body.id, side: 'down', stake: 10 });
      expect(goldsuz.status).toBe(409);
      expect(JSON.stringify(goldsuz.body)).toContain('NO_GOLD');
      expect(await p1x(C)).toBe(cP1x);

      // NO_FUNDS — C'ye gold veriyoruz: 30 $ ile 50 $ ister → NO_FUNDS, gold DÜŞMEZ.
      await goldVer(C, 1);
      const yetmez = await request(app).post('/sk/arcade/entry').set('Authorization', tok(C)).send({ roundId: t.body.id, side: 'down', stake: 50 });
      expect(yetmez.status).toBe(409);
      expect(JSON.stringify(yetmez.body)).toContain('NO_FUNDS');
      expect(await gold(C)).toBe(1); // tek transaction: gold geri
      expect(await p1x(C)).toBe(cP1x);
      expect(await sayim('SkArcadeEntry', `WHERE "userId" = '${C}'`)).toBe(0);

      // A6 · OPEN gövdesi
      const d = await request(app).get(`/sk/arcade/entry/${g.body.id}`).set('Authorization', tok(A));
      expect(d.status).toBe(200);
      expect(anahtarlar(d.body)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumOpen].sort());
      expect(d.body).toMatchObject({ status: 'OPEN', poolId: 'BTC-1m', market: 'BTC', side: 'up', stake: 100, lockAt: t.body.lockAt, closeAt: t.body.closeAt, live: true, multiple: 1 });
      expect(d.body.remainingMs).toBeGreaterThan(0);
      expect(d.body.remainingMs).toBeLessThanOrEqual(new Date(t.body.lockAt).getTime() - Date.now() + 1_000);
      // Takma ad aynı gövde
      expect((await request(app).get(`/sk/onboarding/arcade/entry/${g.body.id}`).set('Authorization', tok(A))).body).toEqual(expect.objectContaining({ status: 'OPEN', poolId: 'BTC-1m' }));

      // Başkasının girişi 404
      expect((await request(app).get(`/sk/arcade/entry/${g.body.id}`).set('Authorization', tok(B))).status).toBe(404);

      // B karşı tarafa `poolId` ile girer (= çağrılan tur): multiple kendi stake'i dâhil havuzdan (up 100 / down 50 → up ×1,5 · down ×3)
      const gb = await request(app).post('/sk/arcade/entry').set('Authorization', tok(B)).send({ poolId: 'BTC-1m', side: 'down', stake: 50 });
      expect(gb.status).toBe(201);
      expect(gb.body.round).toBe(t.body.id);
      const da = await request(app).get(`/sk/arcade/entry/${g.body.id}`).set('Authorization', tok(A));
      expect(da.body.multiple).toBeCloseTo(1.5, 9);
      const db = await request(app).get(`/sk/arcade/entry/${gb.body.id}`).set('Authorization', tok(B));
      expect(db.body.multiple).toBeCloseTo(3, 9);

      // `pools` kartında da aynı tur ve aynı havuz
      const hv = await request(app).get('/sk/arcade/pools').set('Authorization', tok(A));
      expect(hv.status).toBe(200);
      expect(anahtarlar(hv.body)).toEqual([...SOZLESME.pools].sort());
      const btc = hv.body.pools.find((p: { id: string }) => p.id === 'BTC-1m');
      expect(anahtarlar(btc)).toEqual([...SOZLESME.havuzKarti].sort());
      expect(btc).toMatchObject({ round: { id: t.body.id }, pools: { up: 100, down: 50 }, entries: 2, myEntryId: g.body.id, live: true });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('çağrı kuralı ve kimlik (saf)', () => {
  it('A2b · kilide callLeadMs (12 sn) kalmamış tur çağrılmaz, sonraki çağrılır; saat hizalı; kimlik M3 biçimi', () => {
    const kilit = 1_790_460_000_000; // dakika başı
    expect(cagriTuru(kilit - 12_000).lockAt).toBe(kilit);
    expect(cagriTuru(kilit - 59_000).lockAt).toBe(kilit);
    expect(cagriTuru(kilit - 11_999).lockAt).toBe(kilit + 60_000);
    expect(cagriTuru(kilit - 1).lockAt).toBe(kilit + 60_000);
    const r = cagriTuru(kilit - 30_000);
    expect(r).toEqual({ id: `BTC-1m-${kilit}`, market: 'BTC', openAt: kilit - 60_000, lockAt: kilit, closeAt: kilit + 60_000 });
    expect(ARCADE_CAGRI_MS).toBe(12_000);
  });

  it('A13a · 22 havuz config\'te durur; yayında 12: yalnız ilan edilen coinler (SIM ve hisse listelenmez), BTC-1m ilk, piyasaya göre gruplu, kendi saat hizası', () => {
    expect(ARCADE_POOLS).toHaveLength(22); // eksiltme yok
    expect(YAYIN_HAVUZLARI).toHaveLength(12);
    expect(YAYIN_HAVUZLARI.map((p) => p.id)).toEqual([
      'BTC-1m', 'BTC-5m', 'BTC-15m', 'SOL-1m', 'SOL-5m', 'SOL-15m', 'ETH-5m', 'ETH-15m', 'JUP-5m', 'JUP-15m',
      'GOLD-5m', 'GOLD-15m',
    ]);
    for (const disari of ['SPCX-5m', 'SPCX-15m', 'KEYS-5m', 'KEYS-15m', 'H2O-5m', 'H2O-15m', 'AAPL-5m', 'AAPL-15m', 'NVDA-5m', 'NVDA-15m']) {
      expect(havuzBul(disari)).toBeNull();
    }
    const t = 1_790_460_000_000 + 61_000; // :01:01
    const sol = cagriTuru(t, SOL_1M);
    expect(sol.id).toBe(`SOL-1m-${1_790_460_000_000 + 120_000}`);
    const eth15 = cagriTuru(t, havuzBul('ETH-15m') as ArcadePool);
    expect(eth15.lockAt % (15 * 60_000)).toBe(0);
    expect(eth15.closeAt - eth15.lockAt).toBe(15 * 60_000);
    // Eski kimlik okunur → BTC-1m; SIM ya da hizasız kimlik null
    expect(turKimligiCoz(`BTC-60s-${1_790_460_000_000}`)).toMatchObject({ pool: { id: 'BTC-1m' }, round: { id: `BTC-1m-${1_790_460_000_000}` } });
    expect(turKimligiCoz(`SOL-5m-${1_790_460_000_000}`)).toMatchObject({ pool: { id: 'SOL-5m' } });
    expect(turKimligiCoz(`KEYS-5m-${1_790_460_000_000}`)).toBeNull();
    expect(turKimligiCoz('BTC-1m-1790460001000')).toBeNull();
  });

  it('A11a · D1 saf: kazanan tarafta havuz boşsa `refund` + winningSide; öteki hâller `settle` birebir', () => {
    expect(uzlas({ up: 150, down: 0 }, 'up', 100, 100_000, 99_000)).toEqual({ outcome: 'refund', winningSide: 'down', payout: 100, profit: 0, jackpot: false });
    expect(uzlas({ up: 0, down: 60 }, 'down', 60, 100_000, 100_100)).toEqual({ outcome: 'refund', winningSide: 'up', payout: 60, profit: 0, jackpot: false });
    for (const [pools, side, stake, l, c] of [
      [{ up: 100, down: 50 }, 'up', 100, 100_000, 100_500],
      [{ up: 100, down: 50 }, 'down', 50, 100_000, 100_500],
      [{ up: 10, down: 100 }, 'up', 10, 1, 2],
      [{ up: 50, down: 10 }, 'up', 50, 5, 5],
    ] as const) {
      expect(uzlas(pools, side, stake, l, c)).toEqual(settle(pools, side, stake, l, c));
    }
  });
});

describe('kilit · uzlaşma · VOID (servis, saat enjekte)', () => {
  it('A7 · kilit lockAt ANININ fiyatıyla (geç işlense bile); havuz donar; multiple son havuzdan; seri CH kapısından; WS LOCKED', async () => {
    const { r, t0, lockAt, kilitSonrasi } = turAnlari(new Date('2026-09-26T10:00:05.000Z'));
    // lockAt anındaki fiyat 100.000; sonrası 90.000 — geç okuma 90.000'i ASLA kullanmamalı
    const k = kaynak((t) => (t <= lockAt ? 100_000 : 90_000));
    const ga = await girisYap(A, r.id, 'up', 100, k, t0);
    const gb = await girisYap(B, r.id, 'down', 50, k, new Date(t0.getTime() + 1_000));
    expect((await turuOku(A, k, t0)).myEntryId).toBe(ga.id);

    kareler.length = 0;
    const da = await girisDurumu(A, ga.id, k, kilitSonrasi);
    expect(da.status).toBe('LOCKED');
    expect(anahtarlar(da)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumLocked].sort());
    expect(k.sorulan).toContain(lockAt);
    if (da.status !== 'LOCKED') throw new Error('locked bekleniyordu');
    expect(da.lockPrice).toBe(100_000);
    expect(da.price).toBe(90_000); // canlı fiyat okuma anının
    expect(da.remainingMs).toBe(r.closeAt - kilitSonrasi.getTime());
    expect(da.multiple).toBeCloseTo(1.5, 9); // up 100 / down 50 → 150/100
    const db = await girisDurumu(B, gb.id, k, kilitSonrasi);
    if (db.status !== 'LOCKED') throw new Error('locked bekleniyordu');
    expect(db.multiple).toBeCloseTo(3, 9);

    const tur = await prisma.skArcadeRound.findUniqueOrThrow({ where: { id: r.id } });
    expect(tur).toMatchObject({ status: 'LOCKED', poolId: 'BTC-1m', lockPrice: 100_000, poolUp: 100, poolDown: 50 });

    // Seri: gerçek CH kaydı (UserMissionProgress) ile aynı sayı; misafire P1X ödenmez
    const ilerleme = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: A } });
    expect(ilerleme.currentStreak).toBeGreaterThanOrEqual(1);
    expect(da.streakDays).toBe(ilerleme.currentStreak);

    // Kilitten sonra giriş yok
    await expect(girisYap(C, r.id, 'up', 10, k, kilitSonrasi)).rejects.toMatchObject({ code: 'ROUND_LOCKED' });

    // WS: `sk:arcade` LOCKED karesi gerçek kanaldan geldi; gizli alan yok
    await yayinBekle();
    const kilit = kareler.find((x) => x.payload.tur === 'sk:arcade' && x.payload.roundId === r.id && x.payload.status === 'LOCKED');
    expect(kilit).toBeDefined();
    expect(kilit!.type).toBe('sk:update');
    expect(anahtarlar(kilit!.payload)).toEqual(['at', 'poolId', 'roundId', 'status', 'tur']);
  });

  it('A8 · uzlaşma closeAt ANININ fiyatıyla: kural `settle` birebir, ödeme BİR KEZ, finalPools iki gerçek oyuncu; WS SETTLED', async () => {
    const { r, t0, lockAt, closeAt, kilitSonrasi, kapanisSonrasi } = turAnlari(new Date('2026-09-26T10:00:05.000Z'));
    const k = kaynak((t) => (t <= lockAt ? 100_000 : t <= closeAt ? 100_500 : 80_000));
    const ga = (await prisma.skArcadeEntry.findFirstOrThrow({ where: { roundId: r.id, userId: A } })).id;
    const gb = (await prisma.skArcadeEntry.findFirstOrThrow({ where: { roundId: r.id, userId: B } })).id;
    const aOnce = await p1x(A);
    const bOnce = await p1x(B);
    void kilitSonrasi;

    kareler.length = 0;
    const da = await girisDurumu(A, ga, k, kapanisSonrasi);
    expect(da.status).toBe('SETTLED');
    expect(anahtarlar(da)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumSettled].sort());
    expect(k.sorulan).toContain(closeAt);
    if (da.status !== 'SETTLED') throw new Error('settled bekleniyordu');
    const beklenen = settle({ up: 100, down: 50 }, 'up', 100, 100_000, 100_500);
    expect(da).toMatchObject({
      lockPrice: 100_000,
      closePrice: 100_500, // 80.000 değil: kapanış anının fiyatı
      finalPools: { up: 100, down: 50 },
      outcome: 'win',
      winningSide: 'up',
      payout: beklenen.payout,
      profit: beklenen.profit,
      jackpot: false,
      refundedGold: false,
      remainingMs: 0,
    });
    expect(beklenen.payout).toBe(150);
    expect(await p1x(A)).toBe(aOnce + 150 * P1X_PER_DOLAR);

    const db = await girisDurumu(B, gb, k, kapanisSonrasi);
    expect(db).toMatchObject({ status: 'SETTLED', outcome: 'loss', winningSide: 'up', payout: 0, profit: -50 });
    expect(await p1x(B)).toBe(bOnce);

    // Tekrar okuma / tekrar işleme ödemez
    await turleriIsle(k, new Date(kapanisSonrasi.getTime() + 60_000));
    const tekrar = await girisDurumu(A, ga, k, new Date(kapanisSonrasi.getTime() + 60_000));
    expect(tekrar).toMatchObject({ status: 'SETTLED', payout: 150 });
    expect(await p1x(A)).toBe(aOnce + 150 * P1X_PER_DOLAR);
    expect(await prisma.economyMutation.count({ where: { userId: A, kind: 'SK_ARCADE_PAYOUT' } })).toBe(1);

    await yayinBekle();
    expect(kareler.filter((x) => x.payload.roundId === r.id && x.payload.status === 'SETTLED')).toHaveLength(1);
    void t0;
  });

  it('A8b · jackpot (kazanan küçük havuzda)', async () => {
    const j = turAnlari(new Date('2026-09-26T10:03:05.000Z'));
    const kj = kaynak((t) => (t <= j.lockAt ? 100_000 : 100_001));
    const ga = await girisYap(A, j.r.id, 'up', 10, kj, j.t0);
    await girisYap(B, j.r.id, 'down', 100, kj, j.t0);
    const aOnce = await p1x(A);
    const da = await girisDurumu(A, ga.id, kj, j.kapanisSonrasi);
    expect(da).toMatchObject({ status: 'SETTLED', outcome: 'win', jackpot: true, payout: 110, profit: 100, finalPools: { up: 10, down: 100 } });
    expect(await p1x(A)).toBe(aOnce + 110 * P1X_PER_DOLAR);
  });

  it('A12 · beraberlik: kapanış = kilit → iki tarafa stake iadesi, kâr 0, gold KALIR, refundedGold false', async () => {
    const b = turAnlari(new Date('2026-09-26T10:06:05.000Z'));
    const kb = kaynak(() => 100_000);
    const goldA = await gold(A);
    const goldB = await gold(B);
    const ea = await girisYap(A, b.r.id, 'up', 50, kb, b.t0);
    const eb = await girisYap(B, b.r.id, 'down', 10, kb, b.t0);
    expect(await gold(A)).toBe(goldA - 1);
    const a2 = await p1x(A);
    const b2 = await p1x(B);
    const ra = await girisDurumu(A, ea.id, kb, b.kapanisSonrasi);
    const rb = await girisDurumu(B, eb.id, kb, b.kapanisSonrasi);
    expect(ra).toMatchObject({ status: 'SETTLED', outcome: 'refund', winningSide: null, payout: 50, profit: 0, jackpot: false, refundedGold: false });
    expect(rb).toMatchObject({ status: 'SETTLED', outcome: 'refund', payout: 10, profit: 0, refundedGold: false });
    expect(await p1x(A)).toBe(a2 + 50 * P1X_PER_DOLAR);
    expect(await p1x(B)).toBe(b2 + 10 * P1X_PER_DOLAR);
    expect(await gold(A)).toBe(goldA - 1); // tur koştu: giriş ücreti kalır
    expect(await gold(B)).toBe(goldB - 1);
    expect(await prisma.economyMutation.count({ where: { refId: ea.id, kind: 'SK_ARCADE_REFUND' } })).toBe(0); // VOID iadesi DEĞİL
    expect(await prisma.economyMutation.count({ where: { refId: ea.id, kind: 'SK_ARCADE_PAYOUT' } })).toBe(1);
  });

  it('A9 · VOID: kilit anında fiyat yoksa tur VOID, stake + gold iade (refundedGold true); kapanışta yoksa da VOID + iade; WS VOID', async () => {
    // Kilitte fiyat yok
    const v = turAnlari(new Date('2026-09-26T10:09:05.000Z'));
    const kv = kaynak((t) => (t < v.lockAt ? 100_000 : null));
    const goldOnce = await gold(A);
    const p1xOnce = await p1x(A);
    const ga = await girisYap(A, v.r.id, 'up', 100, kv, v.t0);
    expect(await gold(A)).toBe(goldOnce - 1);
    expect(await p1x(A)).toBe(p1xOnce - 100 * P1X_PER_DOLAR);
    kareler.length = 0;
    const da = await girisDurumu(A, ga.id, kv, v.kilitSonrasi);
    expect(da.status).toBe('VOID');
    expect(anahtarlar(da)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumSettled].sort());
    expect(da).toMatchObject({ outcome: 'refund', winningSide: null, payout: 100, profit: 0, jackpot: false, refundedGold: true, lockPrice: null, closePrice: null, finalPools: { up: 100, down: 0 } });
    expect(await gold(A)).toBe(goldOnce);
    expect(await p1x(A)).toBe(p1xOnce);
    expect((await prisma.skArcadeRound.findUniqueOrThrow({ where: { id: v.r.id } })).status).toBe('VOID');
    // tekrar işleme ikinci iade yapmaz
    await turleriIsle(kv, v.kapanisSonrasi);
    expect(await gold(A)).toBe(goldOnce);
    expect(await p1x(A)).toBe(p1xOnce);
    await yayinBekle();
    expect(kareler.filter((x) => x.payload.roundId === v.r.id && x.payload.status === 'VOID')).toHaveLength(1);

    // Kapanışta fiyat yok
    const w = turAnlari(new Date('2026-09-26T10:12:05.000Z'));
    const kw = kaynak((t) => (t <= w.lockAt ? 100_000 : t < w.closeAt ? 100_300 : null));
    const gb = await girisYap(B, w.r.id, 'down', 50, kw, w.t0);
    const bGold = await gold(B);
    const bP1x = await p1x(B);
    const kilitli = await girisDurumu(B, gb.id, kw, w.kilitSonrasi);
    expect(kilitli.status).toBe('LOCKED');
    const son = await girisDurumu(B, gb.id, kw, w.kapanisSonrasi);
    expect(son).toMatchObject({ status: 'VOID', outcome: 'refund', payout: 50, profit: 0, refundedGold: true, lockPrice: 100_000, closePrice: null, finalPools: { up: 0, down: 50 } });
    expect(await gold(B)).toBe(bGold + 1);
    expect(await p1x(B)).toBe(bP1x + 50 * P1X_PER_DOLAR);
    expect(await prisma.economyMutation.count({ where: { userId: B, kind: 'SK_ARCADE_REFUND' } })).toBe(1);
  });

  it('A11 · D1 tek taraflı tur: kazanan tarafta giriş yoksa her giriş refund + winningSide, stake geri, gold KALIR; yön fark etmez', async () => {
    // Herkes UP, fiyat DÜŞER → kazanan taraf (down) boş
    const u = turAnlari(new Date('2026-09-26T10:15:05.000Z'));
    const ku = kaynak((t) => (t <= u.lockAt ? 100_000 : 99_000));
    const goldA = await gold(A);
    const goldB = await gold(B);
    const ea = await girisYap(A, u.r.id, 'up', 100, ku, u.t0);
    const eb = await girisYap(B, u.r.id, 'up', 50, ku, u.t0);
    const a1 = await p1x(A);
    const b1 = await p1x(B);
    const ra = await girisDurumu(A, ea.id, ku, u.kapanisSonrasi);
    const rb = await girisDurumu(B, eb.id, ku, u.kapanisSonrasi);
    expect(ra).toMatchObject({ status: 'SETTLED', outcome: 'refund', winningSide: 'down', payout: 100, profit: 0, jackpot: false, refundedGold: false, finalPools: { up: 150, down: 0 }, lockPrice: 100_000, closePrice: 99_000 });
    expect(rb).toMatchObject({ status: 'SETTLED', outcome: 'refund', winningSide: 'down', payout: 50, profit: 0, refundedGold: false });
    expect(await p1x(A)).toBe(a1 + 100 * P1X_PER_DOLAR); // stake geri
    expect(await p1x(B)).toBe(b1 + 50 * P1X_PER_DOLAR);
    expect(await gold(A)).toBe(goldA - 1); // gold KALIR
    expect(await gold(B)).toBe(goldB - 1);
    expect(await prisma.economyMutation.count({ where: { refId: ea.id, kind: 'SK_ARCADE_PAYOUT' } })).toBe(1);
    expect(await prisma.economyMutation.count({ where: { refId: ea.id, kind: 'SK_ARCADE_REFUND' } })).toBe(0);
    // Tekrar işleme ikinci ödeme yapmaz
    await turleriIsle(ku, new Date(u.kapanisSonrasi.getTime() + 60_000));
    expect(await p1x(A)).toBe(a1 + 100 * P1X_PER_DOLAR);

    // Herkes UP, fiyat YÜKSELİR → kazanan taraf (up) dolu, kaybeden yok: settle → herkes win ×1 (havuz kendisidir)
    const y = turAnlari(new Date('2026-09-26T10:18:05.000Z'));
    const ky = kaynak((t) => (t <= y.lockAt ? 100_000 : 101_000));
    const fa = await girisYap(A, y.r.id, 'up', 100, ky, y.t0);
    const a2 = await p1x(A);
    const fr = await girisDurumu(A, fa.id, ky, y.kapanisSonrasi);
    expect(fr).toMatchObject({ status: 'SETTLED', outcome: 'win', winningSide: 'up', payout: 100, profit: 0, jackpot: false, refundedGold: false });
    expect(await p1x(A)).toBe(a2 + 100 * P1X_PER_DOLAR);
  });

  it('A14 · OFFLINE piyasa: tiki olmayan piyasa live:false ve giriş PRICE_OFFLINE (satır yok); hisse havuzu fiyat ve seans olsa bile listede yok, seans kuralı yerinde', async () => {
    // Yalnız BTC'nin tiki var
    const t0 = new Date('2026-09-26T10:27:05.000Z'); // Cumartesi
    const k = kaynak((_t, m) => (m === 'BTC' ? 100_000 : null));
    const hv = await havuzlariOku(A, k, t0);
    const canli = Object.fromEntries(hv.pools.map((p) => [p.id, p.live]));
    expect(canli['BTC-1m']).toBe(true);
    expect(canli['BTC-15m']).toBe(true);
    expect(canli['SOL-1m']).toBe(false);
    expect(canli['ETH-5m']).toBe(false);
    expect('AAPL-5m' in canli).toBe(false); // hisse: listede bile değil (KAPSAM)
    expect(hv.pools.map((p) => p.id)).toEqual(YAYIN_HAVUZLARI.map((p) => p.id));
    expect(hv.pools.some((p) => p.symbol.startsWith('SIM:'))).toBe(false);
    const sol = cagriTuru(t0.getTime(), SOL_1M);
    await expect(girisYap(A, sol.id, 'up', 10, k, t0)).rejects.toMatchObject({ code: 'PRICE_OFFLINE' });
    await expect(girisYap(A, { poolId: 'SOL-1m' }, 'up', 10, k, t0)).rejects.toMatchObject({ code: 'PRICE_OFFLINE' });
    await expect(girisYap(A, { poolId: 'KEYS-5m' }, 'up', 10, k, t0)).rejects.toMatchObject({ code: 'POOL_NOT_FOUND' });
    expect(await sayim('SkArcadeRound', `WHERE "poolId" = 'SOL-1m'`)).toBe(0);
    expect((await turuOku(A, k, t0, 'SOL-1m')).live).toBe(false);
    await expect(turuOku(A, k, t0, 'H2O-15m')).rejects.toMatchObject({ code: 'POOL_NOT_FOUND' });

    // Hisse (KAPSAM 2026-10-01): her piyasanın fiyatı akıyor ve Salı 15:00Z = New York 11:00, seans
    // içinde — yine de hisse havuzu YAYINDA DEĞİL. Kapı fiyat akışı değil, ilan edilen coin kümesi.
    // (Geçmiş bir Salı: ileri tarihli bir `now` gerçek zamanlı HTTP turunu da işlerdi.)
    const kh = kaynak(() => 200);
    const sali = new Date('2026-09-22T15:00:05.000Z');
    const hvSali = await havuzlariOku(C, kh, sali);
    expect(hvSali.pools.map((p) => p.id)).toEqual(YAYIN_HAVUZLARI.map((p) => p.id));
    expect(hvSali.pools.filter((p) => p.stock || ['AAPL', 'NVDA', 'SPCX', 'KEYS', 'H2O'].includes(p.market))).toEqual([]);
    expect(hvSali.pools.every((p) => p.live)).toBe(true); // kapsamdakiler canlı: eleyen fiyat değil
    await expect(turuOku(C, kh, sali, 'AAPL-5m')).rejects.toMatchObject({ code: 'POOL_NOT_FOUND' });
    await expect(girisYap(C, { poolId: 'NVDA-15m' }, 'up', 10, kh, sali)).rejects.toMatchObject({ code: 'POOL_NOT_FOUND' });
    await expect(sonuclar(C, kh, 'AAPL-15m', 10, sali)).rejects.toMatchObject({ code: 'POOL_NOT_FOUND' });
    const aaplSali = cagriTuru(sali.getTime(), AAPL_5M);
    await expect(girisYap(C, aaplSali.id, 'up', 10, kh, sali)).rejects.toMatchObject({ code: 'ROUND_LOCKED' });
    expect(await sayim('SkArcadeRound', `WHERE "market" IN ('AAPL', 'NVDA', 'SPCX')`)).toBe(0);
    // Hisse seans kuralı tasarım tablosu için yerinde (eksiltme yasak): Cumartesi kapalı, Salı seansta açık.
    expect(turAcilabilirMi(AAPL_5M, cagriTuru(t0.getTime(), AAPL_5M))).toBe(false);
    expect(turAcilabilirMi(AAPL_5M, aaplSali)).toBe(true);
    expect(turAcilabilirMi(BTC_1M, cagriTuru(t0.getTime(), BTC_1M))).toBe(true);
  });

  it('A15 · worker: `tikle()` vadesi gelen turu kilitler, sonra uzlaştırır (ödeme bir kez); run-worker kurar; süreç içi setTimeout yok', async () => {
    const w = turAnlari(new Date('2026-09-26T10:24:05.000Z'), SOL_1M);
    const k = kaynak((t) => (t <= w.lockAt ? 200 : 201));
    const ga = await girisYap(A, w.r.id, 'up', 10, k, w.t0);
    const gb = await girisYap(B, w.r.id, 'down', 10, k, w.t0);
    expect(await tikle(k, new Date(w.lockAt - 1))).toBe(0); // vade gelmedi
    expect(await tikle(k, w.kilitSonrasi)).toBe(1);
    expect((await prisma.skArcadeRound.findUniqueOrThrow({ where: { id: w.r.id } })).status).toBe('LOCKED');
    const aOnce = await p1x(A);
    expect(await tikle(k, w.kapanisSonrasi)).toBe(1);
    expect((await prisma.skArcadeRound.findUniqueOrThrow({ where: { id: w.r.id } })).status).toBe('SETTLED');
    expect(await p1x(A)).toBe(aOnce + 20 * P1X_PER_DOLAR);
    expect(await tikle(k, new Date(w.kapanisSonrasi.getTime() + 1_000))).toBe(0);
    expect(await p1x(A)).toBe(aOnce + 20 * P1X_PER_DOLAR);
    expect((await girisDurumu(B, gb.id, k, w.kapanisSonrasi))).toMatchObject({ status: 'SETTLED', outcome: 'loss' });
    void ga;

    const runner = readFileSync(join(__dirname, '../../src/workers/run-worker.ts'), 'utf8');
    expect(runner).toMatch(/startSkArcadeWorker\(\)/);
    const ctrl = readFileSync(join(__dirname, '../../src/features/sk-arcade/arcade.controller.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(ctrl).not.toMatch(/setTimeout|setInterval/);
  });

  it('A16 · entries · results · board: yalnız gerçek satırlar; keyset; seri gerçek sonuçlardan (VOID sayılmaz); board bugünün kârı', async () => {
    const now = new Date('2026-09-26T23:00:00.000Z');
    const k = kaynak(() => null);

    // entries: A'nın girişleri yeni → eski, sayfa 3 + imleç
    const s1 = await girislerim(A, k, { limit: 3 }, now);
    expect(anahtarlar(s1)).toEqual([...SOZLESME.girisler].sort());
    expect(s1.entries).toHaveLength(3);
    expect(anahtarlar(s1.entries[0])).toEqual([...SOZLESME.girisOzeti].sort());
    expect(s1.nextCursor).not.toBeNull();
    const s2 = await girislerim(A, k, { limit: 50, cursor: s1.nextCursor }, now);
    const hepsi = [...s1.entries, ...s2.entries];
    expect(new Set(hepsi.map((e) => e.id)).size).toBe(hepsi.length);
    expect(hepsi.length).toBe(await prisma.skArcadeEntry.count({ where: { userId: A } }));
    for (let i = 1; i < hepsi.length; i++) expect(hepsi[i - 1].createdAt >= hepsi[i].createdAt).toBe(true);
    // A'nın son uzlaşmış girişleri: SOL win → 10:18 win → 10:15 refund ⇒ 2 (gerçek zamanlı HTTP turu OPEN, sayılmaz)
    expect(s1.winsInARow).toBe(2);
    expect(hepsi.some((e) => e.status === 'OPEN' && e.outcome === null && e.poolId === 'BTC-1m')).toBe(true);
    expect(hepsi.some((e) => e.poolId === 'AAPL-5m')).toBe(false); // C'nin girişi A'ya görünmez

    // results: BTC-1m'nin gerçek turları (10:00 win-up · 10:03 up · 10:06 flat · 10:09 void · 10:12 void · 10:15 down · 10:18 up) + HTTP turu (OPEN, listelenmez)
    const r = await sonuclar(A, k, 'BTC-1m', 50, now);
    expect(anahtarlar(r)).toEqual([...SOZLESME.sonuclar].sort());
    expect(anahtarlar(r.results[0])).toEqual([...SOZLESME.sonucSatiri].sort());
    const sonuc = Object.fromEntries(r.results.map((x) => [new Date(x.lockAt).toISOString().slice(11, 16), x.result]));
    expect(sonuc).toEqual({ '10:01': 'up', '10:04': 'up', '10:07': 'flat', '10:10': 'void', '10:13': 'void', '10:16': 'down', '10:19': 'up' });
    expect(r.results.every((x) => x.entries > 0)).toBe(true); // girişsiz tur satır bırakmaz
    expect(r.streak).toEqual({ side: 'up', count: 1 });
    expect((await sonuclar(A, k, 'BTC-1m', 2, now)).results).toHaveLength(2);
    expect((await sonuclar(A, k, 'SOL-1m', 10, now)).streak).toEqual({ side: 'up', count: 1 });
    expect((await sonuclar(A, k, 'ETH-5m', 10, now))).toEqual({ poolId: 'ETH-5m', results: [], streak: null });
    await expect(sonuclar(A, k, 'SPCX-5m', 10, now)).rejects.toMatchObject({ code: 'POOL_NOT_FOUND' });

    // board: 2026-09-26 UTC gününün kârı. A: +50 (10:00) +100 (jackpot) +0 +0 +0 +0 +10 (SOL) = 160 · B: −50 −100 +0 +0 −10 = −160
    const bA = await board(A, k, now);
    expect(anahtarlar(bA)).toEqual([...SOZLESME.board].sort());
    expect(anahtarlar(bA.rows[0])).toEqual([...SOZLESME.boardSatiri].sort());
    expect(bA.window).toBe('today');
    expect(bA.windowStart).toBe('2026-09-26T00:00:00.000Z');
    expect(bA.players).toBe(2);
    expect(bA.rows.map((x) => [x.rank, x.userId, x.profit, x.you])).toEqual([[1, A, 160, true], [2, B, -160, false]]);
    expect(bA.me).toMatchObject({ rank: 1, you: true, handle: A.slice(0, 20) });
    const bC = await board(C, k, now);
    expect(bC.me).toBeNull();
    expect(bC.rows.every((x) => !x.you)).toBe(true);
    // #272 · (a) kesim bayrağı KAPALI → her satırda reward null (uydurma yok), anahtar var.
    await bayrak(SK_KESIM_BAYRAGI, false);
    const kapali = await board(A, k, now);
    expect(kapali.rows.map((x) => x.reward)).toEqual([null, null]);
    expect(kapali.me?.reward).toBeNull();
    // #272 · (b) bayrak AÇIK + arcade kulvarı kurulu → arcade havuzu (400 H2O / 250 Gold), play'inki değil.
    await bayrak(SK_KESIM_BAYRAGI, true);
    try {
      const iki = (n: number) => Math.round(n * 100) / 100;
      const acikB = await board(A, k, now);
      expect(acikB.rows.map((x) => x.reward)).toEqual([
        { key: 0, h2o: iki(laneReward(1, 400)), gold: iki(laneReward(1, 250)) },
        { key: 0, h2o: iki(laneReward(2, 400)), gold: iki(laneReward(2, 250)) },
      ]);
      expect(acikB.me?.reward).toEqual(acikB.rows[acikB.me!.rank - 1].reward);
      // #272 · (c) aynı veriyle `/sk/boards?lane=arcade` satırı: rank + userId + reward birebir.
      const kesim = await kesimBoard(A, 'arcade', 'today', now);
      expect(acikB.rows.map((x) => [x.rank, x.userId, x.reward])).toEqual(kesim.rows.map((x) => [x.rank, x.userId, x.reward]));
    } finally {
      await bayrak(SK_KESIM_BAYRAGI, false);
    }
    // Başka gün: boş, dürüst
    expect(await board(A, k, new Date('2026-09-27T12:00:00.000Z'))).toMatchObject({ rows: [], me: null, players: 0 });
  });

  it('#272 · (c) DAVRANIŞ: iki EŞİT kârlı oyuncu, uid büyük/küçük harfle ayrışır → arcade tahtası ve kesim aynı sıra + aynı ödül', async () => {
    // `<` (kod noktası): 'x272-Zed' < 'x272-abc' (Z=90 < a=97). `localeCompare`: 'abc' önce.
    // Kod `localeCompare`e dönerse ilk iddia ve kesimle eşitlik kırmızı (alfa RET 5913faf0 şartı 1).
    const now = new Date('2026-09-26T23:00:00.000Z');
    const k = kaynak(() => null);
    const Z = 'x272-Zed';
    const a = 'x272-abc';
    await hesapAc(Z);
    await hesapAc(a);
    const tur = await prisma.skArcadeRound.findFirstOrThrow({ select: { id: true } });
    const ortak = { roundId: tur.id, side: 'up', stake: 10, entryGold: 1, outcome: 'win', profit: 5, settledAt: new Date('2026-09-26T22:00:00.000Z') };
    await prisma.skArcadeEntry.create({ data: { ...ortak, userId: Z } });
    await prisma.skArcadeEntry.create({ data: { ...ortak, userId: a } });
    await bayrak(SK_KESIM_BAYRAGI, true);
    try {
      const b = await board(a, k, now);
      const z = b.rows.findIndex((x) => x.userId === Z);
      const ai = b.rows.findIndex((x) => x.userId === a);
      expect(z).toBeGreaterThan(-1);
      expect(ai).toBe(z + 1); // eşit kâr: Zed önce (kod noktası), sıra ardışık
      expect([b.rows[z].profit, b.rows[ai].profit]).toEqual([5, 5]);
      expect(b.rows[ai].rank).toBe(b.rows[z].rank + 1);
      expect(b.rows[z].reward).not.toBeNull();
      const kesim = await kesimBoard(a, 'arcade', 'today', now);
      expect(b.rows.map((x) => [x.rank, x.userId, x.reward])).toEqual(kesim.rows.map((x) => [x.rank, x.userId, x.reward]));
      expect(b.me?.reward).toEqual(kesim.me?.reward);
    } finally {
      await bayrak(SK_KESIM_BAYRAGI, false);
      await prisma.skArcadeEntry.deleteMany({ where: { userId: { in: [Z, a] } } });
    }
  });

  it('#272 · eşitlik bozma kesimle TEK kural: arcade tahtası `siralamaYap` kullanır (localeCompare yok)', () => {
    const metin = readFileSync(join(__dirname, '../../src/features/sk-arcade/arcade.service.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    const bas = metin.indexOf('export async function board(');
    expect(bas).toBeGreaterThan(-1);
    const govde = metin.slice(bas, metin.indexOf('\n}\n', bas));
    expect(govde).toMatch(/siralamaYap\(/);
    expect(govde).not.toMatch(/localeCompare/);
    expect(govde).toMatch(/kulvarOnizleme\('arcade', t\.rank\)/);
  });

  it('A10 · kalabalık YOK: tohum havuzu, sunum zorlaması, derinlik ve süreç içi zamanlayıcı servise girmez', () => {
    const kok = join(__dirname, '../../src/features/sk-arcade');
    for (const dosya of ['arcade.service.ts', 'arcade-tur.rules.ts', 'arcade.controller.ts', 'arcade.fiyat.ts', 'arcade.route.ts']) {
      const metin = readFileSync(join(kok, dosya), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      for (const yasak of ['crowdPools', 'jackpotPools', 'simulatedResults', 'poolScale', 'createRng', 'DEMO.field', 'setTimeout(']) {
        expect({ dosya, yasak, var: metin.includes(yasak) }).toEqual({ dosya, yasak, var: false });
      }
    }
  });

  it('A17 · göç yok: kapsam öncesinden kalan hisse turu satırı kendi market\'iyle kilitlenir ve uzlaşır (fiyat varsa SETTLED, yoksa VOID + iade); girişi okunur', async () => {
    // Kapsam öncesinde yazılmış olabilecek satırlar (o gün AAPL-5m yayındaydı): tur + giriş, doğrudan.
    // Bugünkü liste bu havuzu tanımaz; kilit/uzlaşma satırın kendi `market`ini okur.
    const sali = Date.parse('2026-09-22T15:05:00.000Z'); // AAPL-5m hizası, seans içinde
    const turlar = [havuzTuru(AAPL_5M, sali), havuzTuru(AAPL_5M, sali + 2 * AAPL_5M.roundMs)];
    for (const r of turlar) {
      await prisma.skArcadeRound.create({
        data: { id: r.id, poolId: AAPL_5M.id, market: 'AAPL', roundMs: AAPL_5M.roundMs, openAt: new Date(r.openAt), lockAt: new Date(r.lockAt), closeAt: new Date(r.closeAt) },
      });
    }
    const [g1, g2] = ['sk-arcade-eski-hisse-1', 'sk-arcade-eski-hisse-2'];
    await prisma.skArcadeEntry.create({ data: { id: g1, roundId: turlar[0].id, userId: C, side: 'up', stake: 10, entryGold: 1 } });
    await prisma.skArcadeEntry.create({ data: { id: g2, roundId: turlar[1].id, userId: C, side: 'down', stake: 10, entryGold: 1 } });
    expect(havuzBul(AAPL_5M.id)).toBeNull(); // listede yok

    // 1. tur: kilitte 200, kapanışta 201 → SETTLED win (tek başına: havuz kendisi). 2. tur: fiyat yok → VOID + iade.
    const k = kaynak((t, m) => (m !== 'AAPL' ? null : t <= turlar[0].closeAt ? (t <= turlar[0].lockAt ? 200 : 201) : null));
    const c0 = await p1x(C);
    const sonra = new Date(turlar[1].closeAt + 60_000);
    expect(await turleriIsle(k, sonra)).toBe(3); // 2 kilit (biri VOID) + 1 uzlaşma
    const [r1, r2] = await Promise.all(turlar.map((r) => prisma.skArcadeRound.findUniqueOrThrow({ where: { id: r.id } })));
    expect(r1).toMatchObject({ status: 'SETTLED', lockPrice: 200, closePrice: 201 });
    expect(r2.status).toBe('VOID');
    expect(await girisDurumu(C, g1, k, sonra)).toMatchObject({ status: 'SETTLED', poolId: 'AAPL-5m', outcome: 'win', payout: 10, refundedGold: false });
    expect(await girisDurumu(C, g2, k, sonra)).toMatchObject({ status: 'VOID', poolId: 'AAPL-5m', refundedGold: true });
    expect(await p1x(C)).toBe(c0 + 20 * P1X_PER_DOLAR); // ödeme 10 $ + iade 10 $, birer kez
    const liste = await girislerim(C, k, { limit: 50 }, sonra);
    expect(liste.entries.filter((e) => e.poolId === 'AAPL-5m').map((e) => e.id).sort()).toEqual([g1, g2]);
  });
});
