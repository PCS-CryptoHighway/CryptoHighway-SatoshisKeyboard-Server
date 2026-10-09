/**
 * `/sk/lfk/*` — LASER replay · LSA odak seansı · LFK eşyaları (M4 · S5-a, 2026-09-29)
 *
 * Sözleşme: `M4-MIMARI-NOTU.md` §4.1 · §4.2 · §4.5 · §9 D2/D7/D10.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  L1 — KAPALI DOĞAR: `SK_LFK_ENABLED` kapalıyken her uç 404, satır yok.
 *  L2 — laser/start: tohum + `targetSeed` + REFLEX + koşu başı loadout;
 *       ikinci start AÇIK koşuyu döndürür (200 resumed, aynı runId).
 *  L3 — laser/finish TEMİZ: skor/not/gold/drop YALNIZ sunucu replay'inden;
 *       ilk drop kesin eşya (hesapta eşya yokken), boş yuvaya takılır;
 *       gold ödenir (`SK_LFK_REWARD`, tamsayı); tekrar çağrı aynı sonuç,
 *       ödeme BİR KEZ.
 *  L4 — VOID: sönmüş hedefe vuruş → 422 `LASER_REPLAY_MISMATCH`
 *       (DEAD_TARGET), koşu VOID, kayıt kalır, ödül/mutasyon yok; tekrar
 *       çağrı aynı 422. PAST_CLOCK · WALL_CLOCK · UNKNOWN_POWER · BAD_LEDGER.
 *  L5 — 10 dk: bitmeyen koşu `finish`te 409 RUN_EXPIRED; worker süpürür;
 *       süresi dolmuş açık koşu yerine start yeni koşu açar.
 *  L6 — loadout ANLIK GÖRÜNTÜ: koşu başında takılı eşyalar replay'e girer
 *       (güç + pasif), koşu içinde takas etkisiz; Overcharge puanı artırır.
 *  L7 — eşya uçları: tak/çıkar, 3 yuva (LOADOUT_FULL), başkasının eşyası
 *       404; `plus`/`reforge` S5-a′'dan beri M2 zarıyla açık — gold'suz
 *       hesapta 402 NO_GOLD (bedel gövdede), eşya değişmez (zar ölçümü
 *       `sk-lfk-bag.test.ts`).
 *  L8 — /me: eşyalar, yuvalar, son koşular (LASER + odak), açık koşu/seans,
 *       kurul YALNIZ gerçek DONE satırlardan (iki hesap, `you`), forge açık (S5-a′).
 *  F1 — focus/start: 1.000 $ = 100.000 P1X MAIN'den + batarya 1 gold TEK
 *       transaction (`SK_FOCUS_STAKE`); FOCUS_OPEN · clientKey tekrarı ·
 *       MARKET_OFFLINE · NO_BATTERY · NO_FUNDS (gold düşmez) · 400'ler.
 *  F2 — İKİ HESAP odak seansı, GERÇEK emirler (`POST /sk/terminal/positions`
 *       + `matchId`, S5-c maç dalı): A (Lock-on + iki kazanç; ikincisi açık
 *       kalır, bitişte köprü kapatır) ve B (bir kayıp) worker'la `endsAt`te
 *       biter; puan/not/gold satırlardan `focusResult` birebir; maç nakdi
 *       MAIN'e (`SK_FOCUS_PAYOUT`); cüzdana pozisyon ödemesi yok; `sk:lfk
 *       ended` kareleri yalnız kendi sahibine.
 *  F3 — equity < 1 $ (tüm nakit teminatta, fiyat çöker) → `endsAt`ten önce biter.
 *  F4 — OFFLINE: kapanış fiyatı yoksa bitiş bekler; `endsAt + 60 s`te VOID
 *       + giriş bankrolü ve batarya iadesi, puan yok; açık satır arena
 *       worker süpürmesinde ödemesiz kapanır.
 *  F5 — focus/:id/power: ITEM_NOT_IN_LOADOUT · POWER_NOT_FOCUS ·
 *       POWER_USED · SESSION_ENDED; GET vadesi geçmiş seansı tembel bitirir.
 *  F6 — VARSAYILAN KÖPRÜ = S5-c maç yolu: kapanmış FOCUS satırı
 *       `ActiveMission`dan; equity = nakit + işaret değeri; açığı canlı tikten
 *       terminalin tek kapanış yoluyla kapatır; fiyat yoksa false.
 *  F7 — ERKEN BİTİŞ (`POST /focus/:id/end`, bulgu I5-b): açık pozisyon
 *       terminalin kapanış yolundan canlı tikle, ÜCRETLİ kapanır; seans DONE,
 *       puan/not/gold satırlardan `focusResult` birebir (vade bitişiyle aynı
 *       hesap; prototipte erken bitişin ayrı etkisi yok); `endsAt` = bitiş
 *       anı; nakit MAIN'e bir kez; tekrar çağrı aynı gövde; başkasının seansı
 *       404; fiyat yoksa 409 MARKET_OFFLINE ve seans değişmez; VOID seans
 *       değişmez; worker sonradan dokunmaz; bitmiş seansa emir MATCH_OVER.
 *  W1 — worker `run-worker.ts`e kurulu; rota kaydı tek satır.
 *
 * ⚠ KÖPRÜ GERÇEK (S5-f birleşimi, 2026-09-29): stub kalktı; köprünün fiyat
 *   kaynağı test saatine sabitlenir (`sabitKaynak`), emirler HTTP'den.
 * ⚠ CANLI ANAHTARA YAZILMAZ: fiyat okuyucu `jest.mock` ile süreç başına bir
 *   TEST anahtarına yönlendirilir.
 */
import request from 'supertest';
import { readFileSync } from 'fs';
import { join } from 'path';

