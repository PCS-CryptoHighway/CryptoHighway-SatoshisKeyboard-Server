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
 *       404; `plus`/`reforge` 409 FORGE_NOT_OPEN (koşul + fiyat gövdede).
 *  L8 — /me: eşyalar, yuvalar, son koşular (LASER + odak), açık koşu/seans,
 *       kurul YALNIZ gerçek DONE satırlardan (iki hesap, `you`), forge kapalı.
 *  F1 — focus/start: 1.000 $ = 100.000 P1X MAIN'den + batarya 1 gold TEK
 *       transaction (`SK_FOCUS_STAKE`); FOCUS_OPEN · clientKey tekrarı ·
 *       MARKET_OFFLINE · NO_BATTERY · NO_FUNDS (gold düşmez) · 400'ler.
 *  F2 — İKİ HESAP odak seansı: A (Lock-on + iki kazanç) ve B (bir kayıp)
 *       worker'la `endsAt`te biter; puan/not/gold `focusResult` birebir;
 *       bankrol MAIN'e döner (`SK_FOCUS_PAYOUT`); `sk:lfk ended` kareleri
 *       yalnız kendi sahibine; kurulda iki gerçek satır.
 *  F3 — equity < 1 $ → `endsAt`ten önce biter.
 *  F4 — OFFLINE: kapanış fiyatı yoksa bitiş bekler; `endsAt + 60 s`te VOID
 *       + bankrol ve batarya iadesi, puan yok, kurulda yok.
 *  F5 — focus/:id/power: ITEM_NOT_IN_LOADOUT · POWER_NOT_FOCUS ·
 *       POWER_USED · SESSION_ENDED; GET vadesi geçmiş seansı tembel bitirir.
 *  F6 — VARSAYILAN KÖPRÜ (bugünün gerçeği): kapanmış FOCUS satırı
 *       `ActiveMission`dan okunur (gerçek terminal aç/kapat + etiket);
 *       açık FOCUS satırı varken kapatma 409 FOCUS_BRIDGE_MISSING (uydurma
 *       kapanış yok) — S5-c `matchId` köprüsü gelene dek.
 *  W1 — worker `run-worker.ts`e kurulu; rota kaydı tek satır.
 *
 * ⚠ STUB: odak pozisyonlarının açılışı/kapanışı S5-c'nin `sk-terminal`
 *   `matchId` köprüsüdür (bu tabanda yok). F2–F5 köprüyü enjekte eder:
 *   bir işlem = bankrolün S5-c'nin yazacağı gibi güncellenmesi + kapanış
 *   defterine bir satır (DURUM › "stub"). F6 bugünkü gerçek köprüyü ölçer.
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
import { varsayilanKopru, type OdakTerminalKoprusu } from '../../src/features/sk-lfk/lfk.odak-koprusu';
import { laserBitir, odakBitir, odakDurumu } from '../../src/features/sk-lfk/lfk.service';
import { pozisyonAc, pozisyonuKapat } from '../../src/features/sk-terminal/terminal.service';
import type { TerminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { tikle } from '../../src/workers/sk-lfk.worker';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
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

/** Odak köprüsü STUB'ı — S5-c'nin `matchId` köprüsünün yazacağını taklit eder. */
function stubKopru() {
  const defter = new Map<string, FocusTrade[]>();
  const equity = new Map<string, number>();
  let fiyatVar = true;
  const kopru: OdakTerminalKoprusu = {
    kapanmislar: async (id) => [...(defter.get(id) ?? [])],
    equityP1x: async (s) => (fiyatVar ? equity.get(s.id) ?? Number(s.bankrollP1x) : null),
    acikKapat: async () => fiyatVar,
    acikIptal: async () => undefined,
  };
  return {
    kopru,
    /** Bir kapanmış işlem: bankrol (S5-c'nin yazacağı) + defter satırı. */
    async islem(s: { sessionId: string }, pnlUsd: number, closedAt: number) {
      const l = defter.get(s.sessionId) ?? [];
      l.push({ closedAt, pnlNetUsd: pnlUsd });
      defter.set(s.sessionId, l);
      await prisma.skFocusSession.update({ where: { id: s.sessionId }, data: { bankrollP1x: { increment: Math.round(pnlUsd * P1X_PER_DOLAR) } } });
    },
    equityYaz: (id: string, v: number) => equity.set(id, v),
    fiyat: (v: boolean) => { fiyatVar = v; },
  };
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
    expect((await post('/sk/lfk/laser/finish', A, { runId: s.runId.replace(/.$/, 'z'), hits: [], misses: [], endedMs: 1 })).status).toBe(404);
  });

  it('L5 · 10 dk: bitmeyen koşu 409 RUN_EXPIRED; worker süpürür; start yeni koşu açar', async () => {
    const k = (await post('/sk/lfk/laser/start', B)).body.data;
    await kosuyuGeriAl(k.runId, 10 * 60_000 + 1);
    const r = await post('/sk/lfk/laser/finish', B, { runId: k.runId, hits: [], misses: [], endedMs: REFLEX.runMs });
    expect([r.status, r.body.code]).toEqual([409, 'RUN_EXPIRED']);
    expect((await prisma.skLfkRun.findUniqueOrThrow({ where: { id: k.runId } })).voidReason).toBe('RUN_EXPIRED');

    const k2 = (await post('/sk/lfk/laser/start', B)).body.data;
    await kosuyuGeriAl(k2.runId, 11 * 60_000);
    const t = await tikle(stubKopru().kopru, new Date());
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

  it('L7 · eşya uçları: 3 yuva, LOADOUT_FULL, başkasının eşyası 404, plus/reforge FORGE_NOT_OPEN', async () => {
    const e = await Promise.all(['lens', 'sigil', 'heatsink', 'scope'].map((b) => esyaYarat(C, b)));
    for (const x of e.slice(0, 3)) expect((await post(`/sk/lfk/items/${x.id}/equip`, C)).status).toBe(200);
    const dolu = await post(`/sk/lfk/items/${e[3]!.id}/equip`, C, { equipped: true });
    expect([dolu.status, dolu.body.code]).toEqual([409, 'LOADOUT_FULL']);
    const cik = await post(`/sk/lfk/items/${e[0]!.id}/equip`, C, { equipped: false });
    expect(cik.body.data.loadout.map((x: { id: string }) => x.id)).toEqual([e[1]!.id, e[2]!.id]);
    const tak = await post(`/sk/lfk/items/${e[3]!.id}/equip`, C);
    expect([tak.status, tak.body.data.item.equipped, tak.body.data.loadout.length]).toEqual([200, true, 3]);
    expect(Object.keys(tak.body.data.item).sort()).toEqual(['acquiredAt', 'active', 'affix', 'affixRoll', 'baseId', 'equipped', 'id', 'mode', 'name', 'nftItemId', 'passive', 'plus', 'rarity', 'roll', 'secondary']);
    expect((await post(`/sk/lfk/items/${e[0]!.id}/equip`, A)).status).toBe(404);
    const plus = await post(`/sk/lfk/items/${e[0]!.id}/plus`, C);
    expect([plus.status, plus.body.code, plus.body.details]).toEqual([409, 'FORGE_NOT_OPEN', { action: 'plus', plus: 0, maxPlus: 10, costGold: 15, chanceBps: 9_000, requires: 'sk-forge verifiable dice (M2)' }]);
    const ref = await post(`/sk/lfk/items/${e[0]!.id}/reforge`, C);
    expect([ref.status, ref.body.code, ref.body.details.costGold]).toEqual([409, 'FORGE_NOT_OPEN', 31]);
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

  it('F2 · iki hesap: A (Lock-on + iki kazanç) ve B (kayıp) worker ile biter; puan focusResult birebir; bankrol MAIN\'e', async () => {
    const st = stubKopru();
    await tikYaz('BTC', 100_000);
    const scope = await esyaYarat(A, 'scope', { rarity: 'epic', affixId: 'gold', affixRoll: 1 });
    await post(`/sk/lfk/items/${scope.id}/equip`, A);
    const [pA0, gA0, pB0, gB0] = [await p1x(A), await gold(A), await p1x(B), await gold(B)];
    const t0 = Date.now();
    const sa = await post('/sk/lfk/focus/start', A, { durationS: 60, market: 'BTC', clientKey: 'focus-key-A-0001' });
    expect(sa.status).toBe(201);
    const a = sa.body.data;
    expect(Object.keys(a).sort()).toEqual(['bankrollP1x', 'battery', 'durationS', 'endsAt', 'loadout', 'market', 'powers', 'remainingMs', 'result', 'sessionId', 'stakeP1x', 'startedAt', 'status']);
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
    // A: Lock-on, sonra iki kazanç; B: bir kayıp
    const guc = await post(`/sk/lfk/focus/${a.sessionId}/power`, A, { itemId: scope.id });
    expect([guc.status, guc.body.data.powers.length]).toEqual([200, 1]);
    const lockAt = guc.body.data.powers[0].at;
    await st.islem(a, 50, lockAt + 5_000);
    await st.islem(a, 30, lockAt + 40_000); // lock-on (30 s) bitmiş
    await st.islem(b, -100, t0 + 10_000);

    // vade gelmeden worker dokunmaz
    expect((await tikle(st.kopru, new Date(t0 + 30_000))).odak).toBe(0);
    kareler.length = 0;
    const bit = await tikle(st.kopru, new Date(t0 + 61_000));
    expect(bit.odak).toBe(2);
    await yayinBekle();

    const sA = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: a.sessionId } });
    const sB = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: b.sessionId } });
    const eA = focusResult({
      seed: sA.id,
      sessionId: sA.id,
      equityEndUsd: 1_080,
      trades: [{ closedAt: lockAt + 5_000, pnlNetUsd: 50 }, { closedAt: lockAt + 40_000, pnlNetUsd: 30 }],
      powers: [{ itemId: scope.id, at: lockAt }],
      loadout: sA.loadoutJson as never,
    });
    const eB = focusResult({ seed: sB.id, sessionId: sB.id, equityEndUsd: 900, trades: [{ closedAt: t0 + 10_000, pnlNetUsd: -100 }], loadout: [] });
    expect([eA.steps[0]!.lockOn, eA.steps[1]!.lockOn, eA.maxCombo, eA.wins]).toEqual([true, false, 3, 2]); // lock-on +2, sonra +1
    expect([sA.status, sA.points, sA.grade, Number(sA.equityEndP1x), Number(sA.pnlPct)]).toEqual(['DONE', eA.points, eA.grade, 108_000, 8]);
    expect([sB.status, sB.points, sB.grade, Number(sB.equityEndP1x), Number(sB.pnlPct)]).toEqual(['DONE', eB.points, eB.grade, 90_000, -10]);
    expect(sA.gold).toBe(Math.round(eA.gold));
    expect(sB.gold).toBe(Math.round(eB.gold));
    expect([await p1x(A), await gold(A)]).toEqual([pA0 - 100_000 + 108_000, gA0 - 1 + sA.gold! + 0]);
    expect([await p1x(B), await gold(B)]).toEqual([pB0 - 100_000 + 90_000, gB0 - 1 + sB.gold!]);
    const odeme = await prisma.economyMutation.findMany({ where: { kind: 'SK_FOCUS_PAYOUT', userId: { in: [A, B] } }, orderBy: { userId: 'asc' } });
    expect(odeme.map((m) => [m.userId, Number(m.deltaP1x), m.deltaGold])).toEqual([[A, 108_000, sA.gold], [B, 90_000, sB.gold]]);
    // WS: her kare yalnız sahibine + seans odasına
    const lfkKareleri = kareler.filter((k) => k.payload.tur === 'sk:lfk');
    expect(lfkKareleri.map((k) => [k.payload.matchId, k.payload.kind, k.yon?.to, k.yon?.room]).sort()).toEqual(
      [[a.sessionId, 'ended', [A], `sk:match:${a.sessionId}`], [b.sessionId, 'ended', [B], `sk:match:${b.sessionId}`]].sort(),
    );
    // ikinci tik ödemez
    expect((await tikle(st.kopru, new Date(t0 + 62_000))).odak).toBe(0);
    expect(await prisma.economyMutation.count({ where: { kind: 'SK_FOCUS_PAYOUT', userId: { in: [A, B] } } })).toBe(2);
    // GET sonucu taşır
    const g = await get(`/sk/lfk/focus/${a.sessionId}`, A);
    expect([g.body.data.status, g.body.data.result.points, g.body.data.result.trades, g.body.data.result.wins, g.body.data.remainingMs]).toEqual(['DONE', eA.points, 2, 2, 0]);
    expect((await get(`/sk/lfk/focus/${a.sessionId}`, B)).status).toBe(404);
  });

  it('F3 · equity < 1 $ → endsAt\'ten önce biter', async () => {
    const st = stubKopru();
    await tikYaz('BTC', 100_000);
    const s = (await post('/sk/lfk/focus/start', B, { durationS: 300, market: 'BTC' })).body.data;
    await st.islem(s, -999.5, Date.now());
    st.equityYaz(s.sessionId, 50);
    expect((await tikle(st.kopru, new Date(Date.now() + 1_000))).odak).toBe(1);
    const satir = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([satir.status, Number(satir.equityEndP1x)]).toEqual(['DONE', 50]);
    expect(satir.endsAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('F4 · OFFLINE: kapanış fiyatı yoksa bekler; endsAt + 60 s\'de VOID + bankrol ve batarya iadesi', async () => {
    const st = stubKopru();
    await tikYaz('ETH', 3_000);
    const [p0, g0] = [await p1x(A), await gold(A)];
    const s = (await post('/sk/lfk/focus/start', A, { durationS: 60, market: 'ETH' })).body.data;
    await st.islem(s, 20, Date.now());
    st.fiyat(false);
    const endsAt = new Date(s.endsAt).getTime();
    expect(await odakBitir(s.sessionId, st.kopru, new Date(endsAt + 30_000))).toBeNull();
    expect((await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } })).status).toBe('OPEN');
    expect(await odakBitir(s.sessionId, st.kopru, new Date(endsAt + 60_000))).toBe('VOID');
    const satir = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } });
    expect([satir.status, satir.voidReason, satir.points, satir.gold]).toEqual(['VOID', 'MARKET_OFFLINE', null, 0]);
    expect([await p1x(A), await gold(A)]).toEqual([p0 + 2_000, g0]); // bankrol (100.000 + 2.000) ve batarya geri
    expect(await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-focus-payout:${s.sessionId}` } })).toMatchObject({ deltaGold: 1 });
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
    const d = await odakDurumu(D, s.sessionId, stubKopru().kopru);
    expect([d.status, d.result?.points, d.result?.trades, d.result?.gold, d.result?.equityEndP1x]).toEqual(['DONE', 0, 0, 0, 100_000]);
  });

  it('F6 · varsayılan köprü: kapanmış FOCUS satırı ActiveMission\'dan; açık FOCUS satırı varken 409 FOCUS_BRIDGE_MISSING', async () => {
    await bayrak(TERMINAL, true);
    const at = Date.now();
    await tikYaz('SOL', 150, at);
    const kaynak: TerminalFiyatKaynagi = { olc: async () => ({ price: 150, at }), son: async () => ({ price: 150, at }) };
    const kopru = varsayilanKopru(kaynak);
    const s = (await post('/sk/lfk/focus/start', D, { durationS: 60, market: 'SOL' })).body.data;
    // gerçek terminal pozisyonu (MAIN'den; S5-c'de bankrolden) → FOCUS etiketi
    const ac = await pozisyonAc(D, { marketId: 'SOL', side: 'long', margin: 100, mode: 'fun', clientKey: 'sk-lfk-f6-0000001' } as never, kaynak, new Date(at));
    await prisma.activeMission.update({ where: { id: ac.dto.id }, data: { matchContext: 'FOCUS', matchId: s.sessionId } });
    const sat = (await prisma.skFocusSession.findUniqueOrThrow({ where: { id: s.sessionId } })) as SkFocusSession;
    expect(await kopru.equityP1x(sat, new Date(at))).toBeLessThan(100_000 + 100 * P1X_PER_DOLAR); // bankrol + işaret değeri (açılış maliyeti düşülü)
    await expect(kopru.acikKapat(sat, new Date(at))).rejects.toMatchObject({ code: 'FOCUS_BRIDGE_MISSING' });
    const kapanan = await pozisyonuKapat(ac.dto.id, 160, new Date(at + 5_000), 'manual');
    expect(kapanan?.status).toBe('CLOSED');
    const defter = await kopru.kapanmislar(s.sessionId);
    expect(defter).toHaveLength(1);
    expect(defter[0]!.closedAt).toBe(at + 5_000);
    expect(defter[0]!.pnlNetUsd).toBeCloseTo(Number(kapanan!.payoutP1x) / 100 - 100, 6);
    expect(defter[0]!.pnlNetUsd).toBeGreaterThan(0); // 150 → 160 long
    expect(await kopru.acikKapat(sat, new Date(at))).toBe(true);
    await bayrak(TERMINAL, false);
  });
});

describe('L8 · /me ve kurul (gerçek satırlar)', () => {
  it('eşyalar, yuvalar, son koşular (LASER + odak), açık koşu, kurul iki gerçek hesap', async () => {
    const r = await get('/sk/lfk/me', A);
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(Object.keys(d).sort()).toEqual(['board', 'forge', 'items', 'loadout', 'openFocus', 'openRun', 'runs', 'slots']);
    expect([d.slots, d.forge.open, d.forge.code, d.openFocus, d.openRun]).toEqual([3, false, 'FORGE_NOT_OPEN', null, null]);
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
