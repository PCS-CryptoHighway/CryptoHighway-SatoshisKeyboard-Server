/**
 * KEYS İLE PAKET — TEK YÜKLEM (DERSLER KARAR 55, 2026-10-02) — GERÇEK DB
 * Karar notu `KARAR-NOTU-KEYS-PAKET-2026-10-02.md` §2 (i) · §4 S1–S7.
 *
 * Yüklem `keysKazanilir(): Promise<boolean>` (`sk-kesim/kesim.kaynak`; sahibi
 * `sk-craft-kulvar`: KEYS ödeyen bir kesim kulvarı açık mı). Bu dalda geçici
 * gövde `return false`; burada yalnız TÜKETİCİLER ölçülür: yüklem iki yoldan
 * (`jest.spyOn` → true/false) mocklanır. Yüklemin kendi doğruluğu craft dalının
 * testidir.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  KY0 — Bugünün gerçeği: mock yokken yüklem yanlış.
 *  KY1 — Yüklem yanlış: katalogda `keys` yok (üç kayıt, iki paket) · `/sk/wallet`
 *        `keysEarnable: false` · bol KEYS'e rağmen `POST … keys` → 409
 *        PACK_CURRENCY_CLOSED (EN + TR, kaynak satırı "henüz ödemiyor") ·
 *        `keyUnits`, `EconomyMutation`, `SkPackOpening`, `SkRoll` değişmez ·
 *        forge NO_KEYS kaynak satırı "henüz ödemiyor", bedel yine görünür ·
 *        gold ile açılış etkilenmez.
 *  KY2 — Yüklem doğru + 0 KEYS: sütun var · `keysEarnable: true` · `POST` → 409
 *        INSUFFICIENT_KEYS, yazım yok · forge kaynak satırı "Craft sıralamasından".
 *  KY3 — Yüklem doğru + yeterli KEYS: açılır, `keyUnits` fiyat + ücret kadar
 *        düşer, ödül kökeni EARNED; 60 sn içinde geri alım %85, kaynak GAMEPLAY.
 *  KY4 — Yüklem sonradan kapanırsa: aynı openingId eski cevabı alır (ret yok),
 *        geri alım oyuncunun kendi KEYS'idir → yüklemden bağımsız çalışır.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI, SK_FORGE_BAYRAGI, SK_PAKET_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import * as kesimKaynak from '../../src/features/sk-kesim/kesim.kaynak';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const A = 'sk_keyspaket_kapali_00000001';
const B = 'sk_keyspaket_sifir_000000001';
const C = 'sk_keyspaket_acik_0000000001';
const D = 'sk_keyspaket_donus_000000001';
const epostaOf = (uid: string) => `${uid.replace(/_/g, '.')}@test.local`;
const auth = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;

/** KARAR 55 yüklemi — iki yol. Çağıranlar modül özelliğini çağrı anında okur → spy tutar. */
const yuklem = (deger: boolean) => jest.spyOn(kesimKaynak, 'keysKazanilir').mockResolvedValue(deger);

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: epostaOf(id),
      identities: { email: [epostaOf(id)] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
}

async function bagla(uid: string) {
  const r = await request(app)
    .post('/sk/wallet/link')
    .set('Authorization', `Bearer ${createMockIdToken(uid, epostaOf(uid), true, 'apple.com')}`)
    .send({ provider: 'APPLE' });
  expect(r.status).toBe(201);
}

let keysSayac = 0;
/** KEYS'in tek gerçek kaynağının geçidi (kesim ödülü türü; GAMEPLAY). */
async function keysVer(uid: string, units: bigint) {
  await applyMutation({
    userId: uid,
    kind: 'SK_CUTOFF_REWARD',
    source: 'GAMEPLAY',
    deltaKeyUnits: units,
    idempotencyKey: `test-sk-keys-paket:${uid}:${keysSayac++}`,
  });
}
const keyUnits = async (uid: string) => (await prisma.skWallet.findUniqueOrThrow({ where: { userId: uid } })).keyUnits;

/** Bir açılışın dokunabileceği her şey — "hiçbir şey yazılmaz" bunun eşitliğidir. */
async function iz(uid: string) {
  return {
    keyUnits: (await keyUnits(uid)).toString(),
    mutasyon: await prisma.economyMutation.count({ where: { userId: uid } }),
    acilis: await prisma.skPackOpening.count({ where: { userId: uid } }),
    zar: await prisma.skRoll.count({ where: { userId: uid } }),
  };
}

const ac = (uid: string, body: Record<string, unknown>) =>
  request(app).post('/sk/packs/open').set('Authorization', auth(uid)).send(body);
