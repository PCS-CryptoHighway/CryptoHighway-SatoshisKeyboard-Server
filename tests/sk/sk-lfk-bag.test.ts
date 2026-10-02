/**
 * `/sk/lfk/*` — S5-a′ BAĞLARI (M4, 2026-10-02): seri · M2 zarıyla `+`/reforge ·
 * seri no / sezon / reforge sayısı · LSA klavye kaldıracı · kurul kademesi.
 *
 * Kaynak: `sk-prototype/src/store/store.ts` 1591-1719 (grantLfaDrop serial/
 * season/reforges · reforgeLfa · plusLfa · startFocus leverageOf + markStreak),
 * `screens/lfa/LfaItems.tsx` 52-83/145/163/194-206 · `screens/Leaderboards.tsx:123`.
 * Not: `M4-MIMARI-NOTU.md` :19 (tek Daily Streak) · :63 G10 · §3.6 · :308.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  B1 — SERİ · LASER: ilk (ödenen) bitiş CH kapısından seriyi işler
 *       (`UserMissionProgress.currentStreak` 0→1, cevapta `streak`); tekrar
 *       çağrı `streak: null`; VOID bitiş seriye DOKUNMAZ.
 *  B2 — SERİ · LSA: odak seansı BAŞLANGICI seriyi işler (prototip
 *       `startFocus` → `markStreak`); clientKey tekrarı `streak: null`.
 *  B3 — `+` M2 ZARIYLA: her deneme bir `SkRoll` (LFK_PLUS, refId = attemptId,
 *       ardışık nonce); başarı = `rollBps(serverSeed, clientSeed, nonce) <
 *       plusChanceBps(plus)` — tohum DB'den okunup YENİDEN hesaplanır; eşya
 *       yalnız başarıda +1 (başarısızlıkta yanmaz); gold bedeli düşer + iz
 *       (`SK_LFK_FORGE_COST`); adalet kaydı (önce/sonra/rollIds); aynı
 *       attemptId aynı cevap, ikinci bedel/atış yok; başka iş için
 *       ATTEMPT_ID_REUSED; +10'da MAX_PLUS; tohum açığa çıkınca `verifyRoll`
 *       gerçek kayıtta tutar, defter ucu `serverSeed`i verir.
 *  B4 — REFORGE: iki atış (LFK_REFORGE); ikincil güç = `reforgeAffix(r1, r2)`;
 *       `reforges` +1; bedel `reforgeCostGold(rarity)`.
 *  B5 — SERİ NO · SEZON: drop eşyası `1_000 + SkWallet.serialCounter`
 *       (klavyeyle ORTAK sayaç: klavye #1 → eşya No. 1002), sezon = başlamış en
 *       son `SkSeason.no`; DTO serial/season/reforges.
 *  B6 — LSA KALDIRACI: `SK_TERMINAL_KLAVYE_ENABLED` kapalı → Standard +0
 *       (1,0× · 1 gold); açık + kuşanılmış Paragon +3 → 2,3× · 2 gold, seansa
 *       donar (`leverage`, `batteryGold`, `keyboardId`, `odakKaldiraci`);
 *       VOID iadesi ALINAN bataryayı geri yazar; deneme bitmiş klavye →
 *       varsayılan yuva; `/me` `focusKeyboard`.
 *  B7 — KURUL KADEMESİ: satırlar kuşanılmış klavyenin tier/plus'ını taşır,
 *       klavyesiz oyuncu Standard +0 (prototip `kb?.tier ?? 'standard'`).
 *  B8 — GÖÇ add-only + taban aynası (DB istemez).
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: fiyat okuyucu `jest.mock` ile süreç başına TEST anahtarı.
 */