import { SkFocusSession } from '@prisma/client';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_YAYIN_KANALI } from '../../src/features/sk/sk.yayin';
import { REFLEX, hitPoints } from '../../src/features/sk-arena/lfa.rules';
import { laserCleanLedger, laserTargetSeed, replayLaser, type LaserLoadoutItem } from '../../src/features/sk-lfk/laser-replay.rules';
import { focusResult, type FocusTrade } from '../../src/features/sk-lfk/focus.rules';
import { varsayilanKopru } from '../../src/features/sk-lfk/lfk.odak-koprusu';
import { laserBitir, odakBitir, odakDurumu, odakErkenBitir } from '../../src/features/sk-lfk/lfk.service';
import { pozisyonAc, pozisyonuKapat } from '../../src/features/sk-terminal/terminal.service';
import type { TerminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { tikle } from '../../src/workers/sk-lfk.worker';
import { tikle as arenaTikle, yeniBellek as arenaBellek } from '../../src/workers/sk-arena.worker';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { hamJsonlar, sutundaOnYediHane } from '../utils/kesin-json';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-onboarding/strike.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return {
    ...gercek,
    redisFiyatKaynagi: (r?: unknown) => gercek.redisFiyatKaynagi(r, `test:sk-lfk:${process.pid}`),
  };
});
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return { ...gercek, terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-lfk:${process.pid}`) };
});
const TIK_ONEKI = `test:sk-lfk:${process.pid}`;
const TIK = (m: string) => `${TIK_ONEKI}:${m}:1s`;

const LFK = 'SK_LFK_ENABLED';
const TERMINAL = 'SK_TERMINAL_ENABLED';
const P1X_PER_DOLAR = 100;

const A = 'sk_lfk_player_a_000000000001';
const B = 'sk_lfk_player_b_000000000001';
const C = 'sk_lfk_player_c_000000000001'; // gold'suz, parasız
const D = 'sk_lfk_player_d_000000000001'; // terminal köprü ölçümü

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
  await createMemoryCore(id); // MAIN 3.000 P1X = 30 $
}

async function goldVer(uid: string, n: number) {
  await prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
}

async function dolarVer(uid: string, usd: number, anahtar: string) {
  await applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * P1X_PER_DOLAR, idempotencyKey: `test:sk-lfk:${process.pid}:${anahtar}`, pool: 'MAIN' });
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

async function tikYaz(market: string, price: number, at = Date.now()) {
  await redisClient.zAdd(TIK(market), { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK(market), 120_000);
}

/** Koşunun başlangıcını geri alır (HTTP `finish` gerçek saatle koşar; 45 s beklemek yerine). */
async function kosuyuGeriAl(runId: string, ms: number) {
  await prisma.skLfkRun.update({ where: { id: runId }, data: { startedAt: new Date(Date.now() - ms) } });
}

async function esyaYarat(uid: string, baseId: string, over: Partial<{ rarity: string; roll: number; affixId: string; affixRoll: number; plus: number; equipped: boolean }> = {}) {
  return prisma.skLfkItem.create({
    data: { userId: uid, baseId, rarity: over.rarity ?? 'rare', roll: over.roll ?? 0.5, affixId: over.affixId ?? 'points', affixRoll: over.affixRoll ?? 0.5, plus: over.plus ?? 0, mode: baseId === 'scope' ? 'FOCUS' : baseId === 'sigil' ? 'BOTH' : 'REFLEX', equipped: over.equipped ?? false },
  });
}

/** WS yayını: gerçek kanala abone ikinci istemci. */
const kareler: { type: string; payload: { tur: string; matchId?: string; kind?: string }; yon?: { room?: string; to?: string[] } }[] = [];
let abone: ReturnType<typeof redisClient.duplicate> | null = null;
const yayinBekle = async (ms = 150) => new Promise((r) => setTimeout(r, ms));

/** Köprünün fiyat kaynağı (worker/servis zamanı test saatidir): sabit fiyat ya da OFFLINE. */
const sabitKaynak = (price: number | null): TerminalFiyatKaynagi => ({
  olc: async (_m, t) => (price == null ? null : { price, at: t }),
  son: async () => (price == null ? null : { price, at: Date.now() }),
});

/** GERÇEK emir: `POST /sk/terminal/positions` + `matchId` (S5-c maç dalı; teminat maç nakdinden). */
let emirNo = 0;
const odakEmri = (uid: string, sessionId: string, govde: object) =>
  post('/sk/terminal/positions', uid, { mode: 'fun', clientKey: `sk-lfk-odak-${process.pid}-${++emirNo}`, matchId: sessionId, ...govde });
const odakKapat = (uid: string, id: string) =>
  post(`/sk/terminal/positions/${id}/close`, uid, { clientKey: `sk-lfk-kapa-${process.pid}-${++emirNo}` });

/** Seansın defteri doğrudan satırlardan (köprüden bağımsız ölçüm): kapanış sırasıyla net $ ve maç nakdi. */
async function odakDefteri(sessionId: string, bankrolP1x = 100_000) {
  const rows = await prisma.activeMission.findMany({ where: { matchId: sessionId }, orderBy: { closedAt: 'asc' } });
  const trades: FocusTrade[] = rows.filter((r) => r.status === 'CLOSED').map((r) => ({ closedAt: r.closedAt!.getTime(), pnlNetUsd: (Number(r.payoutP1x) - Number(r.baseEnergy)) / P1X_PER_DOLAR }));
  const nakit = rows.reduce((n, r) => n - Number(r.baseEnergy) + (r.status === 'CLOSED' ? Number(r.payoutP1x) : 0), bankrolP1x);
  return { rows, trades, nakit };
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  abone = redisClient.duplicate();
  await abone.connect();
  await abone.subscribe(SK_YAYIN_KANALI, (m) => kareler.push(JSON.parse(m)));
  await resetDatabase();
  for (const id of [A, B, C, D]) await hesapAc(id);
  const game = await prisma.game.create({ data: { name: 'gsklfk', slug: 'gsklfk', description: 'lfk test', status: 'ACTIVE', icon: '', gameCode: 'GSKLFK' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'lfk test', imageUrl: '', status: 'ACTIVE' } });
  for (const id of [A, B, D]) await goldVer(id, 20);
  await dolarVer(A, 3_000, 'a');
  await dolarVer(B, 3_000, 'b');
  await dolarVer(D, 3_000, 'd');
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (abone?.isOpen) {
    await abone.unsubscribe(SK_YAYIN_KANALI);
    await abone.close();
  }
  if (redisClient.isOpen) {
    for (const m of ['BTC', 'ETH', 'SOL', 'JUP']) await redisClient.del(TIK(m));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('L · LASER + eşyalar (HTTP)', () => {
  it('L1 · kapalı doğar: bayrak kapalıyken her uç 404, satır yok', async () => {
    await bayrak(LFK, false);
    for (const yol of ['/sk/lfk/me', '/sk/lfk/focus/x']) expect({ yol, s: (await get(yol, A)).status }).toEqual({ yol, s: 404 });
    for (const yol of ['/sk/lfk/laser/start', '/sk/lfk/laser/finish', '/sk/lfk/focus/start', '/sk/lfk/focus/x/power', '/sk/lfk/items/x/equip', '/sk/lfk/items/x/plus', '/sk/lfk/items/x/reforge']) {
      expect({ yol, s: (await post(yol, A)).status }).toEqual({ yol, s: 404 });
    }
    expect([await prisma.skLfkRun.count(), await prisma.skFocusSession.count()]).toEqual([0, 0]);
    await bayrak(LFK, true);
  });

  let run1 = '';
  it('L2 · start: tohum + targetSeed + REFLEX + loadout; ikinci start aynı açık koşu (200 resumed)', async () => {
    const r = await post('/sk/lfk/laser/start', A);
    expect(r.status).toBe(201);
    const d = r.body.data;
    expect(Object.keys(d).sort()).toEqual(['expiresAt', 'loadout', 'resumed', 'rules', 'runId', 'seed', 'startedAt', 'targetSeed']);
    expect([d.resumed, d.loadout, d.rules.runMs, d.targetSeed]).toEqual([false, [], REFLEX.runMs, laserTargetSeed(d.seed, d.runId)]);
    expect(new Date(d.expiresAt).getTime() - new Date(d.startedAt).getTime()).toBe(10 * 60_000);
    const r2 = await post('/sk/lfk/laser/start', A);
    expect([r2.status, r2.body.data.runId, r2.body.data.seed, r2.body.data.resumed]).toEqual([200, d.runId, d.seed, true]);
    run1 = d.runId;
  });

  it('L3 · temiz defter: sunucu replay puanı; ilk drop kesin eşya ve takılı; gold bir kez', async () => {
    const run = await prisma.skLfkRun.findUniqueOrThrow({ where: { id: run1 } });
    const { ledger } = laserCleanLedger(12, 200); // combo 10'da ilk drop zarı
    const beklenen = replayLaser({ seed: run.seed, runId: run.id, ledger, loadout: [], forceFirstItem: true });
    if (!beklenen.ok) throw new Error('clean ledger must replay');
    expect([beklenen.hits, beklenen.maxCombo, beklenen.drops.length, beklenen.drops[0]!.kind]).toEqual([12, 12, 1, 'item']);
    const gold0 = await gold(A);
    await kosuyuGeriAl(run1, 47_000);
    const r = await post('/sk/lfk/laser/finish', A, { runId: run1, ...ledger, points: 999_999 /* istemci skoru okunmaz */ });
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect([d.status, d.points, d.grade, d.hits, d.misses, d.wrong, d.maxCombo]).toEqual(['DONE', beklenen.points, beklenen.grade, 12, beklenen.misses, 0, 12]);
    expect(d.gold).toBe(Math.round(beklenen.gold));
    expect(d.items).toHaveLength(1);
    expect(d.items[0]).toMatchObject({ equipped: true, plus: 0 });
    expect(await gold(A)).toBe(gold0 + d.gold);
    const mut = await prisma.economyMutation.findMany({ where: { userId: A, kind: 'SK_LFK_REWARD' } });
    expect(mut.map((m) => [m.idempotencyKey, m.deltaGold])).toEqual([[`sk-lfk-reward:${run1}`, d.gold]]);
    const satir = await prisma.skLfkRun.findUniqueOrThrow({ where: { id: run1 } });
    expect([satir.status, satir.points, satir.dropItemId, satir.gold]).toEqual(['DONE', beklenen.points, d.items[0].id, d.gold]);
    // tekrar: aynı sonuç, ödeme yok
    const r2 = await post('/sk/lfk/laser/finish', A, { runId: run1, ...ledger });
    expect([r2.status, r2.body.data.points, r2.body.data.gold]).toEqual([200, d.points, d.gold]);
    expect(await gold(A)).toBe(gold0 + d.gold);
    expect(await prisma.skLfkItem.count({ where: { userId: A } })).toBe(1);
  });

  it('L4 · VOID: sönmüş hedefe vuruş 422 DEAD_TARGET, kayıt kalır, ödül yok; öteki nedenler', async () => {
    const s = (await post('/sk/lfk/laser/start', A)).body.data;
    await kosuyuGeriAl(s.runId, 47_000);
    const gold0 = await gold(A);
    const defter = { hits: [{ i: 0, tMs: 2_000 }], misses: [], powers: [], endedMs: REFLEX.runMs };
    const r = await post('/sk/lfk/laser/finish', A, { runId: s.runId, ...defter });
    expect([r.status, r.body.code, r.body.details?.reason, r.body.details?.atMs]).toEqual([422, 'LASER_REPLAY_MISMATCH', 'DEAD_TARGET', 2_000]);
    const satir = await prisma.skLfkRun.findUniqueOrThrow({ where: { id: s.runId } });
    expect([satir.status, satir.voidReason, satir.points, satir.gold]).toEqual(['VOID', 'DEAD_TARGET', null, null]);
    expect(satir.hitsJson).toEqual(defter);
    expect(await gold(A)).toBe(gold0);
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-lfk-reward:${s.runId}` } })).toBe(0);
    const r2 = await post('/sk/lfk/laser/finish', A, { runId: s.runId, hits: [], misses: [], endedMs: 0 });
    expect([r2.status, r2.body.details?.reason]).toEqual([422, 'DEAD_TARGET']);

    const neden = async (govde: object, geri = 47_000) => {
      const k = (await post('/sk/lfk/laser/start', B)).body.data;
      await kosuyuGeriAl(k.runId, geri);
      const x = await post('/sk/lfk/laser/finish', B, { runId: k.runId, ...govde });
      return [x.status, x.body.details?.reason ?? x.body.code];
    };
    expect(await neden({ hits: [], misses: [REFLEX.runMs], endedMs: REFLEX.runMs })).toEqual([422, 'PAST_CLOCK']);
    expect(await neden({ hits: [], misses: [], endedMs: REFLEX.runMs + 501 })).toEqual([422, 'PAST_CLOCK']);
    expect(await neden({ hits: [], misses: [], endedMs: REFLEX.runMs }, 5_000)).toEqual([422, 'WALL_CLOCK']);
    expect(await neden({ hits: [], misses: [], powers: [{ itemId: 'nope', tMs: 10 }], endedMs: REFLEX.runMs })).toEqual([422, 'UNKNOWN_POWER']);
    expect(await neden({ hits: [{ i: 0, tMs: 900 }], misses: [], endedMs: 500 })).toEqual([422, 'BAD_LEDGER']);
    // biçim hatası doğrulayıcıda (koşuya dokunmaz)
    expect((await post('/sk/lfk/laser/finish', B, { runId: 'x', hits: [{ i: -1, tMs: 1 }], misses: [], endedMs: 1 })).status).toBe(400);
    expect((await post('/sk/lfk/laser/finish', B, { runId: 'yok', hits: [], misses: [], endedMs: 1 })).status).toBe(404);
    expect((await post('/sk/lfk/laser/finish', A, { runId: s.runId.slice(0, -1) + (s.runId.endsWith('z') ? 'y' : 'z') /* cuid 'z' ile bitebilir: her zaman BAŞKA kimlik */, hits: [], misses: [], endedMs: 1 })).status).toBe(404);
  });

  it('L5 · 10 dk: bitmeyen koşu 409 RUN_EXPIRED; worker süpürür; start yeni koşu açar', async () => {
    const k = (await post('/sk/lfk/laser/start', B)).body.data;
    await kosuyuGeriAl(k.runId, 10 * 60_000 + 1);
    const r = await post('/sk/lfk/laser/finish', B, { runId: k.runId, hits: [], misses: [], endedMs: REFLEX.runMs });
    expect([r.status, r.body.code]).toEqual([409, 'RUN_EXPIRED']);
    expect((await prisma.skLfkRun.findUniqueOrThrow({ where: { id: k.runId } })).voidReason).toBe('RUN_EXPIRED');

    const k2 = (await post('/sk/lfk/laser/start', B)).body.data;
    await kosuyuGeriAl(k2.runId, 11 * 60_000);
    const t = await tikle(varsayilanKopru(sabitKaynak(100_000)), new Date());
    expect(t.laser).toBe(1);
    expect((await prisma.skLfkRun.findUniqueOrThrow({ where: { id: k2.runId } })).status).toBe('VOID');

    const k3 = (await post('/sk/lfk/laser/start', B)).body.data;
    await kosuyuGeriAl(k3.runId, 11 * 60_000);
    const k4 = await post('/sk/lfk/laser/start', B);
    expect([k4.status, k4.body.data.resumed, k4.body.data.runId === k3.runId]).toEqual([201, false, false]);
    expect((await prisma.skLfkRun.findUniqueOrThrow({ where: { id: k3.runId } })).voidReason).toBe('RUN_EXPIRED');
    await prisma.skLfkRun.update({ where: { id: k4.body.data.runId }, data: { status: 'VOID', voidReason: 'TEST_CLEANUP' } });
  });

  it('L6 · loadout anlık görüntüsü: Overcharge puanı artırır; koşu içinde takas etkisiz', async () => {
    const diode = await esyaYarat(B, 'diode', { equipped: true, rarity: 'epic', affixId: 'points' });
    const k = (await post('/sk/lfk/laser/start', B)).body.data;
    expect(k.loadout.map((x: { id: string }) => x.id)).toEqual([diode.id]);
    expect(k.loadout[0].active.id).toBe('overcharge');
    const { ledger } = laserCleanLedger(6, 250);
    const guclu = { ...ledger, powers: [{ itemId: diode.id, tMs: 100 }] };
    // koşu içinde çıkar: görüntü değişmez
    expect((await post(`/sk/lfk/items/${diode.id}/equip`, B, { equipped: false })).status).toBe(200);
    await kosuyuGeriAl(k.runId, 47_000);
    const r = await post('/sk/lfk/laser/finish', B, { runId: k.runId, ...guclu });
    expect(r.status).toBe(200);
    const run = await prisma.skLfkRun.findUniqueOrThrow({ where: { id: k.runId } });
    const gor = run.loadoutJson as unknown as LaserLoadoutItem[];
    const beklenen = replayLaser({ seed: run.seed, runId: run.id, ledger: guclu, loadout: gor, forceFirstItem: false });
    const gucsuz = replayLaser({ seed: run.seed, runId: run.id, ledger, loadout: gor, forceFirstItem: false });
    const hic = replayLaser({ seed: run.seed, runId: run.id, ledger, loadout: [], forceFirstItem: false });
    if (!beklenen.ok || !gucsuz.ok || !hic.ok) throw new Error('replay');
    expect(r.body.data.points).toBe(beklenen.points);
    expect([beklenen.maxCombo, gucsuz.maxCombo]).toEqual([12, 6]); // 6 vuruş × 2 (Overcharge)
    expect(beklenen.points).toBeGreaterThan(gucsuz.points);
    expect(gucsuz.points).toBeGreaterThan(hic.points); // pasif (points affix) da görüntüden
  });

  it('L7 · eşya uçları: 3 yuva, LOADOUT_FULL, başkasının eşyası 404, plus/reforge gold\'suz 402 NO_GOLD', async () => {
    const e = await Promise.all(['lens', 'sigil', 'heatsink', 'scope'].map((b) => esyaYarat(C, b)));
    for (const x of e.slice(0, 3)) expect((await post(`/sk/lfk/items/${x.id}/equip`, C)).status).toBe(200);
    const dolu = await post(`/sk/lfk/items/${e[3]!.id}/equip`, C, { equipped: true });
    expect([dolu.status, dolu.body.code]).toEqual([409, 'LOADOUT_FULL']);
    const cik = await post(`/sk/lfk/items/${e[0]!.id}/equip`, C, { equipped: false });
    expect(cik.body.data.loadout.map((x: { id: string }) => x.id)).toEqual([e[1]!.id, e[2]!.id]);
    const tak = await post(`/sk/lfk/items/${e[3]!.id}/equip`, C);
    expect([tak.status, tak.body.data.item.equipped, tak.body.data.loadout.length]).toEqual([200, true, 3]);
    expect(Object.keys(tak.body.data.item).sort()).toEqual(['acquiredAt', 'active', 'affix', 'affixRoll', 'baseId', 'equipped', 'id', 'mode', 'name', 'nftItemId', 'passive', 'plus', 'rarity', 'reforges', 'roll', 'season', 'secondary', 'serial']);
    expect((await post(`/sk/lfk/items/${e[0]!.id}/equip`, A)).status).toBe(404);
    const plus = await post(`/sk/lfk/items/${e[0]!.id}/plus`, C);
    expect([plus.status, plus.body.code, plus.body.details]).toEqual([402, 'NO_GOLD', { action: 'plus', costGold: 15 }]);
    const ref = await post(`/sk/lfk/items/${e[0]!.id}/reforge`, C);
    expect([ref.status, ref.body.code, ref.body.details.costGold]).toEqual([402, 'NO_GOLD', 31]);
    expect(await prisma.skLfkForgeLog.count({ where: { userId: C } })).toBe(0);
    expect((await post('/sk/lfk/items/yok/plus', C)).status).toBe(404);
    expect((await prisma.skLfkItem.findUniqueOrThrow({ where: { id: e[0]!.id } })).plus).toBe(0);
  });
});

