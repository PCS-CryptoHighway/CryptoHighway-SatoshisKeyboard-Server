/**
 * `/sk/wallet` — cüzdan sheet'i: Apple/Google bağlama + "Not now" (M1-C · S1)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  C1 — KAPALI DOĞAR: şemsiye kapalıyken token'sız da 404; şemsiye açık,
 *       modül kapalıyken token'la 404; modül kapalı ama kullanıcı
 *       `allowUserIds`teyse 200 (testçi yolu). VAKUM: aynı koşuda 404 ↔ 200.
 *  C2 — Taze misafir: bağlı değil, ertelenmemiş, hesap misafir.
 *  C3 — "Not now" sayılır ve anı yazılır.
 *  C4 — KANIT: token sağlayıcıyı taşımıyorsa 403 PROVIDER_PROOF_REQUIRED
 *       ve HİÇBİR ŞEY yazılmaz.
 *  C5 — B2 aynı yoldan: Apple token'ı ama e-posta doğrulanmamış → 403
 *       EMAIL_PROOF_REQUIRED, misafir misafir kalır.
 *  C6 — İlk bağlama: 201, CH hesabı kalıcıya geçer (`linkGuestAccount`),
 *       cüzdan APPLE, erteleme sayısı korunur.
 *  C7 — İLK YAZAN KAZANIR: ikinci bağlama (Google) 200, APPLE ve an değişmez;
 *       bağlıyken "Not now" sayılmaz.
 *  C8 — Kalıcı (misafir olmayan) hesap da bağlanabilir; hesabı olmayan 409.
 *  C9 — Gövde doğrulaması: bilinmeyen sağlayıcı 400.
 *  C10 — h.34 BAŞLANGIÇ PAKETİ (Reader KARAR 2026-09-24): hesap bağlanınca
 *        10.000 sanal $ = 1.000.000 P1X (100 P1X = 1 $), TEK KEZ; "Not now"
 *        ve misafir hâli paket VERMEZ; ikinci bağlama İKİNCİ paket vermez;
 *        kalıcı hesap da ilk bağlanmada alır. Ekonomi geçidinden
 *        (`EconomyMutation` `sk-starter-pack:<uid>`, kind SK_STARTER_PACK,
 *        source SYSTEM, havuz MAIN — aktarım serbest, kilit yok).
 *  C11 — G4 BAŞLANGIÇ KİTİ (M2 · S2-a): bağlanınca gold 300 · H2O 40 (4.000
 *        centi) · Standard klavye +0 kuşanılı · Master Standard +0 · 3 Copy +
 *        1 Boost (CH kodları), `sk-starter-kit:<uid>` TEK kez; misafir ve
 *        "Not now" almaz; ikinci bağlama ikinci kit vermez.
 *  C12 — Geriye dönük bir kez: M2'den önce bağlanmış hesap (kitsiz) kiti ilk
 *        okumada alır; ikinci okuma ikinci kit vermez.
 *  C13 — §4.5 gövdesi: balances (P1X = cent) · keyboard.equipped DTO ·
 *        starterKit · activity (yalnız SK_* kayıtları, yeniden eskiye).
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const MISAFIR = 'sk_cuzdan_guest_0000000000001';
const MISAFIR_EPOSTA = 'sk.wallet.apple@privaterelay.appleid.com';
const KALICI = 'sk_cuzdan_perm_00000000000001';
const KALICI_EPOSTA = 'sk.wallet.perm@cryptohighway.com';
const HESAPSIZ = 'sk_cuzdan_none_00000000000001';

async function bayrak(key: string, enabled: boolean, payload?: unknown) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: (payload ?? null) as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: (payload ?? null) as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const anon = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;

const P1X_PER_DOLAR = 100; // h.34
const PAKET_DOLAR = 10_000; // h.34

/** Toplam P1X (`MemoryCore.p1xBalance`); MemoryCore yoksa null. */
async function p1x(uid: string): Promise<number | null> {
  const m = await prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } });
  return m ? Number(m.p1xBalance) : null;
}

async function paketKaydi(uid: string) {
  return prisma.economyMutation.findMany({ where: { userId: uid, kind: 'SK_STARTER_PACK' } });
}

async function kitKaydi(uid: string) {
  return prisma.economyMutation.findMany({ where: { userId: uid, kind: 'SK_STARTER_KIT' } });
}

