/**
 * Cüzdanda KEYS + her bağlanana başlangıç paketi (S2-e', 2026-10-01) ·
 * "Bağlı" tek tanım = Apple/Google token kanıtı (KARAR 36, 2026-10-02)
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
 *  P3 — KARAR 36 · E-POSTA YOLU PAKET ALMAZ: CH `/users/me/link` e-postayla
 *       (token `email_verified` YA DA OTP ön-doğrulama işareti) misafiri
 *       kalıcı yapar ama paket/kit/trial yok, `connected` false, kapılar
 *       tek metinli 409 ACCOUNT_REQUIRED (Apple/Google adıyla). Apple
 *       SONRADAN bağlanınca (CH yolundan) paket+kit BİR kez iner; sheet ve
 *       tekrarlar ikincisini vermez.
 *  P4 — KARAR 36 · Apple/Google kanıtı hangi yoldan gelirse gelsin aynı
 *       anda bağlama + paket + kit + trial: CH `/users/me/link` (misafir,
 *       Apple) ve `POST /users` (Apple, Google) → `connected` true, trial
 *       başlar; tekrar ve sheet'ten ikinci sağlayıcı ikincisini vermez,
 *       ilk yazılan sağlayıcı kalır.
 *  P5 — E-posta/şifre kaydı `POST /users`ta ALMAZ; Apple'ı sheet'ten
 *       bağlayınca bir kez alır. Kalıcı hesap `/users/me/link`ten alamaz.
 *  P6 — YARIŞ: aynı misafir aynı anda iki yoldan → tek paket, tek kit.
 *  P7 — KEYS: `balances.keyUnits` geçidin yazdığı KEYS defterini okur
 *       (`SK_CUTOFF_REWARD`, 1 KEYS = 1e8); paket cevabı da aynı kaynaktan.
 *  P8 — `birthDate`: doğum tarihsiz WEB misafiri sheet'ten bağlanırken yaş
 *       kapısından geçer (yok → 400, 17 altı → 403, yetişkin → 201 + yazılır).
 *  P9 — Soru hakkı: iki soru (strike sonu + trial bitişi); her "Not now"
 *       bir hak düşer; bağlıyken 0.
 *  P10 — KARAR 36 · DAVET ALTINI YALNIZ BAĞLIYA: beş e-posta misafiri davet
 *       kodunu kabul eder, e-postayla bağlanır, gerçek oyun oynar → 0 paket,
 *       0 kit, 0 davet altını, kod alamaz. Biri Apple bağlayınca ödül iki
 *       tarafa BİR kez, `joinedAt` = bağlanma anı.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { setCache } from '../../src/core/services/redis.service';
import { getPreVerifiedKey } from '../../src/utils/redisKey';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI, SK_DAVET_BAYRAGI, SK_FORGE_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { BAGLAMA_SORU_HAKKI, CUZDAN_MODUL_BAYRAGI } from '../../src/features/sk-cuzdan/cuzdan.service';
import { davetleriIlerlet } from '../../src/features/sk-buyume/davet.service';
import { SK_DENEME_BAYRAGI } from '../../src/features/sk-ilerleme/deneme.service';
import { HESAP_GEREKLI_METNI } from '../../src/features/sk-ilerleme/hesap';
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
/** OTP yolu: token `email_verified` taşımaz; kanıt sunucunun ön-doğrulama işaretidir. */
const epostaOtp = (uid: string, email: string) => `Bearer ${createMockIdToken(uid, email, false)}`;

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
const HIC = { paket: 0, kit: 0, klavye: 0 } as const;

const cuzdan = (uid: string) => request(app).get('/sk/wallet').set('Authorization', anon(uid));
/** Bağlama şartlı bir SK kapısı (forge kiti) — ACCOUNT_REQUIRED'ın metni ve kodu. */
const kapi = (uid: string) => request(app).get('/sk/forge/kit').set('Authorization', anon(uid));
const skCuzdan = (uid: string) => prisma.skWallet.findUnique({ where: { userId: uid } });