import request from 'supertest';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { rollBps, verifyRoll } from '../../src/features/sk-klavye/dice.rules';
import { leverageOf } from '../../src/features/sk-klavye/keyboard.rules';
import { istemciTohumunuDegistir } from '../../src/features/sk-zar/zar.service';
import { LFA_MAX_PLUS, plusChanceBps, plusCostGold, reforgeAffix, reforgeCostGold } from '../../src/features/sk-arena/lfa.rules';
import { laserCleanLedger } from '../../src/features/sk-lfk/laser-replay.rules';
import { FOCUS_OFFLINE_VOID_MS } from '../../src/features/sk-lfk/focus.rules';
import { odakBitir } from '../../src/features/sk-lfk/lfk.service';
import { KLAVYE_BAG_BAYRAGI, odakKaldiraci } from '../../src/features/sk-lfk/lfk.klavye';
import type { OdakTerminalKoprusu } from '../../src/features/sk-lfk/lfk.odak-koprusu';
import { seedSkItems } from '../../src/seed/sk-items.seed';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { hamJsonlar, sutundaOnYediHane } from '../utils/kesin-json';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-onboarding/strike.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return { ...gercek, redisFiyatKaynagi: (r?: unknown) => gercek.redisFiyatKaynagi(r, `test:sk-lfk-bag:${process.pid}`) };
});
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return { ...gercek, terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-lfk-bag:${process.pid}`) };
});
const TIK = (m: string) => `test:sk-lfk-bag:${process.pid}:${m}:1s`;

const LFK = 'SK_LFK_ENABLED';
const P1X_PER_DOLAR = 100;

const hesap = (k: string) => `sk_lfk_bag_${k}_00000000001`;
const SERI_L = hesap('seril'); // B1 LASER serisi
const SERI_V = hesap('seriv'); // B1 VOID
const SERI_O = hesap('serio'); // B2 odak serisi
const DEMIR = hesap('demir'); // B3/B4 demirci
const SERNO = hesap('serno'); // B5 + B7 (klavyeli)
const KLAVYESIZ = hesap('ksiz'); // B7 klavyesiz
const KAP = hesap('kapal'); // B6 bayrak kapalı
const ACIK = hesap('acikk'); // B6 bayrak açık
const DENEME = hesap('denem'); // B6 bitmiş deneme

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const post = (yol: string, uid: string, body: object = {}) => request(app).post(yol).set('Authorization', tok(uid)).send(body);
const get = (yol: string, uid: string) => request(app).get(yol).set('Authorization', tok(uid));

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
  await createMemoryCore(id);
}

const goldVer = (uid: string, n: number) => prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
const dolarVer = (uid: string, usd: number) =>
  applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * P1X_PER_DOLAR, idempotencyKey: `test:sk-lfk-bag:${process.pid}:${uid}`, pool: 'MAIN' });

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

const seri = async (uid: string) => (await prisma.userMissionProgress.findUnique({ where: { userId: uid } }))?.currentStreak ?? 0;

async function tikYaz(market: string, price: number, at = Date.now()) {
  await redisClient.zAdd(TIK(market), { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK(market), 120_000);
}

const klavye = (uid: string, g: { tier: 'standard' | 'paragon' | 'ancient'; plus: number; trialEndsAt?: Date | null }) =>
  prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier: g.tier, plus: g.plus, equipped: true, trialEndsAt: g.trialEndsAt ?? null, origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'sk-lfk-bag' }),
  );

const esyaYarat = (uid: string, baseId: string, over: Partial<{ rarity: string; plus: number }> = {}) =>
  prisma.skLfkItem.create({
    data: { userId: uid, baseId, rarity: over.rarity ?? 'rare', roll: 0.5, affixId: 'points', affixRoll: 0.5, plus: over.plus ?? 0, mode: 'REFLEX' },
  });

/** Temiz bir LASER koşusu: start → başlangıcı geri al → bitir (sunucu replay'i). */
async function temizKosu(uid: string) {
  const s = (await post('/sk/lfk/laser/start', uid)).body.data;
  await prisma.skLfkRun.update({ where: { id: s.runId }, data: { startedAt: new Date(Date.now() - 47_000) } });
  const { ledger } = laserCleanLedger(12, 200); // combo 10'da ilk drop zarı (ilk eşya kesin)
  return post('/sk/lfk/laser/finish', uid, { runId: s.runId, ...ledger });
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  const game = await prisma.game.create({ data: { name: 'gsklfkbag', slug: 'gsklfkbag', description: 'lfk bag test', status: 'ACTIVE', icon: '', gameCode: 'GSKLFKBAG' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'lfk bag test', imageUrl: '', status: 'ACTIVE' } });
  await seedSkItems(prisma);
  for (const id of [SERI_L, SERI_V, SERI_O, DEMIR, SERNO, KLAVYESIZ, KAP, ACIK, DENEME]) await hesapAc(id);
  for (const id of [SERI_O, KAP, ACIK, DENEME]) {
    await goldVer(id, 20);
    await dolarVer(id, 3_000);
  }
  await goldVer(DEMIR, 2_000);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(LFK, true);
  await bayrak(KLAVYE_BAG_BAYRAGI, false);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    for (const m of ['BTC', 'ETH', 'SOL', 'JUP']) await redisClient.del(TIK(m));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('B1–B2 · tek Daily Streak (CH kapısı)', () => {
  it('B1 · LASER: ilk bitiş seriyi işler (0→1, cevapta streak); tekrar null; VOID dokunmaz', async () => {
    expect(await seri(SERI_L)).toBe(0);
    const r = await temizKosu(SERI_L);
    expect([r.status, r.body.data.status]).toEqual([200, 'DONE']);
    expect(r.body.data.streak).toEqual({ currentStreak: 1 });
    expect(await seri(SERI_L)).toBe(1);
    const tekrar = await post('/sk/lfk/laser/finish', SERI_L, { runId: r.body.data.runId, hits: [], misses: [], endedMs: 0 });
    expect([tekrar.status, tekrar.body.data.points, tekrar.body.data.streak]).toEqual([200, r.body.data.points, null]);

    const v = (await post('/sk/lfk/laser/start', SERI_V)).body.data;
    await prisma.skLfkRun.update({ where: { id: v.runId }, data: { startedAt: new Date(Date.now() - 47_000) } });
    const vr = await post('/sk/lfk/laser/finish', SERI_V, { runId: v.runId, hits: [{ i: 0, tMs: 2_000 }], misses: [], endedMs: 45_000 });
    expect([vr.status, vr.body.code]).toEqual([422, 'LASER_REPLAY_MISMATCH']);
    expect(await seri(SERI_V)).toBe(0);
  });

  it('B2 · LSA: seans BAŞLANGICI seriyi işler; clientKey tekrarı streak null', async () => {
    await tikYaz('BTC', 100_000);
    expect(await seri(SERI_O)).toBe(0);
    const r = await post('/sk/lfk/focus/start', SERI_O, { durationS: 60, market: 'BTC', clientKey: 'lfk-bag-seri-0001' });
    expect(r.status).toBe(201);
    expect(r.body.data.streak).toEqual({ currentStreak: 1 });
    expect(await seri(SERI_O)).toBe(1);
    const t = await post('/sk/lfk/focus/start', SERI_O, { durationS: 60, market: 'BTC', clientKey: 'lfk-bag-seri-0001' });
    expect([t.status, t.body.data.sessionId, t.body.data.streak]).toEqual([200, r.body.data.sessionId, null]);
  });
});

describe('B3–B4 · demirci M2 zarıyla (adalet kaydı)', () => {
  it('B3 · `+`: SkRoll + yeniden hesaplanan zar; başarıda +1, başarısızlıkta yanmaz; bedel + iz + kayıt; idempotent; MAX_PLUS; verifyRoll', async () => {
    const e = await esyaYarat(DEMIR, 'lens');
    const g0 = await gold(DEMIR);
    let harcanan = 0;
    let basari = 0;
    let basarisiz = 0;
    let oncekiNonce: number | null = null;
    for (let i = 0; i < 8; i++) {
      const once = await prisma.skLfkItem.findUniqueOrThrow({ where: { id: e.id } });
      if (once.plus >= LFA_MAX_PLUS) break;
      const attemptId = `lfk-bag-plus-${process.pid}-${i}`;
      const r = await post(`/sk/lfk/items/${e.id}/plus`, DEMIR, { attemptId });
      expect(r.status).toBe(201);
      const d = r.body.data;
      expect(Object.keys(d).sort()).toEqual(['action', 'attemptId', 'chanceBps', 'costGold', 'createdAt', 'item', 'rolls', 'seed', 'success']);
      expect([d.action, d.attemptId, d.costGold, d.chanceBps, d.rolls.length]).toEqual(['plus', attemptId, plusCostGold(once.plus), plusChanceBps(once.plus), 1]);
      // Zar GERÇEK kayıttan yeniden hesaplanır (sunucu tohumu DB'de; yüzeyde değil).
      const atis = await prisma.skRoll.findFirstOrThrow({ where: { userId: DEMIR, refId: attemptId }, include: { seed: true } });
      expect([atis.purpose, atis.bps, atis.nonce]).toEqual(['LFK_PLUS', d.rolls[0].bps, d.rolls[0].nonce]);
      expect(rollBps(atis.seed.serverSeed, atis.clientSeed, atis.nonce)).toBe(atis.bps);
      expect(d.rolls[0].seedHash).toBe(atis.seed.hash);
      if (oncekiNonce != null && atis.nonce !== 0) expect(atis.nonce).toBe(oncekiNonce + 1); // advanceDice: ardışık
      oncekiNonce = atis.nonce;
      const beklenenBasari = atis.bps < plusChanceBps(once.plus);
      expect(d.success).toBe(beklenenBasari);
      const sonra = await prisma.skLfkItem.findUniqueOrThrow({ where: { id: e.id } });
      expect(sonra.plus).toBe(once.plus + (beklenenBasari ? 1 : 0));
      expect(d.item.plus).toBe(sonra.plus);
      if (beklenenBasari) basari++; else basarisiz++;
      harcanan += plusCostGold(once.plus);
      // adalet kaydı
      const l = await prisma.skLfkForgeLog.findUniqueOrThrow({ where: { userId_attemptId: { userId: DEMIR, attemptId } } });
      expect([l.action, l.itemId, l.costGold, l.chanceBps, l.success, l.rollIds]).toEqual(['PLUS', e.id, plusCostGold(once.plus), plusChanceBps(once.plus), beklenenBasari, [atis.id]]);
      expect([(l.beforeJson as { plus: number }).plus, (l.afterJson as { plus: number }).plus]).toEqual([once.plus, sonra.plus]);
    }
    expect(basari + basarisiz).toBeGreaterThanOrEqual(1);
    expect(await gold(DEMIR)).toBe(g0 - harcanan);
    const izler = await prisma.economyMutation.findMany({ where: { userId: DEMIR, kind: 'SK_LFK_FORGE_COST' } });
    expect(izler.length).toBe(basari + basarisiz);
    expect(izler.every((m) => m.idempotencyKey.startsWith(`sk-lfk-forge:${DEMIR}:`) && m.deltaGold === 0)).toBe(true);

    // aynı attemptId → aynı cevap, ikinci bedel/atış yok · başka iş → ATTEMPT_ID_REUSED
    const ilk = `lfk-bag-plus-${process.pid}-0`;
    const [gA, rA] = [await gold(DEMIR), await prisma.skRoll.count({ where: { userId: DEMIR } })];
    const tekrar = await post(`/sk/lfk/items/${e.id}/plus`, DEMIR, { attemptId: ilk });
    expect([tekrar.status, tekrar.body.data.attemptId, tekrar.body.data.rolls[0].nonce]).toEqual([200, ilk, (await prisma.skRoll.findFirstOrThrow({ where: { refId: ilk } })).nonce]);
    expect([await gold(DEMIR), await prisma.skRoll.count({ where: { userId: DEMIR } })]).toEqual([gA, rA]);
    const baska = await post(`/sk/lfk/items/${e.id}/reforge`, DEMIR, { attemptId: ilk });
    expect([baska.status, baska.body.code]).toEqual([409, 'ATTEMPT_ID_REUSED']);
    expect((await post(`/sk/lfk/items/${e.id}/plus`, DEMIR, { attemptId: 'kisa' })).status).toBe(400);

    // +10 → MAX_PLUS, bedel/atış yok
    const tavan = await esyaYarat(DEMIR, 'diode', { plus: LFA_MAX_PLUS });
    const m = await post(`/sk/lfk/items/${tavan.id}/plus`, DEMIR, { attemptId: `lfk-bag-max-${process.pid}` });
    expect([m.status, m.body.code, m.body.details]).toEqual([409, 'MAX_PLUS', { plus: LFA_MAX_PLUS, maxPlus: LFA_MAX_PLUS }]);
    expect([await gold(DEMIR), await prisma.skRoll.count({ where: { userId: DEMIR } })]).toEqual([gA, rA]);
    // başkasının eşyası 404
    expect((await post(`/sk/lfk/items/${e.id}/plus`, SERNO, {})).status).toBe(404);

    // Tohum AÇIĞA çıkınca: her LFK atışı verifyRoll ile gerçek kayıtta tutar; defter ucu serverSeed verir.
    await istemciTohumunuDegistir(DEMIR, 'abcdef0123456789');
    const atislar = await prisma.skRoll.findMany({ where: { userId: DEMIR, purpose: 'LFK_PLUS' }, include: { seed: true } });
    expect(atislar.length).toBe(basari + basarisiz);
    for (const a of atislar) {
      expect(a.seed.revealedAt).not.toBeNull();
      expect(verifyRoll({ serverSeed: a.seed.serverSeed, hash: a.seed.hash, clientSeed: a.clientSeed, nonce: a.nonce, bps: a.bps })).toBe(true);
    }
    const defter = await get(`/sk/lfk/items/${e.id}/forge-log`, DEMIR);
    expect(defter.status).toBe(200);
    expect(defter.body.data.length).toBe(basari + basarisiz);
    for (const x of defter.body.data) {
      expect(x.rolls[0].serverSeed).not.toBeNull();
      expect(rollBps(x.rolls[0].serverSeed, x.rolls[0].clientSeed, x.rolls[0].nonce)).toBe(x.rolls[0].bps);
    }
  });

  it('B4 · reforge: iki atış → reforgeAffix(r1, r2); reforges +1; bedel rarity\'den', async () => {
    const e = await esyaYarat(DEMIR, 'heatsink', { rarity: 'epic' });
    const g0 = await gold(DEMIR);
    const attemptId = `lfk-bag-ref-${process.pid}`;
    const r = await post(`/sk/lfk/items/${e.id}/reforge`, DEMIR, { attemptId });
    expect(r.status).toBe(201);
    const d = r.body.data;
    const atislar = await prisma.skRoll.findMany({ where: { userId: DEMIR, refId: attemptId }, include: { seed: true }, orderBy: { createdAt: 'asc' } });
    expect(atislar.map((a) => a.purpose)).toEqual(['LFK_REFORGE', 'LFK_REFORGE']);
    const sirali = [...atislar].sort((a, b) => (a.seedId === b.seedId ? a.nonce - b.nonce : a.createdAt.getTime() - b.createdAt.getTime()));
    for (const a of sirali) expect(rollBps(a.seed.serverSeed, a.clientSeed, a.nonce)).toBe(a.bps);
    expect(d.rolls.map((x: { bps: number }) => x.bps)).toEqual(sirali.map((a) => a.bps));
    const beklenen = reforgeAffix(sirali[0]!.bps, sirali[1]!.bps);
    const sonra = await prisma.skLfkItem.findUniqueOrThrow({ where: { id: e.id } });
    expect([sonra.affixId, sonra.reforges, sonra.plus]).toEqual([beklenen.affix, 1, 0]);
    expect(sonra.affixRoll).toBeCloseTo(beklenen.affixRoll, 12); // float8 gidiş-dönüşü son haneyi yuvarlar
    expect([d.success, d.chanceBps, d.costGold, d.item.affix, d.item.reforges]).toEqual([true, null, reforgeCostGold('epic'), beklenen.affix, 1]);
    expect(await gold(DEMIR)).toBe(g0 - reforgeCostGold('epic'));
    const l = await prisma.skLfkForgeLog.findUniqueOrThrow({ where: { userId_attemptId: { userId: DEMIR, attemptId } } });
    expect([l.action, l.rollIds]).toEqual(['REFORGE', sirali.map((a) => a.id)]);
    expect((l.afterJson as { reforges: number }).reforges).toBe(1);
  });
});

describe('B5 · seri no + sezon', () => {
  it('drop eşyası 1_000 + ortak sayaç (klavye #1 → No. 1002); sezon başlamış en son SkSeason; /me alanları', async () => {
    const kb = await klavye(SERNO, { tier: 'paragon', plus: 3 });
    expect(kb.serial).toBe(1);
    const gun = 86_400_000;
    await prisma.skSeason.create({ data: { no: 1, from: new Date(Date.now() - 70 * gun), to: new Date(Date.now() - 10 * gun), status: 'CLOSED' } });
    await prisma.skSeason.create({ data: { no: 2, from: new Date(Date.now() - 10 * gun), to: new Date(Date.now() + 50 * gun) } });
    const r = await temizKosu(SERNO);
    expect(r.status).toBe(200);
    expect(r.body.data.items).toHaveLength(1);
    expect(r.body.data.items[0]).toMatchObject({ serial: 1_002, season: 2, reforges: 0 });
    const w = await prisma.skWallet.findUniqueOrThrow({ where: { userId: SERNO } });
    expect(w.serialCounter).toBe(2);
    const me = (await get('/sk/lfk/me', SERNO)).body.data;
    expect(me.items.map((x: { serial: number; season: number }) => [x.serial, x.season])).toEqual([[1_002, 2]]);
  });
});

describe('B6 · LSA kaldıracı ve bataryası kuşanılmış klavyeden', () => {
  it('bayrak kapalı → Standard +0 (1,0× · 1 gold), klavye okunmaz', async () => {
    await tikYaz('BTC', 100_000);
    await klavye(KAP, { tier: 'paragon', plus: 3 });
    const g0 = await gold(KAP);
    const r = await post('/sk/lfk/focus/start', KAP, { durationS: 60, market: 'BTC' });
    expect(r.status).toBe(201);
    expect([r.body.data.leverage, r.body.data.battery, r.body.data.keyboardId]).toEqual([1, { gold: 1 }, null]);
    expect(await gold(KAP)).toBe(g0 - 1);
    const me = (await get('/sk/lfk/me', KAP)).body.data;
    expect([me.focusKeyboard.leverage, me.focusKeyboard.keyboardId, me.focusKeyboard.battery.gold]).toEqual([1, null, 1]);
  });

  it('bayrak açık → Paragon +3 = 2,3× · 2 gold; seansa donar; VOID iadesi alınan bataryayı yazar', async () => {
    await bayrak(KLAVYE_BAG_BAYRAGI, true);
    try {
      await tikYaz('BTC', 100_000);
      const kb = await klavye(ACIK, { tier: 'paragon', plus: 3 });
      const kaldirac = leverageOf('paragon', 3);
      expect(kaldirac).toBe(2.3);
      const me = (await get('/sk/lfk/me', ACIK)).body.data;
      expect(me.focusKeyboard).toMatchObject({ keyboardId: kb.id, tier: 'paragon', plus: 3, serial: kb.serial, leverage: kaldirac, battery: { gold: 2 } });
      const g0 = await gold(ACIK);
      const r = await post('/sk/lfk/focus/start', ACIK, { durationS: 60, market: 'BTC' });
      expect(r.status).toBe(201);
      const d = r.body.data;
      expect([d.leverage, d.battery, d.keyboardId]).toEqual([kaldirac, { gold: 2 }, kb.id]);
      expect(await gold(ACIK)).toBe(g0 - 2);
      const satir = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: d.sessionId } });
      expect([Number(satir.leverage), satir.batteryGold, satir.keyboardId]).toEqual([kaldirac, 2, kb.id]);
      expect(await odakKaldiraci(d.sessionId)).toBe(kaldirac);
      expect(await odakKaldiraci('yok')).toBeNull();
      expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-focus-stake:${d.sessionId}` } })).toBe(1);
      // Klavye seans içinde değişse de seans donmuş kaldıraçla kalır.
      await prisma.skKeyboard.update({ where: { id: kb.id }, data: { plus: 9 } });
      expect((await get(`/sk/lfk/focus/${d.sessionId}`, ACIK)).body.data.leverage).toBe(kaldirac);
      // OFFLINE ≥ 60 s → VOID: bankrol + ALINAN batarya (2) geri.
      const kopuk: OdakTerminalKoprusu = { kapanmislar: async () => [], equityP1x: async () => null, acikKapat: async () => false, acikIptal: async () => {} };
      const g1 = await gold(ACIK);
      const son = new Date(satir.endsAt.getTime() + FOCUS_OFFLINE_VOID_MS + 1_000);
      expect(await odakBitir(d.sessionId, kopuk, son)).toBe('VOID');
      expect(await gold(ACIK)).toBe(g1 + 2);
    } finally {
      await bayrak(KLAVYE_BAG_BAYRAGI, false);
    }
  });

  it('bayrak açık + deneme klavyesi bitmiş → varsayılan yuva (Standard +0)', async () => {
    await bayrak(KLAVYE_BAG_BAYRAGI, true);
    try {
      await tikYaz('BTC', 100_000);
      await klavye(DENEME, { tier: 'ancient', plus: 0, trialEndsAt: new Date(Date.now() - 60_000) });
      const r = await post('/sk/lfk/focus/start', DENEME, { durationS: 60, market: 'BTC' });
      expect([r.status, r.body.data.leverage, r.body.data.battery, r.body.data.keyboardId]).toEqual([201, 1, { gold: 1 }, null]);
    } finally {
      await bayrak(KLAVYE_BAG_BAYRAGI, false);
    }
  });
});