describe('F · LSA odak seansı', () => {
  it('F1 · start: bankrol + batarya tek transaction; FOCUS_OPEN · clientKey · OFFLINE · NO_BATTERY · NO_FUNDS · 400', async () => {
    const yok = await post('/sk/lfk/focus/start', A, { durationS: 60, market: 'SOL' });
    expect([yok.status, yok.body.code]).toEqual([409, 'MARKET_OFFLINE']);
    await tikYaz('BTC', 100_000);
    expect((await post('/sk/lfk/focus/start', A, { durationS: 90, market: 'BTC' })).status).toBe(400);
    expect((await post('/sk/lfk/focus/start', A, { durationS: 60, market: 'DOGE' })).status).toBe(400);
    const [p0, g0] = [await p1x(C), await gold(C)];
    const c1 = await post('/sk/lfk/focus/start', C, { durationS: 60, market: 'BTC' });
    expect([c1.status, c1.body.code]).toEqual([409, 'NO_BATTERY']);
    await goldVer(C, 3);
    const c2 = await post('/sk/lfk/focus/start', C, { durationS: 60, market: 'BTC' });
    expect([c2.status, c2.body.code]).toEqual([409, 'NO_FUNDS']);
    expect([await p1x(C), await gold(C)]).toEqual([p0, g0 + 3]); // gold düşmedi
    expect(await prisma.skFocusSession.count({ where: { userId: C } })).toBe(0);
  });

  it('F2 · iki hesap, GERÇEK terminal emirleri (matchId): A (Lock-on + iki kazanç, biri köprüde kapanır) ve B (kayıp) worker ile biter; puan focusResult birebir; nakit MAIN\'e', async () => {
    await bayrak(TERMINAL, true);
    await tikYaz('BTC', 100_000);
    const scope = await esyaYarat(A, 'scope', { rarity: 'epic', affixId: 'gold', affixRoll: 1 });
    await post(`/sk/lfk/items/${scope.id}/equip`, A);
    const [pA0, gA0, pB0, gB0] = [await p1x(A), await gold(A), await p1x(B), await gold(B)];
    const t0 = Date.now();
    const sa = await post('/sk/lfk/focus/start', A, { durationS: 60, market: 'BTC', clientKey: 'focus-key-A-0001' });
    expect(sa.status).toBe(201);
    const a = sa.body.data;
    expect(Object.keys(a).sort()).toEqual(['bankrollP1x', 'battery', 'durationS', 'endsAt', 'keyboardId', 'leverage', 'loadout', 'market', 'position', 'powers', 'remainingMs', 'result', 'sessionId', 'stakeP1x', 'startedAt', 'status', 'streak']);
    expect([a.leverage, a.keyboardId]).toEqual([1, null]); // SK_TERMINAL_KLAVYE_ENABLED kapalı → Standard +0
    expect(a.position).toBeNull(); // LFK uçları (2026-10-02): açık odak pozisyonu; henüz emir yok
    expect([a.status, a.bankrollP1x, a.stakeP1x, a.battery, a.durationS, a.result]).toEqual(['OPEN', 100_000, 100_000, { gold: 1 }, 60, null]);
    expect(new Date(a.endsAt).getTime() - new Date(a.startedAt).getTime()).toBe(60_000);
    expect(a.loadout.map((x: { id: string }) => x.id)).toContain(scope.id);
    expect([await p1x(A), await gold(A)]).toEqual([pA0 - 100_000, gA0 - 1]);
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-focus-stake:${a.sessionId}` } })).toBe(1);
    // clientKey tekrarı aynı seans; başka start FOCUS_OPEN
    const tekrar = await post('/sk/lfk/focus/start', A, { durationS: 60, market: 'BTC', clientKey: 'focus-key-A-0001' });
    expect([tekrar.status, tekrar.body.data.sessionId]).toEqual([200, a.sessionId]);
    const ikinci = await post('/sk/lfk/focus/start', A, { durationS: 180, market: 'BTC' });
    expect([ikinci.status, ikinci.body.code]).toEqual([409, 'FOCUS_OPEN']);
    expect(await p1x(A)).toBe(pA0 - 100_000);
    const b = (await post('/sk/lfk/focus/start', B, { durationS: 60, market: 'BTC' })).body.data;

    // Maç dalının kapıları: yanlış piyasa · başkasının seansı
    await tikYaz('ETH', 3_000);
    const yanlisPiyasa = (await odakEmri(A, a.sessionId, { marketId: 'ETH', side: 'long', margin: 10 })).body;
    expect([yanlisPiyasa.code, yanlisPiyasa.details]).toEqual(['MATCH_MARKET', { marketId: 'BTC' }]); // Blok 136: maçın piyasası açık
    expect((await odakEmri(B, a.sessionId, { marketId: 'BTC', side: 'long', margin: 10 })).body.code).toBe('MATCH_NOT_FOUND');

    // A: Lock-on, sonra long 200 $ → 101.000'de kapat (kazanç, Lock-on penceresinde)
    const guc = await post(`/sk/lfk/focus/${a.sessionId}/power`, A, { itemId: scope.id });
    expect([guc.status, guc.body.data.powers.length]).toEqual([200, 1]);
    const lockAt = guc.body.data.powers[0].at;
    const a1 = await odakEmri(A, a.sessionId, { marketId: 'BTC', side: 'long', margin: 200 });
    expect(a1.status).toBe(201);
    expect(await p1x(A)).toBe(pA0 - 100_000); // teminat cüzdandan DEĞİL
    const nakitAcik = (await get(`/sk/lfk/focus/${a.sessionId}`, A)).body.data.bankrollP1x;
    expect(nakitAcik).toBe(100_000 - 20_000); // DTO: nakit (açığın teminatı hariç)
    const ikinciAcik = await odakEmri(A, a.sessionId, { marketId: 'BTC', side: 'short', margin: 10 });
    expect([ikinciAcik.status, ikinciAcik.body.code]).toEqual([409, 'POSITION_OPEN']); // maç başına tek açık
    await tikYaz('BTC', 101_000);
    expect((await odakKapat(A, a1.body.id)).status).toBe(200);
    // A: ikinci long 300 $ açık kalır → bitişte köprü 102.000'den kapatır (Lock-on bitmiş)
    const a2 = await odakEmri(A, a.sessionId, { marketId: 'BTC', side: 'long', margin: 300 });
    expect(a2.status).toBe(201);
    // B: short 500 $ → 101.000'de kapat (kayıp)
    await tikYaz('BTC', 100_000);
    const b1 = await odakEmri(B, b.sessionId, { marketId: 'BTC', side: 'short', margin: 500 });
    expect(b1.status).toBe(201);
    await tikYaz('BTC', 101_000);
    expect((await odakKapat(B, b1.body.id)).status).toBe(200);
    // Terminal listesi ve defteri maç satırlarını göstermez; cüzdan hiç oynamadı
    expect((await get('/sk/terminal/positions', A)).body.open).toEqual([]);
    expect(await prisma.economyMutation.count({ where: { kind: 'SK_POSITION_CLOSE', userId: { in: [A, B] } } })).toBe(0);

    const kopru = varsayilanKopru(sabitKaynak(102_000));
    // vade gelmeden worker dokunmaz
    expect((await tikle(kopru, new Date(t0 + 30_000))).odak).toBe(0);
    kareler.length = 0;
    const bit = await tikle(kopru, new Date(t0 + 61_000));
    expect(bit.odak).toBe(2);
    await yayinBekle();

    const dA = await odakDefteri(a.sessionId);
    const dB = await odakDefteri(b.sessionId);
    expect([dA.rows.map((r) => r.status), dB.rows.map((r) => r.status)]).toEqual([['CLOSED', 'CLOSED'], ['CLOSED']]); // A'nın ikincisini köprü kapattı
    expect(dA.rows[1]!.closedAt!.getTime()).toBe(t0 + 61_000);
    expect(Number(dA.rows[1]!.closePrice)).toBe(102_000);
    expect([dA.trades.every((t) => t.pnlNetUsd > 0), dB.trades[0]!.pnlNetUsd < 0]).toEqual([true, true]);
    const sA = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: a.sessionId } });
    const sB = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: b.sessionId } });
    const eA = focusResult({ seed: sA.id, sessionId: sA.id, equityEndUsd: dA.nakit / P1X_PER_DOLAR, trades: dA.trades, powers: [{ itemId: scope.id, at: lockAt }], loadout: sA.loadoutJson as never });
    const eB = focusResult({ seed: sB.id, sessionId: sB.id, equityEndUsd: dB.nakit / P1X_PER_DOLAR, trades: dB.trades, loadout: [] });
    expect([eA.steps[0]!.lockOn, eA.steps[1]!.lockOn, eA.wins]).toEqual([true, false, 2]); // lock-on penceresi gerçek kapanış saatlerinden
    expect([sA.status, sA.points, sA.grade, Number(sA.equityEndP1x)]).toEqual(['DONE', eA.points, eA.grade, dA.nakit]);
    expect([sB.status, sB.points, sB.grade, Number(sB.equityEndP1x)]).toEqual(['DONE', eB.points, eB.grade, dB.nakit]);
    expect(Number(sA.pnlPct)).toBeCloseTo(eA.pnlPct, 5);
    expect([dA.nakit > 100_000, dB.nakit < 100_000]).toEqual([true, true]);
    expect(sA.gold).toBe(Math.round(eA.gold));
    expect(sB.gold).toBe(Math.round(eB.gold));
    expect([await p1x(A), await gold(A)]).toEqual([pA0 - 100_000 + dA.nakit, gA0 - 1 + sA.gold!]);
    expect([await p1x(B), await gold(B)]).toEqual([pB0 - 100_000 + dB.nakit, gB0 - 1 + sB.gold!]);
    const odeme = await prisma.economyMutation.findMany({ where: { kind: 'SK_FOCUS_PAYOUT', userId: { in: [A, B] } }, orderBy: { userId: 'asc' } });
    expect(odeme.map((m) => [m.userId, Number(m.deltaP1x), m.deltaGold])).toEqual([[A, dA.nakit, sA.gold], [B, dB.nakit, sB.gold]]);
    // köprünün defteri = satırlar
    const kd = await kopru.kapanmislar(a.sessionId);
    expect(kd.map((t) => t.closedAt)).toEqual(dA.trades.map((t) => t.closedAt));
    kd.forEach((t, i) => expect(t.pnlNetUsd).toBeCloseTo(dA.trades[i]!.pnlNetUsd, 9));
    // WS: her kare yalnız sahibine + seans odasına
    const lfkKareleri = kareler.filter((k) => k.payload.tur === 'sk:lfk');
    expect(lfkKareleri.map((k) => [k.payload.matchId, k.payload.kind, k.yon?.to, k.yon?.room]).sort()).toEqual(
      [[a.sessionId, 'ended', [A], `sk:match:${a.sessionId}`], [b.sessionId, 'ended', [B], `sk:match:${b.sessionId}`]].sort(),
    );
    // ikinci tik ödemez; bitmiş seansa emir 409
    expect((await tikle(kopru, new Date(t0 + 62_000))).odak).toBe(0);
    expect(await prisma.economyMutation.count({ where: { kind: 'SK_FOCUS_PAYOUT', userId: { in: [A, B] } } })).toBe(2);
    expect((await odakEmri(A, a.sessionId, { marketId: 'BTC', side: 'long', margin: 10 })).body.code).toBe('MATCH_OVER');
    // GET sonucu taşır
    const g = await get(`/sk/lfk/focus/${a.sessionId}`, A);
    expect([g.body.data.status, g.body.data.result.points, g.body.data.result.trades, g.body.data.result.wins, g.body.data.remainingMs]).toEqual(['DONE', eA.points, 2, 2, 0]);
    expect((await get(`/sk/lfk/focus/${a.sessionId}`, B)).status).toBe(404);
    await bayrak(TERMINAL, false);
  });

  it('F3 · equity < 1 $ (gerçek pozisyon, tüm nakit teminatta, fiyat çöker; Fun 1×) → endsAt\'ten önce biter', async () => {
    await bayrak(TERMINAL, true);
    await tikYaz('BTC', 100_000);
    const s = (await post('/sk/lfk/focus/start', B, { durationS: 300, market: 'BTC' })).body.data;
    expect((await odakEmri(B, s.sessionId, { marketId: 'BTC', side: 'long', margin: 1_000 })).status).toBe(201);
    const kopru = varsayilanKopru(sabitKaynak(50));
    const sat = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    const eq = await kopru.equityP1x(sat, new Date());
    expect(eq).not.toBeNull();
    expect(eq!).toBeLessThan(100);
    expect(await varsayilanKopru(sabitKaynak(null)).equityP1x(sat, new Date())).toBeNull(); // açık var + fiyat yok → uydurulmaz
    expect((await tikle(kopru, new Date(Date.now() + 1_000))).odak).toBe(1);
    const satir = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    const d = await odakDefteri(s.sessionId);
    expect([satir.status, Number(satir.equityEndP1x), d.rows.map((r) => r.status)]).toEqual(['DONE', d.nakit, ['CLOSED']]);
    expect(d.nakit).toBeLessThan(100);
    expect(satir.endsAt.getTime()).toBeGreaterThan(Date.now());
    await bayrak(TERMINAL, false);
  });

  it('F4 · OFFLINE: kapanış fiyatı yoksa bekler; endsAt + 60 s\'de VOID + giriş bankrolü ve batarya iadesi; açık pozisyon arena süpürmesinde ödemesiz kapanır', async () => {
    await bayrak(TERMINAL, true);
    await tikYaz('ETH', 3_000);
    const [p0, g0] = [await p1x(A), await gold(A)];
    const s = (await post('/sk/lfk/focus/start', A, { durationS: 60, market: 'ETH' })).body.data;
    const e1 = await odakEmri(A, s.sessionId, { marketId: 'ETH', side: 'long', margin: 250 });
    expect(e1.status).toBe(201);
    const kopru = varsayilanKopru(sabitKaynak(null));
    const endsAt = new Date(s.endsAt).getTime();
    expect(await odakBitir(s.sessionId, kopru, new Date(endsAt + 30_000))).toBeNull();
    expect((await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } })).status).toBe('OPEN');
    expect(await odakBitir(s.sessionId, kopru, new Date(endsAt + 60_000))).toBe('VOID');
    const satir = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([satir.status, satir.voidReason, satir.points, satir.gold]).toEqual(['VOID', 'MARKET_OFFLINE', null, 0]);
    expect([await p1x(A), await gold(A)]).toEqual([p0, g0]); // giriş bankrolü (100.000) ve batarya geri; sonuç uydurulmadı
    expect(await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-focus-payout:${s.sessionId}` } })).toMatchObject({ deltaGold: 1 });
    // açık satır VOID'de kalır; ilk canlı tikte arena worker süpürür — ödeme yok
    const id = (await odakDefteri(s.sessionId)).rows[0]!.id;
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id } })).status).toBe('OPEN');
    const ozet = await arenaTikle(sabitKaynak(3_100), new Date(), arenaBellek(Date.now()));
    expect(ozet.supurulen).toBe(1);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id } })).status).toBe('CLOSED');
    expect([await p1x(A), await prisma.economyMutation.count({ where: { refId: id } })]).toEqual([p0, 0]);
    await bayrak(TERMINAL, false);
  });

  it('F5 · power uçları ve tembel bitiş', async () => {
    await tikYaz('BTC', 100_000);
    const lens = await esyaYarat(D, 'lens', { equipped: true });
    const sigil = await esyaYarat(D, 'sigil', { equipped: true });
    const s = (await post('/sk/lfk/focus/start', D, { durationS: 60, market: 'BTC' })).body.data;
    const disari = await esyaYarat(D, 'scope');
    expect((await post(`/sk/lfk/focus/${s.sessionId}/power`, D, { itemId: disari.id })).body.code).toBe('ITEM_NOT_IN_LOADOUT');
    expect((await post(`/sk/lfk/focus/${s.sessionId}/power`, D, { itemId: lens.id })).body.code).toBe('POWER_NOT_FOCUS');
    expect((await post(`/sk/lfk/focus/${s.sessionId}/power`, D, { itemId: sigil.id })).status).toBe(200);
    const iki = await post(`/sk/lfk/focus/${s.sessionId}/power`, D, { itemId: sigil.id });
    expect([iki.status, iki.body.code]).toEqual([409, 'POWER_USED']);
    expect((await post(`/sk/lfk/focus/${s.sessionId}/power`, A, { itemId: sigil.id })).status).toBe(404);
    // tembel bitiş: vadesi geçmiş seansı GET bitirir (işlemsiz: 0 puan, bankrol aynen döner)
    await prisma.skFocusSession.update({ where: { id: s.sessionId }, data: { endsAt: new Date(Date.now() - 1_000) } });
    expect((await post(`/sk/lfk/focus/${s.sessionId}/power`, D, { itemId: lens.id })).body.code).toBe('SESSION_ENDED');
    const d = await odakDurumu(D, s.sessionId, varsayilanKopru(sabitKaynak(100_000)));
    expect([d.status, d.result?.points, d.result?.trades, d.result?.gold, d.result?.equityEndP1x]).toEqual(['DONE', 0, 0, 0, 100_000]);
  });

  it('F6 · varsayılan köprü = S5-c maç yolu: kapanmış FOCUS satırı ActiveMission\'dan; açık satırı canlı tikten terminalin tek kapanış yoluyla kapatır; fiyat yoksa false', async () => {
    await bayrak(TERMINAL, true);
    const at = Date.now();
    await tikYaz('SOL', 150, at);
    const kaynak: TerminalFiyatKaynagi = { olc: async () => ({ price: 150, at }), son: async () => ({ price: 150, at }) };
    const kopru = varsayilanKopru(kaynak);
    const s = (await post('/sk/lfk/focus/start', D, { durationS: 60, market: 'SOL' })).body.data;
    const pD = await p1x(D);
    const ac = await pozisyonAc(D, { marketId: 'SOL', side: 'long', margin: 100, mode: 'fun', clientKey: 'sk-lfk-f6-0000001', matchId: s.sessionId } as never, kaynak, new Date(at));
    const satir0 = await prisma.activeMission.findUniqueOrThrow({ where: { id: ac.dto.id } });
    expect([satir0.matchContext, satir0.matchId, await p1x(D)]).toEqual(['FOCUS', s.sessionId, pD]); // teminat maç nakdinden
    const sat = (await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } })) as SkFocusSession;
    const eq = await kopru.equityP1x(sat, new Date(at));
    expect(eq!).toBeLessThan(100_000); // nakit 90.000 + işaret değeri (açılış maliyeti düşülü)
    expect(eq!).toBeGreaterThan(90_000);
    expect(await varsayilanKopru(sabitKaynak(null)).acikKapat(sat, new Date(at))).toBe(false); // fiyat yok → açık kalır
    const kapanan = await pozisyonuKapat(ac.dto.id, 160, new Date(at + 5_000), 'manual');
    expect(kapanan?.status).toBe('CLOSED');
    const defter = await kopru.kapanmislar(s.sessionId);
    expect(defter).toHaveLength(1);
    expect(defter[0]!.closedAt).toBe(at + 5_000);
    expect(defter[0]!.pnlNetUsd).toBeCloseTo(Number(kapanan!.payoutP1x) / 100 - 100, 6);
    expect(defter[0]!.pnlNetUsd).toBeGreaterThan(0); // 150 → 160 long
    expect(await kopru.equityP1x(sat, new Date(at))).toBe((await odakDefteri(s.sessionId)).nakit); // açık yok → equity = nakit
    // köprü kapatır: ikinci açık canlı tikten
    const ac2 = await pozisyonAc(D, { marketId: 'SOL', side: 'short', margin: 50, mode: 'fun', clientKey: 'sk-lfk-f6-0000002', matchId: s.sessionId } as never, kaynak, new Date(at + 6_000));
    expect(await kopru.acikKapat(sat, new Date(at + 7_000))).toBe(true);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: ac2.dto.id } })).status).toBe('CLOSED');
    expect(await prisma.economyMutation.count({ where: { refId: { in: [ac.dto.id, ac2.dto.id] } } })).toBe(0); // cüzdana ödeme yok
    await bayrak(TERMINAL, false);
  });
});

