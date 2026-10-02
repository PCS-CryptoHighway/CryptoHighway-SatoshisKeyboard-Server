/**
 * S2-b' · klavye kuşanma — `/sk/keyboard/equipped` · `/sk/keyboard/equip` (2026-10-01)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  E1 — bayrak kapalı doğar: iki uç 404.
 *  E2 — GET: kuşanılı klavye (leverage = leverageOf) + kuşanılabilirler
 *       (kalıcı + süren deneme + bekçideki efsane; biten deneme ve kaybedilmiş
 *       efsane YOK), her birinde openPositionId.
 *  E3 — equip: tek kuşanılı (DB'de 1) · aynı klavye tekrar 200 · sonraki
 *       pozisyon yeni klavyenin kaldıracıyla.
 *  E4 — açık pozisyon açıldığı klavyede kalır (ⓘ terminal.equip): kuşanma
 *       değişir, satırın keyboardRef'i ve kaldıracı değişmez.
 *  E5 — engeller: Master 400 · başkasının/olmayan 404 · biçim 400 · biten
 *       deneme 409 TRIAL_ENDED (trialIsle EMBER'ler) · kaybedilmiş efsane 409
 *       LEGEND_LOST · bekçideki efsane kuşanılır.
 *  E6 — eşzamanlı iki kuşanma: DB'de tek kuşanılı, kaybeden 409 EQUIP_BUSY.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { pozisyonuKapat } from '../../src/features/sk-terminal/terminal.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-kusanma:${process.pid}`),
  };
});
const ONEK = `test:sk-kusanma:${process.pid}`;
const DK = 60_000;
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
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 100, 0, 'EARNED', 'UNKNOWN'));
  await applyMutation({
    userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 100_000,
    idempotencyKey: `test:sk-kusanma:${process.pid}:${id}:${++anahtarNo}`, pool: 'MAIN',
  });
}

async function klavye(
  uid: string,
  tier: Parameters<typeof klavyeYarat>[2]['tier'],
  plus: number,
  o: { equipped?: boolean; trialEndsAt?: Date | null; legend?: boolean; status?: 'ACTIVE' | 'EMBER'; kind?: 'KEYBOARD' | 'MASTER' } = {},
): Promise<string> {
  const k = await prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, { kind: o.kind ?? 'KEYBOARD', tier, plus, equipped: o.equipped ?? false, trialEndsAt: o.trialEndsAt ?? null, origin: 'EARNED', acquisition: 'UNKNOWN' }),
  );
  if (o.legend || o.status) await prisma.skKeyboard.update({ where: { id: k.id }, data: { legend: o.legend ?? false, status: o.status ?? 'ACTIVE' } });
  return k.id;
}

const kusan = (uid: string, keyboardId: unknown) =>
  request(app).post('/sk/keyboard/equip').set('Authorization', tok(uid)).send({ keyboardId });
const durum = (uid: string) => request(app).get('/sk/keyboard/equipped').set('Authorization', tok(uid));
const kusaniliSayisi = (uid: string) => prisma.skKeyboard.count({ where: { userId: uid, equipped: true } });

async function tikYaz(sym: string, price: number, at = Date.now()) {
  const k = `${ONEK}:${sym}:1s`;
  await redisClient.zAdd(k, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(k, 120_000);
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gkus', slug: 'gkus', description: 'kusanma test', status: 'ACTIVE', icon: '', gameCode: 'GKUS' },
  });
  for (const [name, itemCode] of [['Gold', 'GOLD'], ['SK Keyboard', 'SK_KEYBOARD'], ['SK Master', 'SK_MASTER']]) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'kusanma test', imageUrl: '', status: 'ACTIVE' } });
  }
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_TERMINAL_BAYRAGI, true);
}, 60_000);

beforeEach(async () => {
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
});

afterAll(async () => {
  if (redisClient.isOpen) {
    await redisClient.del(`${ONEK}:BTC:1s`);
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('E1 · kapalı doğar', () => {
  it('SK_TERMINAL_KLAVYE_ENABLED kapalı → iki uç 404, kuşanma değişmez', async () => {
    const U = 'sk_kusanma_e1_00000000001';
    await hesapAc(U);
    const a = await klavye(U, 'standard', 0, { equipped: true });
    const b = await klavye(U, 'paragon', 0);
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    expect((await durum(U)).status).toBe(404);
    expect((await kusan(U, b)).status).toBe(404);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: a } })).equipped).toBe(true);
  });
});

describe('E2 · GET kuşanılmış', () => {
  it('kuşanılı + kuşanılabilirler; biten deneme ve kaybedilmiş efsane listede yok', async () => {
    const U = 'sk_kusanma_e2_00000000001';
    await hesapAc(U);
    const kendi = await klavye(U, 'paragon', 30, { equipped: true });
    const deneme = await klavye(U, 'ancient', 150, { trialEndsAt: new Date(Date.now() + 10 * DK) });
    const bitmis = await klavye(U, 'legendary', 250, { trialEndsAt: new Date(Date.now() - DK), status: 'EMBER' });
    const efsane = await klavye(U, 'pal', 0, { legend: true });
    const kayip = await klavye(U, 'pal', 0, { legend: true, status: 'EMBER' });
    await klavye(U, 'standard', 0, { kind: 'MASTER' });
    const r = await durum(U);
    expect(r.status).toBe(200);
    expect(r.body.equipped).toMatchObject({ id: kendi, tier: 'paragon', plus: 30, leverage: 5, equipped: true });
    const ids = r.body.keyboards.map((k: any) => k.id);
    expect(ids).toEqual([kendi, deneme, efsane]);
    expect(ids).not.toContain(bitmis);
    expect(ids).not.toContain(kayip);
    expect(r.body.keyboards.find((k: any) => k.id === efsane)).toMatchObject({ legend: true, name: "Satoshi's Keyboard", leverage: 250 });
    expect(r.body.keyboards.every((k: any) => k.openPositionId === null)).toBe(true);
    expect(r.body.openPositionId).toBeNull();
  });
});

describe('E3 + E4 · kuşan; açık pozisyon klavyesinde kalır', () => {
  it('tek kuşanılı · tekrar 200 · sonraki açılış yeni kaldıraçla · açık satır yerinde', async () => {
    const U = 'sk_kusanma_e3_00000000001';
    await hesapAc(U);
    const a = await klavye(U, 'standard', 0, { equipped: true });
    const b = await klavye(U, 'paragon', 20);
    await tikYaz('BTC', 100_000);
    const acilis = await request(app).post('/sk/terminal/positions').set('Authorization', tok(U)).send({ marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: 'e3-acilis-00001' });
    expect(acilis.status).toBe(201);
    expect(acilis.body.leverage).toBe(1);

    const r = await kusan(U, b);
    expect(r.status).toBe(200);
    expect(r.body.equipped).toMatchObject({ id: b, leverage: 4 });
    expect(r.body.openPositionId).toBeNull(); // yeni klavyede açık yok
    expect(r.body.keyboards.find((k: any) => k.id === a).openPositionId).toBe(acilis.body.id);
    expect(await kusaniliSayisi(U)).toBe(1);
    const tekrar = await kusan(U, b);
    expect(tekrar.status).toBe(200);
    expect(await kusaniliSayisi(U)).toBe(1);

    // Açık pozisyon açıldığı klavyede: keyboardRef ve kaldıraç değişmez.
    const satir = await prisma.activeMission.findUniqueOrThrow({ where: { id: acilis.body.id } });
    expect([satir.keyboardRef, satir.powerMultiplier, satir.status]).toEqual([a, 1, 'OPEN']);
    const liste = await request(app).get('/sk/terminal/positions').set('Authorization', tok(U));
    expect(liste.body.open.find((p: any) => p.id === acilis.body.id)).toMatchObject({ leverage: 1, keyboard: { id: a, tier: 'standard', plus: 0 } });

    const q = await request(app).post('/sk/terminal/quote').set('Authorization', tok(U)).send({ marketId: 'BTC', side: 'long', margin: 10, mode: 'fun' });
    expect(q.body).toMatchObject({ leverage: 4, battery: { gold: 4 }, keyboard: { id: b } });
    await pozisyonuKapat(acilis.body.id, 100_000, new Date(), 'manual');
  });
});

describe('E5 · engeller (deneme / efsane / Master / sahiplik)', () => {
  const U = 'sk_kusanma_e5_00000000001';
  const O = 'sk_kusanma_e5o_0000000001';
  beforeAll(async () => {
    await hesapAc(U);
    await hesapAc(O);
  });

  it('Master 400 · başkasının ve olmayan 404 · biçim 400', async () => {
    await klavye(U, 'standard', 0, { equipped: true });
    const master = await klavye(U, 'standard', 0, { kind: 'MASTER' });
    const m = await kusan(U, master);
    expect([m.status, m.body.code]).toEqual([400, 'MASTER_NOT_EQUIPPABLE']);
    const baskasi = await klavye(O, 'paragon', 0);
    const b = await kusan(U, baskasi);
    expect([b.status, b.body.code]).toEqual([404, 'KEYBOARD_NOT_FOUND']);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: baskasi } })).equipped).toBe(false);
    const yok = await kusan(U, '00000000-0000-4000-8000-000000000000');
    expect([yok.status, yok.body.code]).toEqual([404, 'KEYBOARD_NOT_FOUND']);
    expect((await kusan(U, 'kb-1')).status).toBe(400);
  });

  it('süren deneme kuşanılır; biten deneme 409 TRIAL_ENDED ve EMBER olur', async () => {
    const T0 = Date.now() - 40 * DK;
    await prisma.skWallet.update({ where: { userId: U }, data: { connectedAt: new Date(T0), trialStartedAt: new Date(T0) } });
    const biten = await klavye(U, 'paragon', 30, { trialEndsAt: new Date(T0 + DEMO.trial.durationMs) });
    const r = await kusan(U, biten);
    expect([r.status, r.body.code]).toEqual([409, 'TRIAL_ENDED']);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: biten } })).status).toBe('EMBER');
    const suren = await klavye(U, 'ancient', 150, { trialEndsAt: new Date(Date.now() + 5 * DK) });
    expect((await kusan(U, suren)).status).toBe(200);
    expect(await kusaniliSayisi(U)).toBe(1);
  });

  it('bitişi geçmiş ama henüz EMBER yazılmamış deneme de kuşanılmaz (trialIsle koşmasa da)', async () => {
    const W = 'sk_kusanma_e5w_0000000001';
    await hesapAc(W);
    await klavye(W, 'standard', 0, { equipped: true });
    const bayat = await klavye(W, 'paragon', 30, { trialEndsAt: new Date(Date.now() - DK) }); // trialStartedAt yok → trialIsle no-op
    const r = await kusan(W, bayat);
    expect([r.status, r.body.code]).toEqual([409, 'TRIAL_ENDED']);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: bayat } })).status).toBe('ACTIVE');
  });

  it('bekçideki efsane kuşanılır; kaybedilmiş efsane 409 LEGEND_LOST', async () => {
    const efsane = await klavye(U, 'pal', 0, { legend: true });
    const r = await kusan(U, efsane);
    expect(r.status).toBe(200);
    expect(r.body.equipped).toMatchObject({ id: efsane, legend: true, name: "Satoshi's Keyboard" });
    const kayip = await klavye(U, 'pal', 0, { legend: true, status: 'EMBER' });
    const k = await kusan(U, kayip);
    expect([k.status, k.body.code]).toEqual([409, 'LEGEND_LOST']);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: efsane } })).equipped).toBe(true);
  });
});

describe('E6 · eşzamanlı kuşanma', () => {
  it('iki farklı klavye aynı anda → DB\'de tek kuşanılı; kaybeden 409 EQUIP_BUSY', async () => {
    const U = 'sk_kusanma_e6_00000000001';
    await hesapAc(U);
    await klavye(U, 'standard', 0, { equipped: true });
    for (let tur = 0; tur < 5; tur++) {
      const b = await klavye(U, 'paragon', tur);
      const c = await klavye(U, 'ancient', tur);
      const [x, y] = await Promise.all([kusan(U, b), kusan(U, c)]);
      for (const r of [x, y]) {
        expect([200, 409]).toContain(r.status);
        if (r.status === 409) expect(r.body.code).toBe('EQUIP_BUSY');
      }
      expect(await kusaniliSayisi(U)).toBe(1);
    }
  });
});