describe('B7 · kurul satırında klavye kademesi', () => {
  it('kuşanılmış klavye tier/plus; klavyesiz Standard +0', async () => {
    const r = await temizKosu(KLAVYESIZ);
    expect(r.status).toBe(200);
    // SERNO'nun klavyesi B5'te Paragon +3, kuşanılı.
    const kurul = (await get('/sk/lfk/me', KLAVYESIZ)).body.data.board;
    const satir = (uid: string) => kurul.rows.find((x: { userId: string }) => x.userId === uid);
    expect([satir(SERNO).tier, satir(SERNO).plus]).toEqual(['paragon', 3]);
    expect([satir(KLAVYESIZ).tier, satir(KLAVYESIZ).plus]).toEqual(['standard', 0]);
    expect([kurul.you.userId, kurul.you.tier, kurul.you.plus]).toEqual([KLAVYESIZ, 'standard', 0]);
    expect(kurul.rows.every((x: { tier: string | null; plus: number | null }) => x.tier != null && x.plus != null)).toBe(true);
  });
});

describe('B8 · göç add-only + taban aynası', () => {
  const KOK = join(__dirname, '../..');
  const sql = readFileSync(join(KOK, 'prisma/migrations/20261011170000_sk_lfk_bag/migration.sql'), 'utf8');
  const kod = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

  it('DROP / RENAME / daraltma / veri yazımı yok; sütunlar IF NOT EXISTS, NOT NULL ise DEFAULT\'lu; idempotent', () => {
    expect(kod.length).toBeGreaterThan(800); // vakum
    expect(kod).not.toMatch(/\bDROP\b|\bRENAME\b|\bALTER\s+COLUMN\b|\bSET\s+NOT\s+NULL\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bUPDATE\s+"/i);
    const eklemeler = kod.match(/ADD COLUMN[^\n,;]*/g) ?? [];
    expect(eklemeler.length).toBe(6); // SkLfkItem 3 + SkFocusSession 3
    for (const e of eklemeler) {
      expect(e).toMatch(/ADD COLUMN IF NOT EXISTS/);
      if (/NOT NULL/.test(e)) expect(e).toMatch(/DEFAULT/);
    }
    expect(kod).toMatch(/ALTER TYPE "SkRollPurpose" ADD VALUE IF NOT EXISTS 'LFK_PLUS'/);
    expect(kod).toMatch(/ALTER TYPE "SkRollPurpose" ADD VALUE IF NOT EXISTS 'LFK_REFORGE'/);
    const blok = kod.match(/EXCEPTION WHEN duplicate_object THEN NULL/g) ?? [];
    expect(blok.length).toBe((kod.match(/CREATE TYPE/g) ?? []).length + (kod.match(/ADD CONSTRAINT/g) ?? []).length);
    expect(kod.match(/CREATE TABLE (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(kod.match(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
  });

  it('damga tekil; taban yeni tabloyu ve tipi kurar, sütun eklemez', () => {
    const damgalar = readdirSync(join(KOK, 'prisma/migrations')).filter((d) => /^\d{14}_/.test(d)).map((d) => d.slice(0, 14));
    expect(damgalar).toContain('20261011170000');
    expect(new Set(damgalar).size).toBe(damgalar.length);
    const taban = readFileSync(join(KOK, 'prisma/migrations/0_baseline/migration.sql'), 'utf8');
    const i = taban.indexOf('SK (2.0) · M4 · S5-a′');
    expect(i).toBeGreaterThan(0);
    const ayna = taban.slice(i, taban.indexOf('(S5-a′ ayna sonu)'));
    expect(ayna).toMatch(/CREATE TYPE "SkLfkForgeAction"/);
    expect(ayna).toMatch(/CREATE TABLE "SkLfkForgeLog"/);
    expect(ayna).not.toMatch(/ADD COLUMN/);
  });
});

/** Satır metni (`::text`) ile Prisma okuması aynı değer; 17 haneli sayı adedi döner. */
async function kesinDenetle(tablo: 'SkLfkRun' | 'SkFocusSession' | 'SkLfkForgeLog' | 'SkCutoff', sutun: 'resultJson' | 'beforeJson' | 'afterJson' | 'lines'): Promise<{ satir: number; hane17: number }> {
  const hamlar = await hamJsonlar(tablo as never, sutun as never);
  const okuyucu = { SkLfkRun: prisma.skLfkRun, SkFocusSession: prisma.skFocusSession, SkLfkForgeLog: prisma.skLfkForgeLog, SkCutoff: prisma.skCutoff }[tablo] as unknown as {
    findUniqueOrThrow: (a: { where: { id: string } }) => Promise<Record<string, unknown>>;
  };
  for (const h of hamlar) expect((await okuyucu.findUniqueOrThrow({ where: { id: h.id } }))[sutun]).toEqual(h.deger);
  return sutundaOnYediHane(tablo as never, sutun as never);
}

describe('PJ · kesin Json (sk-prisma-kesin): demirci adillik defteri', () => {
  // DENETIM-PRISMA-JSON-2026-10-02 › B: `affixRoll = rollBps/9999`. Defter yazımı artık ham
  // `::jsonb`; ama `once`/`sonra` eşyanın `Float` sütunundan OKUNUR → kök kırpma orada
  // (denetim › C, ayrı iş) ve bugün deftere 17 haneli sayı ulaşmaz (ölçüldü: 0). Bu yüzden
  // nöbet: metin = Prisma okuması + defterin son hâli = eşya satırı (adillik kanıtı tutarlı).
  // Prisma nesnesiyle yazıma dönüşü statik nöbet yakalar (prisma-json-kesinlik › PJ1).
  it('SkLfkForgeLog before/after/resultJson: metin = Prisma okuması; son afterJson = eşya satırı', async () => {
    await kesinDenetle('SkLfkForgeLog', 'beforeJson');
    await kesinDenetle('SkLfkForgeLog', 'afterJson');
    const sonuc = await kesinDenetle('SkLfkForgeLog', 'resultJson');
    expect(sonuc.satir).toBeGreaterThan(0);
    const loglar = await prisma.skLfkForgeLog.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const son = new Map(loglar.map((l) => [l.itemId, l]));
    expect(son.size).toBeGreaterThan(0);
    for (const [itemId, l] of son) {
      const e = await prisma.skLfkItem.findUniqueOrThrow({ where: { id: itemId } });
      expect(l.afterJson).toEqual({ plus: e.plus, affix: e.affixId, affixRoll: e.affixRoll, reforges: e.reforges });
    }
  });
});