describe('F7 · LSA erken bitiş (POST /focus/:id/end)', () => {
  const E = 'sk_lfk_player_e_000000000001';
  const F = 'sk_lfk_player_f_000000000001';

  beforeAll(async () => {
    for (const id of [E, F]) {
      await hesapAc(id);
      await goldVer(id, 5);
      await dolarVer(id, 3_000, `f7-${id}`);
    }
    await bayrak(LFK, true); // tek başına koşabilsin (-t F7)
  });

  it('F7a · açık pozisyon ücretle kapanır; DONE; puan focusResult birebir; endsAt = bitiş anı; ödeme bir kez; tekrar aynı gövde; başkası 404; worker dokunmaz', async () => {
    await bayrak(TERMINAL, true);
    await tikYaz('BTC', 100_000);
    const [p0, g0] = [await p1x(E), await gold(E)];
    const s = (await post('/sk/lfk/focus/start', E, { durationS: 300, market: 'BTC' })).body.data;
    const endsAt0 = new Date(s.endsAt).getTime();
    // Kazanç: long 400 $ → 101.000'de kapat; ikinci long 300 $ açık kalır
    const e1 = await odakEmri(E, s.sessionId, { marketId: 'BTC', side: 'long', margin: 400 });
    expect(e1.status).toBe(201);
    await tikYaz('BTC', 101_000);
    expect((await odakKapat(E, e1.body.id)).status).toBe(200);
    const e2 = await odakEmri(E, s.sessionId, { marketId: 'BTC', side: 'long', margin: 300 });
    expect(e2.status).toBe(201);

    // Başkasının seansı: 404, hiçbir şey değişmez
    const yabanci = await post(`/sk/lfk/focus/${s.sessionId}/end`, F);
    expect([yabanci.status, yabanci.body.code]).toEqual([404, 'SESSION_NOT_FOUND']);
    expect((await post('/sk/lfk/focus/focus_yok_000000000000/end', E)).status).toBe(404);
    // Fiyat yok + açık pozisyon: 409 MARKET_OFFLINE, seans OPEN, pozisyon açık, ödeme yok
    await expect(odakErkenBitir(E, s.sessionId, varsayilanKopru(sabitKaynak(null)))).rejects.toMatchObject({ statusCode: 409, code: 'MARKET_OFFLINE' });
    const bekleyen = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([bekleyen.status, bekleyen.endsAt.getTime()]).toEqual(['OPEN', endsAt0]);
    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: e2.body.id } })).status).toBe('OPEN');
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-focus-payout:${s.sessionId}` } })).toBe(0);

    await tikYaz('BTC', 102_000);
    kareler.length = 0;
    const t1 = Date.now();
    const bit = await post(`/sk/lfk/focus/${s.sessionId}/end`, E);
    const t2 = Date.now();
    expect(bit.status).toBe(200);
    await yayinBekle();
    const d = bit.body.data;
    expect([d.status, d.remainingMs, d.result.voidReason, d.result.trades, d.result.wins]).toEqual(['DONE', 0, null, 2, 2]);

    // Açık pozisyon terminalin kapanış yolundan canlı tikle kapandı — ücret GERÇEK (KARAR 10)
    const r2 = await prisma.activeMission.findUniqueOrThrow({ where: { id: e2.body.id } });
    expect([r2.status, Number(r2.closePrice), r2.closeReason]).toEqual(['CLOSED', 102_000, 'MANUAL']);
    expect(Number(r2.costCloseP1x)).toBeGreaterThan(0);
    expect(r2.closedAt!.getTime()).toBeGreaterThanOrEqual(t1);

    // Vade bitişiyle AYNI hesap: satırlardan focusResult birebir
    const df = await odakDefteri(s.sessionId);
    const sat = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    const e = focusResult({ seed: sat.id, sessionId: sat.id, equityEndUsd: df.nakit / P1X_PER_DOLAR, trades: df.trades, powers: [], loadout: sat.loadoutJson as never });
    expect([sat.status, sat.points, sat.grade, sat.gold, Number(sat.equityEndP1x)]).toEqual(['DONE', e.points, e.grade, Math.round(e.gold), df.nakit]);
    expect(Number(sat.pnlPct)).toBeCloseTo(e.pnlPct, 5);
    expect([d.result.points, d.result.grade, d.result.gold, d.result.equityEndP1x]).toEqual([e.points, e.grade, Math.round(e.gold), df.nakit]);
    expect(e.trades).toBe(2);
    // endsAt = gerçek bitiş anı (vadeden önce)
    expect(sat.endsAt.getTime()).toBeGreaterThanOrEqual(t1);
    expect(sat.endsAt.getTime()).toBeLessThanOrEqual(t2);
    expect(sat.endsAt.getTime()).toBeLessThan(endsAt0);
    expect(sat.durationS).toBe(300);
    // Nakit MAIN'e, gold ödendi, batarya düştü — bir kez
    expect([await p1x(E), await gold(E)]).toEqual([p0 - 100_000 + df.nakit, g0 - 1 + sat.gold!]);
    const odeme = await prisma.economyMutation.findMany({ where: { idempotencyKey: `sk-focus-payout:${s.sessionId}` } });
    expect(odeme.map((m) => [Number(m.deltaP1x), m.deltaGold])).toEqual([[df.nakit, sat.gold]]);
    // WS: yalnız sahibine
    expect(kareler.filter((k) => k.payload.tur === 'sk:lfk').map((k) => [k.payload.matchId, k.payload.kind, k.yon?.to])).toEqual([[s.sessionId, 'ended', [E]]]);

    // İdempotent: tekrar çağrı aynı gövde, ikinci ödeme yok; worker dokunmaz
    const tekrar = await post(`/sk/lfk/focus/${s.sessionId}/end`, E);
    expect(tekrar.status).toBe(200);
    expect(tekrar.body.data).toEqual(d);
    expect(await odakBitir(s.sessionId, varsayilanKopru(sabitKaynak(90_000)), new Date(endsAt0 + 1_000))).toBeNull(); // worker yolu
    expect(await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } })).toEqual(sat);
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-focus-payout:${s.sessionId}` } })).toBe(1);
    expect([await p1x(E), await gold(E)]).toEqual([p0 - 100_000 + df.nakit, g0 - 1 + sat.gold!]);
    // Başkası bitmiş seansı da göremez; bitmiş seansa emir MATCH_OVER
    expect((await post(`/sk/lfk/focus/${s.sessionId}/end`, F)).status).toBe(404);
    expect((await odakEmri(E, s.sessionId, { marketId: 'BTC', side: 'long', margin: 10 })).body.code).toBe('MATCH_OVER');

    // Seans gerçekten kapandı: yeni seans açılır; işlemsiz erken bitiş = 0 puan, bankrol aynen döner
    const pOnce = await p1x(E);
    const s2 = (await post('/sk/lfk/focus/start', E, { durationS: 60, market: 'BTC' })).body.data;
    expect(s2.status).toBe('OPEN');
    const b2 = (await post(`/sk/lfk/focus/${s2.sessionId}/end`, E)).body.data;
    expect([b2.status, b2.result.points, b2.result.trades, b2.result.gold, b2.result.equityEndP1x]).toEqual(['DONE', 0, 0, 0, 100_000]);
    expect(await p1x(E)).toBe(pOnce);
    await bayrak(TERMINAL, false);
  });

  it('F7b · VOID ve vadesi geçmiş seans: VOID değişmez; vadesi geçmiş seans vade hesabıyla biter, endsAt değişmez', async () => {
    await tikYaz('BTC', 100_000);
    const v = (await post('/sk/lfk/focus/start', F, { durationS: 60, market: 'BTC' })).body.data;
    await odakBitir(v.sessionId, varsayilanKopru(sabitKaynak(null)), new Date(new Date(v.endsAt).getTime() + 60_000)); // işlemsiz: açık yok → DONE
    const done = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: v.sessionId } });
    expect(done.status).toBe('DONE');
    expect(done.endsAt.getTime()).toBe(new Date(v.endsAt).getTime()); // vade yolu endsAt'e dokunmaz
    // VOID seans (OFFLINE iadesi yazılmış hâl): uç ona dokunmaz
    await prisma.skFocusSession.update({ where: { id: v.sessionId }, data: { status: 'VOID', voidReason: 'MARKET_OFFLINE' } });
    const once = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: v.sessionId } });
    const nMut = await prisma.economyMutation.count({ where: { userId: F } });
    const r = await post(`/sk/lfk/focus/${v.sessionId}/end`, F);
    expect([r.status, r.body.data.status, r.body.data.result.voidReason]).toEqual([200, 'VOID', 'MARKET_OFFLINE']);
    expect(await prisma.skFocusSession.findUniqueOrThrow({ where: { id: v.sessionId } })).toEqual(once);
    expect(await prisma.economyMutation.count({ where: { userId: F } })).toBe(nMut);
  });
});