const katalog = (uid: string) => request(app).get('/sk/packs').set('Authorization', auth(uid));
const cuzdan = (uid: string) => request(app).get('/sk/wallet').set('Authorization', auth(uid));

/** Standard +10 → Paragon dönüşümü KEYS ister: forge NO_KEYS satırını okumak için. */
async function keysAdimi(uid: string): Promise<string> {
  const ac = (kind: 'KEYBOARD' | 'MASTER', tier: 'standard' | 'paragon', plus: number) =>
    prisma.$transaction((tx) =>
      klavyeYarat(tx, uid, { kind, tier, plus, trialEndsAt: null, origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'test' }),
    );
  const kb = await ac('KEYBOARD', 'standard', 10);
  await ac('MASTER', 'paragon', 0);
  return kb.id;
}
const forgeOnizle = (uid: string, keyboardId: string) =>
  request(app).get(`/sk/forge/preview/${keyboardId}`).set('Authorization', auth(uid));

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  for (const id of [A, B, C, D]) await kullanici(id);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_CUZDAN_BAYRAGI, true);
  await bayrak(SK_FORGE_BAYRAGI, true);
  await bayrak(SK_PAKET_BAYRAGI, true);
  for (const id of [A, B, C, D]) await bagla(id);
}, 120_000);

afterEach(() => jest.restoreAllMocks());

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('KARAR 55 · yüklem', () => {
  it('KY0 · bugün yanlış (mock yok): hiçbir KEYS kulvarı açık değil', async () => {
    await expect(kesimKaynak.keysKazanilir()).resolves.toBe(false);
  });
});

