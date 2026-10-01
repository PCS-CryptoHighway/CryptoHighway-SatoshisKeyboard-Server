/**
 * Cüzdanda KEYS + her bağlanana başlangıç paketi (S2-e', 2026-10-01)
 *
 * Kaynak: plan §0.4 h.34 ("hesap bağlanınca 10.000 $") · §0.3 Hesap ("trial
 * biterken bir kez daha sorulur, sunucu erteleme sayısını tutar, kararı
 * istemci verir") · prototip `ConnectStage.tsx:89-92` (paket her bağlanana) ·
 * `Wallet.tsx:136-146` (KEYS satırı) · DENETIM-EKSILTME-2026-10-01 gap
 * 111 · 112 · 158.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  P0 — CH yollarının kapısı `/sk/wallet` ile aynı bayrak dizesi.
 *  P1 — KAPALI DOĞAR: SK kapalıyken CH `/users/me/link` ve Apple'lı
 *       `POST /users` 1.3'teki gibi çalışır, paket/kit YAZILMAZ.
 *  P2 — Yol 1 (uyanış `/sk/wallet/link`): paket+kit bir kez; ardından CH
 *       bağlama ve okuma ikincisini vermez.
 *  P3 — Yol 2 (CH `/users/me/link`): misafirden bağlanan paket+kit alır;
 *       sonra sheet'ten Apple bağlayınca 201 ama İKİNCİ paket/kit yok;
 *       `/users/me/link` tekrarı da vermez.
 *  P4 — Yol 3 (Apple ile `POST /users`): yeni kalıcı hesap alır; idempotent
 *       tekrar ve sheet'ten Google ikincisini vermez.
 *  P5 — E-posta/şifre kaydı `POST /users`ta ALMAZ; Apple'ı sheet'ten
 *       bağlayınca bir kez alır. Kalıcı hesap `/users/me/link`ten alamaz.
 *  P6 — YARIŞ: aynı misafir aynı anda iki yoldan → tek paket, tek kit.
 *  P7 — KEYS: `balances.keyUnits` geçidin yazdığı KEYS defterini okur
 *       (`SK_CUTOFF_REWARD`, 1 KEYS = 1e8); paket cevabı da aynı kaynaktan.
 *  P8 — `birthDate`: doğum tarihsiz WEB misafiri sheet'ten bağlanırken yaş
 *       kapısından geçer (yok → 400, 17 altı → 403, yetişkin → 201 + yazılır).
 *  P9 — Soru hakkı: iki soru (strike sonu + trial bitişi); her "Not now"
 *       bir hak düşer; bağlıyken 0.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { BAGLAMA_SORU_HAKKI, CUZDAN_MODUL_BAYRAGI } from '../../src/features/sk-cuzdan/cuzdan.service';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const anon = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const apple = (uid: string, email: string) => `Bearer ${createMockIdToken(uid, email, true, 'apple.com')}`;
const google = (uid: string, email: string) => `Bearer ${createMockIdToken(uid, email, true, 'google.com')}`;
const eposta = (uid: string, email: string) => `Bearer ${createMockIdToken(uid, email, true)}`;

const PAKET_P1X = 1_000_000; // h.34: 10.000 $ × 100 P1X
const KIT_GOLD = 300; // sk.config starterPack (M0)
const KIT_H2O_CENTI = 4_000; // 40 H2O

async function misafirYarat(uid: string) {
  const g = await request(app).post('/users/guest').set('Authorization', anon(uid)).send({ platform: 'IOS', birthDate: '2000-01-01' });
  expect(g.status).toBe(201);
}

const sheet = (uid: string, auth: string, provider: 'APPLE' | 'GOOGLE', govde: Record<string, unknown> = {}) =>
  request(app).post('/sk/wallet/link').set('Authorization', auth).send({ provider, ...govde });
const chLink = (auth: string) => request(app).post('/users/me/link').set('Authorization', auth).send({});
const kayit = (auth: string, username: string) =>
  request(app).post('/users').set('Authorization', auth).send({ username, platform: 'IOS', birthDate: '1995-05-05' });

/** Hesabın paket/kit/klavye gerçeği — "bir kez"in ölçüsü. */
async function sayac(uid: string) {
  const [paket, kit, klavye, core, h2o] = await Promise.all([
    prisma.economyMutation.count({ where: { userId: uid, kind: 'SK_STARTER_PACK' } }),
    prisma.economyMutation.count({ where: { userId: uid, kind: 'SK_STARTER_KIT' } }),
    prisma.skKeyboard.count({ where: { userId: uid } }),
    prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } }),
    prisma.userItem.aggregate({ where: { userId: uid, item: { itemCode: 'H2O' } }, _sum: { quantity: true } }),
  ]);
  return { paket, kit, klavye, p1x: core ? Number(core.p1xBalance) : null, h2oCenti: h2o._sum.quantity ?? 0 };
}