describe('L8 · /me ve kurul (gerçek satırlar)', () => {
  it('eşyalar, yuvalar, son koşular (LASER + odak), açık koşu, kurul iki gerçek hesap', async () => {
    const r = await get('/sk/lfk/me', A);
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(Object.keys(d).sort()).toEqual(['board', 'focusKeyboard', 'forge', 'items', 'loadout', 'openFocus', 'openRun', 'runs', 'slots']);
    expect([d.slots, d.forge.open, d.forge.code, d.openFocus, d.openRun]).toEqual([3, true, null, null, null]);
    expect(d.items.length).toBe(await prisma.skLfkItem.count({ where: { userId: A } }));
    expect(d.runs.map((x: { kind: string; status: string }) => `${x.kind}:${x.status}`).sort()).toEqual(['focus:DONE', 'focus:VOID', 'laser:DONE', 'laser:VOID'].sort());
    const kurul = d.board;
    // `board.reader` penceresi: LASER `finishedAt`, odak `endsAt` ∈ [gün başı, şimdi) — VOID sayılmaz
    const simdi = new Date();
    const laserDone = await prisma.skLfkRun.findMany({ where: { status: 'DONE', finishedAt: { lt: simdi } } });
    const odakDone = await prisma.skFocusSession.findMany({ where: { status: 'DONE', endsAt: { lt: simdi } } });
    const kullanicilar = new Set([...laserDone, ...odakDone].map((x) => x.userId));
    expect(kullanicilar.size).toBeGreaterThanOrEqual(3); // A, B (LASER) · D (odak, 0 puan)
    expect(kurul.total).toBe(kullanicilar.size);
    expect(kurul.rows.map((x: { userId: string }) => x.userId).sort()).toEqual([...kullanicilar].sort());
    expect(kurul.you.userId).toBe(A);
    const enIyiA = Math.max(...[...laserDone, ...odakDone].filter((x) => x.userId === A).map((x) => x.points ?? 0));
    expect(kurul.you.score).toBe(enIyiA);
    // açık koşu görünür
    const k = (await post('/sk/lfk/laser/start', A)).body.data;
    expect((await get('/sk/lfk/me', A)).body.data.openRun.runId).toBe(k.runId);
  });
});