/** Uyanışı bitmiş say — trial "bağlı + uyanış bitti" ister. */
async function uyanisBitti(uid: string) {
  const t = new Date();
  await prisma.skOnboarding.create({ data: { userId: uid, lastBeat: 'arcade-result', startedAt: t, completedAt: t } });
}

/** Gerçek arcade girişi (tur satırıyla) — davetin `ilkOyunAni`nın okuduğu kayıt. */
async function arcadeOyna(uid: string, at: Date) {
  const id = `BTC-60s-k36-${uid}-${at.getTime()}`;
  await prisma.skArcadeRound.create({
    data: { id, market: 'BTC', roundMs: 60_000, openAt: at, lockAt: new Date(at.getTime() + 60_000), closeAt: new Date(at.getTime() + 120_000) },
  });
  await prisma.skArcadeEntry.create({ data: { roundId: id, userId: uid, side: 'up', stake: 10, entryGold: 1, createdAt: at } });
}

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
  await bayrak(SK_FORGE_BAYRAGI, true);
  await bayrak(SK_DENEME_BAYRAGI, true);
  await bayrak(SK_DAVET_BAYRAGI, true);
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

  it('P3 · e-posta yolu (OTP dahil) paket almaz, bağlı sayılmaz; Apple sonradan bağlanınca bir kez iner', async () => {
    const M = 'sk_paket_yol2_guest_0000001';
    const E = 'sk.paket.yol2@cryptohighway.com';
    await misafirYarat(M);
    const l = await chLink(eposta(M, E));
    expect(l.status).toBe(200);
    expect(l.body.data).toEqual({ linked: true, alreadyLinked: false });
    expect(await sayac(M)).toEqual({ ...HIC, p1x: 3_000, h2oCenti: 0 });

    // OTP yolu: token email_verified=false, kanıt ön-doğrulama işareti → yine paket yok
    const O = 'sk_paket_otp_guest_00000001';
    const EO = 'sk.paket.otp@cryptohighway.com';
    await misafirYarat(O);
    await setCache(getPreVerifiedKey(EO), '1', 600);
    const lo = await chLink(epostaOtp(O, EO));
    expect(lo.status).toBe(200);
    expect(lo.body.data).toEqual({ linked: true, alreadyLinked: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: O } })).isVerified).toBe(true);

    for (const uid of [M, O]) {
      expect(await sayac(uid)).toMatchObject(HIC);
      expect(await skCuzdan(uid)).toBeNull();
      // cüzdan gövdesi: CH hesabı kalıcı, SK'de bağlı DEĞİL, paket/kit yok, soru hakkı durur
      const g = await cuzdan(uid);
      expect(g.body).toMatchObject({
        connected: false,
        provider: null,
        account: { guest: false, linked: true },
        starterPack: { grantedAt: null },
        starterKit: { grantedAt: null },
        connectPrompt: { canAsk: true, asksLeft: 2 },
      });
      // para basan kapı: tek metin, Apple/Google adıyla
      const k = await kapi(uid);
      expect([k.status, k.body.code]).toEqual([409, 'ACCOUNT_REQUIRED']);
      expect(k.body.message).toBe(HESAP_GEREKLI_METNI);
      expect(k.body.message).toMatch(/Apple.*Google/);
    }

    // Apple sonradan: Firebase'de Apple eklenmiş taze token CH bağlama ucuna gelir
    // (hesap kalıcı → alreadyLinked) → SK bağlaması + paket + kit BİR kez iner
    const a = await chLink(apple(M, E));
    expect(a.body.data).toEqual({ linked: false, alreadyLinked: true });
    expect(await sayac(M)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
    const pk = await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-starter-pack:${M}` } });
    expect(pk).toMatchObject({ kind: 'SK_STARTER_PACK', source: 'SYSTEM' });
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `sk-starter-kit:${M}` } })).toBe(1);
    const g = await cuzdan(M);
    expect(g.body).toMatchObject({ connected: true, provider: 'APPLE', connectPrompt: { canAsk: false, asksLeft: 0 } });
    expect(g.body.starterPack.grantedAt).toBe(pk.createdAt.toISOString());
    expect(g.body.keyboard.equipped).toMatchObject({ kind: 'KEYBOARD', tier: 'standard', serial: 1 });
    expect((await kapi(M)).status).toBe(200);

    // sheet'ten aynı Apple: zaten bağlı → 200, ikinci paket/kit yok; tekrarlar da vermez
    const s = await sheet(M, apple(M, E), 'APPLE');
    expect([s.status, s.body.created, s.body.connected]).toEqual([200, false, true]);
    expect((await chLink(apple(M, E))).body.data).toEqual({ linked: false, alreadyLinked: true });
    expect((await chLink(eposta(M, E))).body.data).toEqual({ linked: false, alreadyLinked: true });
    expect(await sayac(M)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
  }, 60_000);

  it('P4 · Apple/Google kanıtı her yoldan aynı anda bağlama + paket + kit + trial, bir kez', async () => {
    // CH /users/me/link, misafir → Apple: bağlı + paket + kit + trial (uyanış bittiyse)
    const C = 'sk_paket_chapple_guest_0001';
    const EC = 'sk.paket.chapple@privaterelay.appleid.com';
    await misafirYarat(C);
    await uyanisBitti(C);
    const l = await chLink(apple(C, EC));
    expect(l.body.data).toEqual({ linked: true, alreadyLinked: false });
    // kit (Standard + Master) + trial'ın Paragon deneme klavyesi
    const BIR_KEZ_TRIAL = { ...BIR_KEZ, klavye: 3 } as const;
    expect(await sayac(C)).toMatchObject(BIR_KEZ_TRIAL);
    expect(await prisma.skKeyboard.count({ where: { userId: C, trialEndsAt: { not: null } } })).toBe(1);
    const wc = await skCuzdan(C);
    expect(wc).toMatchObject({ provider: 'APPLE' });
    expect(wc!.connectedAt).not.toBeNull();
    expect(wc!.trialStartedAt).not.toBeNull();
    expect(await prisma.economyMutation.count({ where: { userId: C, kind: 'SK_TRIAL' } })).toBe(1);
    expect((await cuzdan(C)).body).toMatchObject({ connected: true, provider: 'APPLE' });
    // ikinci bağlama ekranı yok: sheet 200, tekrar CH bağlama no-op
    expect((await sheet(C, apple(C, EC), 'APPLE')).status).toBe(200);
    expect((await chLink(apple(C, EC))).body.data).toEqual({ linked: false, alreadyLinked: true });
    expect(await sayac(C)).toMatchObject(BIR_KEZ_TRIAL);
    expect(await prisma.economyMutation.count({ where: { userId: C, kind: 'SK_TRIAL' } })).toBe(1);

    // POST /users, Apple: bağlı doğar
    const Y = 'sk_paket_yol3_apple_0000001';
    const E = 'sk.paket.yol3@privaterelay.appleid.com';
    const k = await kayit(apple(Y, E), 'skpaketyol3');
    expect(k.status).toBe(201);
    expect(await sayac(Y)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });
    expect((await cuzdan(Y)).body).toMatchObject({ connected: true, provider: 'APPLE' });

    const tekrar = await kayit(apple(Y, E), 'skpaketyol3');
    expect(tekrar.status).toBe(200); // idempotent kayıt
    // sheet'ten Google: zaten bağlı → 200, ilk yazılan sağlayıcı (APPLE) kalır, ikinci paket yok
    const s = await sheet(Y, google(Y, E), 'GOOGLE');
    expect([s.status, s.body.created, s.body.provider]).toEqual([200, false, 'APPLE']);
    expect(await sayac(Y)).toEqual({ ...BIR_KEZ, p1x: 3_000 + PAKET_P1X, h2oCenti: KIT_H2O_CENTI });

    // Google ile doğan hesap da bağlı doğar
    const G = 'sk_paket_yol3_google_000001';
    expect((await kayit(google(G, 'sk.paket.yol3.g@gmail.com'), 'skpaketyol3g')).status).toBe(201);
    expect(await sayac(G)).toMatchObject(BIR_KEZ);
    expect(await skCuzdan(G)).toMatchObject({ provider: 'GOOGLE' });
  }, 60_000);

  it('P5 · e-posta kaydı POST /users\'ta almaz, sheet\'ten bağlayınca bir kez alır; kalıcı hesap /users/me/link\'ten alamaz', async () => {
    const Y = 'sk_paket_eposta_kayit_00001';
    const E = 'sk.paket.eposta@cryptohighway.com';
    expect((await kayit(eposta(Y, E), 'skpaketeposta')).status).toBe(201);
    expect(await sayac(Y)).toMatchObject(HIC);
    expect((await cuzdan(Y)).body.connected).toBe(false);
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
    expect(await skCuzdan(M)).toMatchObject({ provider: 'APPLE' });
    expect((await cuzdan(M)).body.connected).toBe(true);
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

  it('P10 · davet altını yalnız bağlıya: beş e-posta misafiri 0 paket, 0 kit, 0 altın; Apple bağlayan bir kez', async () => {
    // davet eden: Apple ile doğmuş, bağlı → kod alır
    const D = 'sk_paket_davet_eden_0000001';
    expect((await kayit(apple(D, 'sk.paket.davet@privaterelay.appleid.com'), 'skpaketdavet')).status).toBe(201);
    const dv = await request(app).get('/sk/invite').set('Authorization', anon(D));
    expect(dv.body.linkRequired).toBe(false);
    const kod: string = dv.body.code;
    expect(typeof kod).toBe('string');

    const davetliler = [1, 2, 3, 4, 5].map((i) => `sk_paket_davetli_eposta_00${i}`);
    for (const [i, uid] of davetliler.entries()) {
      await misafirYarat(uid);
      const k = await request(app).post('/sk/invite/accept').set('Authorization', anon(uid)).send({ code: kod });
      expect(k.status).toBe(201);
      expect((await chLink(eposta(uid, `sk.paket.davetli${i}@cryptohighway.com`))).body.data).toEqual({ linked: true, alreadyLinked: false });
      await arcadeOyna(uid, new Date(Date.now() + 1_000));
    }
    await davetleriIlerlet(new Date(Date.now() + 5_000));
    const odul = () => prisma.economyMutation.count({ where: { kind: 'SK_INVITE_REWARD', userId: { in: [D, ...davetliler] } } });
    expect(await odul()).toBe(0);
    for (const uid of davetliler) {
      expect(await sayac(uid)).toMatchObject(HIC);
      expect(await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: uid } })).toMatchObject({ stage: 'SENT', joinedAt: null, rewardedAt: null });
    }
    // e-posta hesabı kod alamaz (bağlı değil)
    const ben = await request(app).get('/sk/invite').set('Authorization', anon(davetliler[0]));
    expect([ben.body.linkRequired, ben.body.code]).toEqual([true, null]);

    // biri Apple bağlar → bağlı: oyunu kabulden sonra → PLAYING, ödül iki tarafa BİR kez
    const A = davetliler[0];
    expect((await sheet(A, apple(A, 'sk.paket.davetli0@cryptohighway.com'), 'APPLE')).status).toBe(201);
    const baglanma = (await skCuzdan(A))!.connectedAt!;
    await davetleriIlerlet(new Date(Date.now() + 10_000));
    await davetleriIlerlet(new Date(Date.now() + 20_000));
    const satir = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: A } });
    expect(satir.stage).toBe('PLAYING');
    expect(satir.joinedAt!.toISOString()).toBe(baglanma.toISOString());
    const odenen = await prisma.economyMutation.findMany({ where: { kind: 'SK_INVITE_REWARD' }, select: { userId: true, deltaGold: true } });
    expect(odenen.map((m) => m.userId).sort()).toEqual([A, D].sort());
    expect(await odul()).toBe(2);
    expect(await sayac(A)).toMatchObject(BIR_KEZ);
    for (const uid of davetliler.slice(1)) {
      expect(await sayac(uid)).toMatchObject(HIC);
      expect((await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: uid } })).stage).toBe('SENT');
    }
  }, 120_000);
});