describe('KARAR 55 · paket + cüzdan + forge (gerçek DB)', () => {
  it('KY1 · yüklem yanlış: katalogda keys yok, keysEarnable false, POST keys 409 PACK_CURRENCY_CLOSED yazımsız', async () => {
    const spy = yuklem(false);
    const k = await katalog(A);
    expect(k.status).toBe(200);
    for (const p of k.body) {
      for (const kayit of [p.price, p.chainFee, p.buyback]) expect(Object.keys(kayit).sort()).toEqual(['gold', 'h2o']);
    }
    const w = await cuzdan(A);
    expect(w.status).toBe(200);
    expect(w.body.keysEarnable).toBe(false);

    // Forge: bedel görünür, kaynak satırı "henüz ödemiyor" (KARAR 55 f).
    const kb = await keysAdimi(A);
    const o = await forgeOnizle(A, kb);
    expect(o.status).toBe(200);
    expect(o.body.cost.keys).toBeGreaterThan(0);
    expect(o.body.blocker).toBe('NO_KEYS');
    // Onay 290 (3b): mod adı Craft → Ranked (plan § 0.3 «Canlı dil»); cümlenin geri kalanı aynı.
    expect(o.body.blockerText.en).toMatch(/^This step needs \d+\.\d{4} KEYS\. You have 0\.0000 KEYS\. Ranked ranking doesn't pay KEYS yet; KEYS can't be bought\.$/);
    expect(o.body.blockerText.tr).toMatch(/ Ranked sıralaması henüz KEYS ödemiyor; KEYS satın alınamaz\.$/);

    // Bol KEYS: ret bakiye eksiği değil, paranın kapalı olmasıdır.
    await keysVer(A, 1_000_000_000n);
    const once = await iz(A);
    for (const packId of ['scroll', 'cosmetic']) {
      const r = await ac(A, { openingId: `keyspaket-ky1-${packId}`, packId, currency: 'keys' });
      expect([r.status, r.body.code]).toEqual([409, 'PACK_CURRENCY_CLOSED']);
      // Gövde `message` (EN) + `code` + istemciye açık `details {currency, en, tr}` (DERSLER KARAR 85).
      expect(r.body.message).toBe("KEYS can't open packs yet. Ranked ranking doesn't pay KEYS yet; KEYS can't be bought.");
      expect(r.body.details).toEqual({ currency: 'keys', en: r.body.message, tr: expect.stringMatching(/^KEYS ile henüz paket açılamaz\. /) });
    }
    expect(await iz(A)).toEqual(once);

    // gold yolu yüklemden bağımsız.
    const g = await ac(A, { openingId: 'keyspaket-ky1-gold', packId: 'scroll', currency: 'gold' });
    expect(g.status).toBe(201);
    expect(spy).toHaveBeenCalled(); // vakum: yüklem gerçekten okundu
  });

  it('KY2 · yüklem doğru + 0 KEYS: sütun var, keysEarnable true, POST 409 INSUFFICIENT_KEYS yazımsız', async () => {
    yuklem(true);
    const k = await katalog(B);
    expect(k.body[0]).toMatchObject({ id: 'scroll', price: { keys: 150_000_000 }, chainFee: { keys: 1_000_000 }, buyback: { keys: 127_000_000 } });
    expect(k.body[1]).toMatchObject({ id: 'cosmetic', price: { keys: 250_000_000 }, chainFee: { keys: 1_000_000 }, buyback: { keys: 213_000_000 } });
    expect((await cuzdan(B)).body).toMatchObject({ keysEarnable: true, balances: { keyUnits: 0 } });

    const once = await iz(B);
    const r = await ac(B, { openingId: 'keyspaket-ky2-0001', packId: 'scroll', currency: 'keys' });
    expect([r.status, r.body.code]).toEqual([409, 'INSUFFICIENT_KEYS']);
    expect(await iz(B)).toEqual(once);

    const kb = await keysAdimi(B);
    const o = await forgeOnizle(B, kb);
    expect(o.body.blocker).toBe('NO_KEYS');
    // Onay 290 (3b): mod adı Craft → Ranked (plan § 0.3 «Canlı dil»); cümlenin geri kalanı aynı.
    expect(o.body.blockerText.en).toMatch(/ KEYS are earned only from Ranked ranking at the daily cutoff; they can't be bought\.$/);
    expect(o.body.blockerText.tr).toMatch(/ KEYS yalnız Ranked sıralamasından, günlük kesimde kazanılır; satın alınamaz\.$/);
  });

  it('KY3 · yüklem doğru + yeterli KEYS: açılır, keyUnits düşer, ödül EARNED; 60 sn içinde %85 geri, GAMEPLAY', async () => {
    yuklem(true);
    await keysVer(C, 300_000_000n);
    const r = await ac(C, { openingId: 'keyspaket-ky3-0001', packId: 'cosmetic', currency: 'keys' });
    expect(r.status).toBe(201);
    expect(r.body.opening).toMatchObject({ currency: 'keys', price: 250_000_000, chainFee: 1_000_000, buybackAmount: 213_000_000 });
    expect(await keyUnits(C)).toBe(49_000_000n);
    const satir = await prisma.skPackOpening.findFirstOrThrow({ where: { userId: C, openingId: 'keyspaket-ky3-0001' } });
    expect((satir.rewardJson as { origin: string }).origin).toBe('EARNED');
    const acilis = await prisma.economyMutation.findFirstOrThrow({ where: { userId: C, kind: 'SK_PACK_OPEN', refId: 'keyspaket-ky3-0001' } });
    expect([acilis.source, acilis.deltaKeyUnits]).toEqual(['GAMEPLAY', -251_000_000n]);

    const g = await request(app).post('/sk/packs/keyspaket-ky3-0001/sell-back').set('Authorization', auth(C));
    expect(g.status).toBe(200);
    expect(g.body).toMatchObject({ refund: 213_000_000, currency: 'keys', balances: { keyUnits: 262_000_000 } });
    const iade = await prisma.economyMutation.findFirstOrThrow({ where: { userId: C, kind: 'SK_PACK_BUYBACK' } });
    expect([iade.source, iade.deltaKeyUnits]).toEqual(['GAMEPLAY', 213_000_000n]);
  });

  it('KY4 · yüklem sonradan kapanırsa: aynı openingId eski cevap, geri alım çalışır', async () => {
    const spy = yuklem(true);
    await keysVer(D, 200_000_000n);
    const r = await ac(D, { openingId: 'keyspaket-ky4-0001', packId: 'scroll', currency: 'keys' });
    expect(r.status).toBe(201);
    spy.mockResolvedValue(false);

    const tekrar = await ac(D, { openingId: 'keyspaket-ky4-0001', packId: 'scroll', currency: 'keys' });
    expect(tekrar.status).toBe(200);
    expect(tekrar.body.opening.id).toBe(r.body.opening.id);
    const yeni = await ac(D, { openingId: 'keyspaket-ky4-0002', packId: 'scroll', currency: 'keys' });
    expect([yeni.status, yeni.body.code]).toEqual([409, 'PACK_CURRENCY_CLOSED']);

    const g = await request(app).post('/sk/packs/keyspaket-ky4-0001/sell-back').set('Authorization', auth(D));
    expect(g.status).toBe(200);
    expect(g.body).toMatchObject({ refund: 127_000_000, currency: 'keys' });
    expect(await keyUnits(D)).toBe(49_000_000n + 127_000_000n);
  });
});