const BIR_KEZ = { paket: 1, kit: 1, klavye: 2 } as const;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await bayrak('GUEST_ENABLED', true);
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('S2-e\' · her bağlanana başlangıç paketi', () => {
  it('P0 · CH kancasının bayrağı /sk/wallet bayrağıyla aynı', () => {
    expect(CUZDAN_MODUL_BAYRAGI).toBe(SK_CUZDAN_BAYRAGI);
    expect(BAGLAMA_SORU_HAKKI).toBe(2);
  });

  it('P1 · SK kapalıyken CH yolları 1.3 gibi: bağlar/kaydeder, paket yazmaz', async () => {
    await bayrak(SK_KAPI_BAYRAGI, false);
    await bayrak(SK_CUZDAN_BAYRAGI, false);
    const M = 'sk_paket_kapali_guest_000001';
    await misafirYarat(M);
    const l = await chLink(eposta(M, 'sk.paket.kapali@cryptohighway.com'));
    expect(l.status).toBe(200);
    expect(l.body.data).toEqual({ linked: true, alreadyLinked: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: M } })).isGuest).toBe(false);

    const Y = 'sk_paket_kapali_apple_000001';
    const k = await kayit(apple(Y, 'sk.paket.kapali.apple@privaterelay.appleid.com'), 'skpaketkapali');
    expect(k.status).toBe(201);

    // şemsiye açık, modül kapalı: hâlâ yazmaz
    await bayrak(SK_KAPI_BAYRAGI, true);
    expect((await chLink(eposta(M, 'sk.paket.kapali@cryptohighway.com'))).status).toBe(200);
    for (const uid of [M, Y]) {
      expect(await sayac(uid)).toMatchObject({ paket: 0, kit: 0, klavye: 0 });
      expect(await prisma.skWallet.findUnique({ where: { userId: uid } })).toBeNull();
    }
    await bayrak(SK_CUZDAN_BAYRAGI, true);
  }, 60_000);

  it('P2 · yol 1 (uyanış sheet\'i) → bir kez; CH bağlama ve okuma ikincisini vermez', async () => {
    const M = 'sk_paket_yol1_guest_0000001';
    const E = 'sk.paket.yol1@privaterelay.appleid.com';
    await misafirYarat(M);
    const r = await sheet(M, apple(M, E), 'APPLE');
    expect(r.status).toBe(201);
    expect(await sayac(M)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });

    expect((await chLink(apple(M, E))).body.data).toEqual({ linked: false, alreadyLinked: true });
    await request(app).get('/sk/wallet').set('Authorization', anon(M));
    expect(await sayac(M)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
  }, 60_000);

  it('P3 · yol 2 (CH /users/me/link) → bir kez; sheet\'ten bağlanış ikincisini vermez', async () => {
    const M = 'sk_paket_yol2_guest_0000001';
    const E = 'sk.paket.yol2@cryptohighway.com';
    await misafirYarat(M);
    const l = await chLink(eposta(M, E));
    expect(l.status).toBe(200);
    expect(l.body.data).toEqual({ linked: true, alreadyLinked: false });
    expect(await sayac(M)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
    const pk = await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-starter-pack:${M}` } });
    expect(pk).toMatchObject({ kind: 'SK_STARTER_PACK', source: 'SYSTEM' });
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-starter-kit:${M}` } })).toBe(1);

    // cüzdan gövdesi: paket ve kit görünür; SK sheet'i hâlâ bağlı değil, soru hakkı durur
    const g = await request(app).get('/sk/wallet').set('Authorization', anon(M));
    expect(g.body.connected).toBe(false);
    expect(g.body.account).toEqual({ guest: false, linked: true });
    expect(g.body.starterPack.grantedAt).toBe(pk.createdAt.toISOString());
    expect(typeof g.body.starterKit.grantedAt).toBe('string');
    expect(g.body.connectPrompt).toEqual({ canAsk: true, asksLeft: 2 });
    expect(g.body.keyboard.equipped).toMatchObject({ kind: 'KEYBOARD', tier: 'standard', serial: 1 });

    // aynı hesap sheet'ten Apple bağlar: bağlama yazılır (201), paket/kit İKİNCİ kez inmez
    const s = await sheet(M, apple(M, E), 'APPLE');
    expect(s.status).toBe(201);
    expect(s.body.connected).toBe(true);
    expect(s.body.connectPrompt).toEqual({ canAsk: false, asksLeft: 0 });
    expect((await chLink(eposta(M, E))).body.data).toEqual({ linked: false, alreadyLinked: true });
    expect(await sayac(M)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
  }, 60_000);

  it('P4 · yol 3 (Apple ile yeni kalıcı hesap) → bir kez; tekrar ve sheet ikincisini vermez', async () => {
    const Y = 'sk_paket_yol3_apple_0000001';
    const E = 'sk.paket.yol3@privaterelay.appleid.com';
    const k = await kayit(apple(Y, E), 'skpaketyol3');
    expect(k.status).toBe(201);
    expect(await sayac(Y)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });

    const tekrar = await kayit(apple(Y, E), 'skpaketyol3');
    expect(tekrar.status).toBe(200); // idempotent kayıt
    const s = await sheet(Y, google(Y, E), 'GOOGLE');
    expect(s.status).toBe(201);
    expect(await sayac(Y)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });

    // Google ile doğan hesap da alır
    const G = 'sk_paket_yol3_google_000001';
    expect((await kayit(google(G, 'sk.paket.yol3.g@gmail.com'), 'skpaketyol3g')).status).toBe(201);
    expect(await sayac(G)).toMatchObject(BIR_KEZ);
  }, 60_000);

  it('P5 · e-posta kaydı POST /users\'ta almaz, sheet\'ten bağlayınca bir kez alır; kalıcı hesap /users/me/link\'ten alamaz', async () => {
    const Y = 'sk_paket_eposta_kayit_00001';
    const E = 'sk.paket.eposta@cryptohighway.com';
    expect((await kayit(eposta(Y, E), 'skpaketeposta')).status).toBe(201);
    expect(await sayac(Y)).toMatchObject({ paket: 0, kit: 0, klavye: 0 });
    // kalıcı (hiç misafir olmamış) hesap CH bağlama ucundan paket toplayamaz
    expect((await chLink(eposta(Y, E))).body.data).toEqual({ linked: false, alreadyLinked: true });
    expect(await sayac(Y)).toMatchObject({ paket: 0, kit: 0, klavye: 0 });

    expect((await sheet(Y, apple(Y, E), 'APPLE')).status).toBe(201);
    expect(await sheet(Y, apple(Y, E), 'APPLE').then((r) => r.status)).toBe(200);
    expect(await sayac(Y)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
  }, 60_000);

  it('P6 · yarış: aynı misafir aynı anda iki yoldan → tek paket, tek kit', async () => {
    const M = 'sk_paket_yaris_guest_000001';
    const E = 'sk.paket.yaris@privaterelay.appleid.com';
    await misafirYarat(M);
    const [a, b, c] = await Promise.all([chLink(apple(M, E)), sheet(M, apple(M, E), 'APPLE'), chLink(apple(M, E))]);
    expect([a.status, c.status]).toEqual([200, 200]);
    expect([200, 201]).toContain(b.status);
    expect(await sayac(M)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
  }, 60_000);

  it('P7 · KEYS: balances.keyUnits geçidin KEYS defterini okur; paket cevabı da', async () => {
    const M = 'sk_paket_yol2_guest_0000001'; // P3'te bağlandı
    const once = await request(app).get('/sk/wallet').set('Authorization', anon(M));
    expect(once.body.balances).toEqual({ usdCents: 3_000 + PAKET_P1X, gold: once.body.balances.gold, h2oCenti: KIT_H2O_CENTI, keyUnits: 0 });

    // kesim ödülü yolu: KEYS yalnız sıralamadan basılır (h.42) — 2,5 KEYS
    await applyMutation({
      userId: M,
      kind: 'SK_CUTOFF_REWARD',
      source: 'SYSTEM',
      deltaKeyUnits: 250_000_000n,
      idempotencyKey: `sk-cutoff:${M}:test-window`,
    });
    const sonra = await request(app).get('/sk/wallet').set('Authorization', anon(M));
    expect(sonra.body.balances.keyUnits).toBe(250_000_000);
    expect(sonra.body.balances.keyUnits).toBe(Number((await prisma.skWallet.findUniqueOrThrow({ where: { userId: M } })).keyUnits));
    // link ve "Not now" cevapları aynı alanı taşır
    expect((await sheet(M, apple(M, 'sk.paket.yol2@cryptohighway.com'), 'APPLE')).body.balances.keyUnits).toBe(250_000_000);
    // cüzdanı hiç olmayan misafirde 0
    const T = 'sk_paket_taze_guest_0000001';
    await misafirYarat(T);
    expect((await request(app).get('/sk/wallet').set('Authorization', anon(T))).body.balances.keyUnits).toBe(0);
  }, 60_000);

  it('P8 · birthDate: doğum tarihsiz WEB misafiri sheet\'ten yaş kapısıyla bağlanır', async () => {
    await bayrak('SK_WEB_ENABLED', true);
    const W = 'sk_paket_web_guest_00000001';
    const E = 'sk.paket.web@privaterelay.appleid.com';
    const g = await request(app).post('/users/guest').set('Authorization', anon(W)).send({ platform: 'WEB' });
    expect(g.status).toBe(201);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: W } })).birthDate).toBeNull();

    const yok = await sheet(W, apple(W, E), 'APPLE');
    expect(yok.status).toBe(400);
    expect(JSON.stringify(yok.body)).toContain('BIRTH_DATE_REQUIRED');
    const cocuk = await sheet(W, apple(W, E), 'APPLE', { birthDate: '2015-01-01' });
    expect(cocuk.status).toBe(403);
    expect(JSON.stringify(cocuk.body)).toContain('AGE_REQUIREMENT_NOT_MET');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: W } })).isGuest).toBe(true);
    expect(await sayac(W)).toMatchObject({ paket: 0, kit: 0 });

    const ok = await sheet(W, apple(W, E), 'APPLE', { birthDate: '2000-02-03' });
    expect(ok.status).toBe(201);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: W } });
    expect(u.isGuest).toBe(false);
    expect(u.birthDate!.toISOString().slice(0, 10)).toBe('2000-02-03');
    expect(await sayac(W)).toMatchObject(BIR_KEZ);
    await bayrak('SK_WEB_ENABLED', false);
  }, 60_000);

  it('P9 · soru hakkı: iki soru, her "Not now" bir hak düşer, bağlıyken 0', async () => {
    const M = 'sk_paket_soru_guest_0000001';
    await misafirYarat(M);
    const hak = async () => (await request(app).get('/sk/wallet').set('Authorization', anon(M))).body;
    expect((await hak()).connectPrompt).toEqual({ canAsk: true, asksLeft: 2 });
    const d1 = await request(app).post('/sk/wallet/defer').set('Authorization', anon(M));
    expect([d1.body.deferCount, d1.body.connectPrompt]).toEqual([1, { canAsk: true, asksLeft: 1 }]);
    const d2 = await request(app).post('/sk/wallet/defer').set('Authorization', anon(M));
    expect([d2.body.deferCount, d2.body.connectPrompt]).toEqual([2, { canAsk: false, asksLeft: 0 }]);
    const d3 = await request(app).post('/sk/wallet/defer').set('Authorization', anon(M));
    expect([d3.body.deferCount, d3.body.connectPrompt]).toEqual([3, { canAsk: false, asksLeft: 0 }]);
    expect((await hak()).connectPrompt).toEqual({ canAsk: false, asksLeft: 0 });
    // zorlama yok: hakkı bitmiş oyuncu yine de bağlanabilir ve paketi alır
    const s = await sheet(M, apple(M, 'sk.paket.soru@privaterelay.appleid.com'), 'APPLE');
    expect(s.status).toBe(201);
    expect(s.body.connectPrompt).toEqual({ canAsk: false, asksLeft: 0 });
    expect(await sayac(M)).toMatchObject(BIR_KEZ);
  }, 60_000);
});