describe('S · saf ve servis sınırları', () => {
  it('replay: skor defterden; istemci alanı yok sayılır; hitPoints birebir', () => {
    const { ledger, born, life } = laserCleanLedger(3, 150);
    const r = replayLaser({ seed: 's', runId: 'r', ledger });
    if (!r.ok) throw new Error('replay');
    expect(r.points).toBe(born.reduce((n, _b, k) => n + hitPoints(k + 1, 150, life[k]!), 0));
  });

  it('laserBitir servis yolu: başkasının koşusu 404', async () => {
    const k = await prisma.skLfkRun.findFirstOrThrow({ where: { userId: A, status: 'OPEN' } });
    await expect(laserBitir(B, { runId: k.id, hits: [], misses: [], endedMs: 0 })).rejects.toMatchObject({ code: 'RUN_NOT_FOUND' });
  });

  it('W1 · worker run-worker.ts\'e kurulu; rota tek satır kayıt', () => {
    const rw = readFileSync(join(process.cwd(), 'src/workers/run-worker.ts'), 'utf-8');
    expect(rw).toMatch(/startSkLfkWorker\(\)/);
    const kayit = readFileSync(join(process.cwd(), 'src/features/sk/sk.kimlikli.route.ts'), 'utf-8');
    expect(kayit.match(/lfkRouter/g)?.length).toBe(2); // import + tek router.use
    expect(kayit).toMatch(/router\.use\('\/lfk', lfkRouter\)/);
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

describe('PJ · kesin Json (sk-prisma-kesin): LASER ve odak özetleri', () => {
  // DENETIM-PRISMA-JSON-2026-10-02 › B: `avgReactionRatio`, drop `chance/roll`, `pnlUsd`,
  // `steps[].pnlNetUsd` Prisma Json yazımında 16 haneye kırpılıyordu. Bu süitin GERÇEK
  // turlarının yazdığı satırlarda 17 haneli sayı bulunması = yazım Prisma'dan geçmedi.
  it('SkLfkRun.resultJson ve SkFocusSession.resultJson: metin = Prisma okuması; 17 haneli değer var', async () => {
    const kosu = await kesinDenetle('SkLfkRun', 'resultJson');
    const odak = await kesinDenetle('SkFocusSession', 'resultJson');
    expect(kosu.satir).toBeGreaterThan(0);
    expect(odak.satir).toBeGreaterThan(0);
    expect(kosu.hane17).toBeGreaterThan(0);
    expect(odak.hane17).toBeGreaterThan(0);
  });
});