/** Kod başına toplam yığın (örnekli eşyalarda satır sayısı = örnek sayısı). */
async function esya(uid: string, itemCode: string) {
  const satirlar = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode } } });
  return { toplam: satirlar.reduce((n, x) => n + x.quantity, 0), satirlar };
}

const KIT = { gold: 300, h2oCenti: 4_000, copy: 3, boost: 1 }; // sk.config starterPack + forge.kit (M0)
const RETRO = 'sk_cuzdan_retro_0000000000001';

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  // Misafir yaratılışı USER rolünü, bağlama kancası kanonik eşyaları ister
  // (guest-entry.test.ts ile aynı taban).
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await bayrak('GUEST_ENABLED', true);
  const g = await request(app)
    .post('/users/guest')
    .set('Authorization', anon(MISAFIR))
    .send({ platform: 'IOS', birthDate: '2000-01-01' });
  expect(g.status).toBe(201);
  await prisma.user.create({
    data: {
      id: KALICI,
      username: 'skwalletperm',
      email: KALICI_EPOSTA,
      identities: { email: [KALICI_EPOSTA] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('/sk/wallet', () => {
  it('C1 · kapalı doğar: şemsiye → modül → allowUserIds, 404 ↔ 200', async () => {
    await bayrak(SK_KAPI_BAYRAGI, false);
    await bayrak(SK_CUZDAN_BAYRAGI, false);
    const r1 = await request(app).get('/sk/wallet');
    expect(r1.status).toBe(404);
    expect(JSON.stringify(r1.body)).not.toContain('SK_');

    await bayrak(SK_KAPI_BAYRAGI, true);
    expect((await request(app).get('/sk/wallet').set('Authorization', anon(MISAFIR))).status).toBe(404);

    await bayrak(SK_CUZDAN_BAYRAGI, false, { allowUserIds: [MISAFIR] });
    expect((await request(app).get('/sk/wallet').set('Authorization', anon(MISAFIR))).status).toBe(200);
    expect((await request(app).get('/sk/wallet').set('Authorization', anon(HESAPSIZ))).status).toBe(404);

    await bayrak(SK_CUZDAN_BAYRAGI, true);
    await bayrak(SK_KAPI_BAYRAGI, false);
    expect((await request(app).get('/sk/wallet').set('Authorization', anon(MISAFIR))).status).toBe(404);
    await bayrak(SK_KAPI_BAYRAGI, true);
  });

  it('C2 · taze misafir: bağlı değil, ertelenmemiş', async () => {
    const r = await request(app).get('/sk/wallet').set('Authorization', anon(MISAFIR));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      connected: false,
      provider: null,
      connectedAt: null,
      deferCount: 0,
      lastDeferredAt: null,
      account: { guest: true, linked: false },
      starterPack: { usd: PAKET_DOLAR, grantedAt: null },
      // S2-e' · plan §0.3 Hesap: iki soru hakkı (strike sonu + trial bitişi)
      connectPrompt: { canAsk: true, asksLeft: 2 },
      // §4.5 (M2): misafirde kit yok, klavye yok, SK etkinliği yok · S2-e': KEYS 0
      balances: { usdCents: 3_000, gold: r.body.balances.gold, h2oCenti: 0, keyUnits: 0 },
      // KARAR 55 (c): KEYS ödeyen kulvar takılı değil → false (açık hâl: sk-keys-paket KY2)
      keysEarnable: false,
      keyboard: { equipped: null },
      starterKit: { grantedAt: null },
      activity: [],
    });
    expect(Number.isInteger(r.body.balances.gold)).toBe(true);
  });

  it('C3 · "Not now" sayılır', async () => {
    const r1 = await request(app).post('/sk/wallet/defer').set('Authorization', anon(MISAFIR));
    const r2 = await request(app).post('/sk/wallet/defer').set('Authorization', anon(MISAFIR));
    expect(r1.body.deferCount).toBe(1);
    expect(r2.body.deferCount).toBe(2);
    expect(r2.body.connected).toBe(false);
    expect(Date.parse(r2.body.lastDeferredAt)).toBeGreaterThanOrEqual(Date.parse(r1.body.lastDeferredAt));
    // C10 · "Not now" paket VERMEZ
    expect(r2.body.starterPack).toEqual({ usd: PAKET_DOLAR, grantedAt: null });
    expect(await p1x(MISAFIR)).toBe(3_000);
    expect(await paketKaydi(MISAFIR)).toHaveLength(0);
    // C11 · "Not now" kit VERMEZ
    expect(r2.body.starterKit).toEqual({ grantedAt: null });
    expect(await kitKaydi(MISAFIR)).toHaveLength(0);
    expect(await prisma.skKeyboard.count({ where: { userId: MISAFIR } })).toBe(0);
  });

  it('C4 · sağlayıcı kanıtı yok → 403, hiçbir şey yazılmaz', async () => {
    const anonRes = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', anon(MISAFIR))
      .send({ provider: 'APPLE' });
    expect(anonRes.status).toBe(403);
    expect(JSON.stringify(anonRes.body)).toContain('PROVIDER_PROOF_REQUIRED');

    // Google'a bağlı token'la "Apple" iddiası da kanıt değildir.
    const yanlis = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(MISAFIR, MISAFIR_EPOSTA, true, 'google.com')}`)
      .send({ provider: 'APPLE' });
    expect(yanlis.status).toBe(403);

    const u = await prisma.user.findUnique({ where: { id: MISAFIR } });
    expect(u!.isGuest).toBe(true);
    const w = await prisma.skWallet.findUnique({ where: { userId: MISAFIR } });
    expect(w!.connectedAt).toBeNull();
  });

  it('C5 · B2 aynı yoldan: doğrulanmamış e-posta → 403 EMAIL_PROOF_REQUIRED', async () => {
    const r = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(MISAFIR, MISAFIR_EPOSTA, false, 'apple.com')}`)
      .send({ provider: 'APPLE' });
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('EMAIL_PROOF_REQUIRED');
    expect((await prisma.user.findUnique({ where: { id: MISAFIR } }))!.isGuest).toBe(true);
  });

  it('C6 · ilk bağlama: 201, misafir kalıcıya geçer, APPLE yazılır', async () => {
    const r = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(MISAFIR, MISAFIR_EPOSTA, true, 'apple.com')}`)
      .send({ provider: 'APPLE' });
    expect(r.status).toBe(201);
    expect(r.body.created).toBe(true);
    expect(r.body.connected).toBe(true);
    expect(r.body.provider).toBe('APPLE');
    expect(r.body.deferCount).toBe(2);
    expect(r.body.account).toEqual({ guest: false, linked: true });

    const u = await prisma.user.findUnique({ where: { id: MISAFIR } });
    expect(u!.isGuest).toBe(false);
    expect(u!.linkedAt).not.toBeNull();
    expect(u!.isVerified).toBe(true);
    expect(u!.email).toBe(MISAFIR_EPOSTA);
    expect(u!.provider).toBe('apple.com');

    // C10 · h.34: bağlanınca 10.000 $ = 1.000.000 P1X, geçitten, bir kez
    expect(r.body.starterPack.usd).toBe(PAKET_DOLAR);
    expect(typeof r.body.starterPack.grantedAt).toBe('string');
    expect(await p1x(MISAFIR)).toBe(3_000 + PAKET_DOLAR * P1X_PER_DOLAR);
    const kayit = await paketKaydi(MISAFIR);
    expect(kayit).toHaveLength(1);
    expect(kayit[0]).toMatchObject({ idempotencyKey: `sk-starter-pack:${MISAFIR}`, source: 'SYSTEM' });
    expect(Number(kayit[0].deltaP1x)).toBe(PAKET_DOLAR * P1X_PER_DOLAR);
    expect(r.body.starterPack.grantedAt).toBe(kayit[0].createdAt.toISOString());
    // GET de aynı gerçeği söyler
    const g = await request(app).get('/sk/wallet').set('Authorization', anon(MISAFIR));
    expect(g.body.starterPack).toEqual(r.body.starterPack);
  }, 30_000);

  it('C7 · ilk yazan kazanır; bağlıyken "Not now" sayılmaz', async () => {
    const once = await prisma.skWallet.findUnique({ where: { userId: MISAFIR } });
    const r = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(MISAFIR, MISAFIR_EPOSTA, true, 'google.com')}`)
      .send({ provider: 'GOOGLE' });
    expect(r.status).toBe(200);
    expect(r.body.created).toBe(false);
    expect(r.body.provider).toBe('APPLE');
    expect(r.body.connectedAt).toBe(once!.connectedAt!.toISOString());

    const d = await request(app).post('/sk/wallet/defer').set('Authorization', anon(MISAFIR));
    expect(d.body.deferCount).toBe(2);

    // C10 · ikinci bağlama İKİNCİ paket vermez
    expect(await p1x(MISAFIR)).toBe(3_000 + PAKET_DOLAR * P1X_PER_DOLAR);
    expect(await paketKaydi(MISAFIR)).toHaveLength(1);
  });

  it('C8 · kalıcı hesap Google bağlar; hesabı olmayan 409', async () => {
    const r = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(KALICI, KALICI_EPOSTA, true, 'google.com')}`)
      .send({ provider: 'GOOGLE' });
    expect(r.status).toBe(201);
    expect(r.body.provider).toBe('GOOGLE');
    expect(r.body.account).toEqual({ guest: false, linked: true });
    // C10 · kalıcı hesap da ilk bağlanmada paketi alır (MemoryCore yoksa açılır)
    expect(await p1x(KALICI)).toBe(PAKET_DOLAR * P1X_PER_DOLAR + 3_000);
    expect(await paketKaydi(KALICI)).toHaveLength(1);

    const yok = await request(app).get('/sk/wallet').set('Authorization', anon(HESAPSIZ));
    // HESAPSIZ'e modül AÇIK (rollout 100) — 404 değil, dürüst 409.
    expect(yok.status).toBe(409);
    expect(JSON.stringify(yok.body)).toContain('ACCOUNT_REQUIRED');
  });

  it('C9 · bilinmeyen sağlayıcı 400', async () => {
    const r = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(KALICI, KALICI_EPOSTA, true, 'google.com')}`)
      .send({ provider: 'PHANTOM' });
    expect(r.status).toBe(400);
  });

  it('C11 · G4 kiti: bağlanan hesap bir kez alır', async () => {
    // MISAFIR C6'da Apple ile bağlandı (C7'de ikinci bağlama)
    const k = await kitKaydi(MISAFIR);
    expect(k).toHaveLength(1);
    expect(k[0]).toMatchObject({ idempotencyKey: `sk-starter-kit:${MISAFIR}`, source: 'SYSTEM', deltaGold: KIT.gold });
    expect(Number(k[0].deltaP1x)).toBe(0); // kit $ vermez; $ h.34 paketinde
    expect((await esya(MISAFIR, 'H2O')).toplam).toBe(KIT.h2oCenti);
    expect((await esya(MISAFIR, 'REFINEMENT_COPY_SCROLL')).toplam).toBe(KIT.copy);
    expect((await esya(MISAFIR, 'REFINEMENT_BOOST_SCROLL')).toplam).toBe(KIT.boost);
    expect(await prisma.userItem.count({ where: { userId: MISAFIR, item: { itemCode: { startsWith: 'SK_' } }, NOT: { item: { itemCode: { in: ['SK_KEYBOARD', 'SK_MASTER'] } } } } })).toBe(0);

    const klavyeler = await prisma.skKeyboard.findMany({ where: { userId: MISAFIR }, include: { userItem: { include: { item: true } } }, orderBy: { serial: 'asc' } });
    expect(klavyeler.map((x) => [x.kind, x.tier, x.plus, x.serial, x.equipped, x.userItem.item.itemCode, x.userItem.level, x.userItem.quantity])).toEqual([
      ['KEYBOARD', 'STANDARD', 0, 1, true, 'SK_KEYBOARD', 1, 1],
      ['MASTER', 'STANDARD', 0, 2, false, 'SK_MASTER', 2, 1],
    ]);
    const c = await prisma.skWallet.findUniqueOrThrow({ where: { userId: MISAFIR } });
    expect(c.kitGrantedAt).not.toBeNull();
    expect(c.serialCounter).toBe(2);

    // tekrar bağlama ve okuma ikinci kit VERMEZ
    await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(MISAFIR, MISAFIR_EPOSTA, true, 'apple.com')}`)
      .send({ provider: 'APPLE' });
    await request(app).get('/sk/wallet').set('Authorization', anon(MISAFIR));
    expect(await kitKaydi(MISAFIR)).toHaveLength(1);
    expect(await prisma.skKeyboard.count({ where: { userId: MISAFIR } })).toBe(2);
    expect((await esya(MISAFIR, 'H2O')).toplam).toBe(KIT.h2oCenti);

    // kalıcı hesap (C8) da ilk bağlanmada aldı
    expect(await kitKaydi(KALICI)).toHaveLength(1);
    expect(await prisma.skKeyboard.count({ where: { userId: KALICI, equipped: true } })).toBe(1);
  }, 30_000);

  it('C12 · M2 öncesi bağlanmış hesap kiti geriye dönük BİR kez alır', async () => {
    await prisma.user.create({
      data: {
        id: RETRO,
        username: 'skwalletretro',
        email: 'sk.wallet.retro@cryptohighway.com',
        identities: { email: ['sk.wallet.retro@cryptohighway.com'] },
        provider: 'password',
        platform: 'IOS',
        isVerified: true,
        status: 'ACTIVE',
        birthDate: new Date('1990-01-01'),
      },
    });
    // M1-C'de bağlanmış hâl: cüzdan bağlı, kit alanı boş
    await prisma.skWallet.create({ data: { userId: RETRO, provider: 'GOOGLE', connectedAt: new Date('2026-09-27T10:00:00Z') } });
    expect(await kitKaydi(RETRO)).toHaveLength(0);

    const [a, b] = await Promise.all([
      request(app).get('/sk/wallet').set('Authorization', anon(RETRO)),
      request(app).get('/sk/wallet').set('Authorization', anon(RETRO)),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(typeof a.body.starterKit.grantedAt).toBe('string');
    expect(a.body.starterKit).toEqual(b.body.starterKit);
    expect(await kitKaydi(RETRO)).toHaveLength(1);
    expect(await prisma.skKeyboard.count({ where: { userId: RETRO } })).toBe(2);
    await request(app).get('/sk/wallet').set('Authorization', anon(RETRO));
    expect(await kitKaydi(RETRO)).toHaveLength(1);
    expect(await prisma.skKeyboard.count({ where: { userId: RETRO } })).toBe(2);
    // geriye dönük yol $ paketi VERMEZ (h.34 paketi yalnız bağlama yolunda)
    expect(await paketKaydi(RETRO)).toHaveLength(0);
  }, 30_000);

  it('C13 · §4.5 gövdesi: bakiye, kuşanılmış klavye, kit, SK etkinliği', async () => {
    const r = await request(app).get('/sk/wallet').set('Authorization', anon(MISAFIR));
    expect(r.status).toBe(200);
    const altin = (await esya(MISAFIR, 'GOLD')).toplam;
    expect(r.body.balances).toEqual({ usdCents: 3_000 + PAKET_DOLAR * P1X_PER_DOLAR, gold: altin, h2oCenti: KIT.h2oCenti, keyUnits: 0 });
    expect(altin).toBeGreaterThanOrEqual(KIT.gold);
    expect(r.body.keyboard.equipped).toMatchObject({
      kind: 'KEYBOARD',
      tier: 'standard',
      plus: 0,
      leverage: 1,
      name: "Satoshi's Keyboard Standard +0",
      serial: 1,
      season: 1,
      batteryPlay: 3,
      batteryRanked: 3,
      equipped: true,
      trialEndsAt: null,
      status: 'ACTIVE',
    });
    expect(Object.keys(r.body.keyboard.equipped).sort()).toEqual(
      ['batteryPlay', 'batteryRanked', 'equipped', 'id', 'kind', 'legend', 'leverage', 'lost', 'lostToKeeperNo', 'name', 'plus', 'season', 'serial', 'status', 'tier', 'trialEndsAt', 'userItemId'],
    );
    expect(r.body.starterKit.grantedAt).toBe((await prisma.skWallet.findUniqueOrThrow({ where: { userId: MISAFIR } })).kitGrantedAt!.toISOString());
    // etkinlik: yalnız SK_* kayıtları, yeniden eskiye — kit paketten sonra
    expect(r.body.activity.map((x: { kind: string }) => x.kind)).toEqual(['SK_STARTER_KIT', 'SK_STARTER_PACK']);
    expect(r.body.activity[0]).toMatchObject({ usdCents: 0, gold: KIT.gold });
    expect(r.body.activity[0].items).toEqual([
      { itemCode: 'H2O', quantity: KIT.h2oCenti },
      { itemCode: 'REFINEMENT_COPY_SCROLL', quantity: KIT.copy },
      { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: KIT.boost },
    ]);
    expect(r.body.activity[1]).toMatchObject({ usdCents: PAKET_DOLAR * P1X_PER_DOLAR, gold: 0, items: [] });
    // "Not now" ve link aynı gövdeyi taşır
    const d = await request(app).post('/sk/wallet/defer').set('Authorization', anon(MISAFIR));
    expect(Object.keys(d.body).sort()).toEqual(Object.keys(r.body).sort());
  });
});
