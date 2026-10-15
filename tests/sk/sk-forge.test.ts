/**
 * QUANTUM REFORGE (SK motoru) — uçlar, GERÇEK veritabanında (M2 · S2-b, 2026-09-28)
 * `M2-MIMARI-NOTU.md` §4.2 · §7.2. Sözleşme iOS `SKOrsServisi` DTO'larıyla alan alan.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  F1 — Kapı: bayrak kapalı 404 · bağlanmamış hesap her uçta 409 ACCOUNT_REQUIRED ·
 *       bağlı hesap: kitin klavyesi + Master'ı, scroll 3/1, taahhüt hash'i; sır YOK.
 *  F2 — Önizleme: Master engeli (kod + EN/TR), Master'ın ilk adımı 10 gold · $100 ·
 *       %90, Boost %100, copy=0 MATERIAL_REQUIRED; yazma yok.
 *  F3 — Engel 409 / bakiye 402: hiçbir şey yazılmaz (gold, $, scroll, zar, defter, geçit).
 *  F4 — Vuruş (Boost): Master +1, scroll'lar düşer, gold −10, $ −100, tek SkRoll
 *       (refId = strikeId), tek geçit kaydı, seri (recordActivity EXECUTE).
 *       AYNI strikeId → aynı cevap, ikinci bedel yok; başka vuruşa aynı kimlik 409.
 *  F5 — Eşya YANMAZ: sunucu tohumu (test DB'den) ile sıradaki atış önceden
 *       hesaplanır; ≥ şans olana dek oyuncu tohumu değiştirilir → vuruş başarısız,
 *       eşya aynı, bedel + Copy Scroll gitti; < şans → başarı. Tahmin = sunucu bps.
 *  F6 — Rotasyon + `verifyRoll` GERÇEK defterde: 20. vuruş tohumu döndürür,
 *       cevapta serverSeed dolu; `/log`daki 20 satırın hepsi doğrulanır;
 *       MUTASYON bps±1 / başka nonce → false. Standard +10 + Standard Master →
 *       MASTER_TIER (S2-k: KEYS gerçek; KEYS yolu `sk-forge-keys.test.ts`).
 *  F7 — Yarış: aynı strikeId ×3 eşzamanlı → tek bedel, üç aynı cevap; farklı
 *       kimlikli iki vuruş → ardışık nonce, eşya +2.
 *  F8 — Defter keyset (sayfa sayfa, tekrar/eksik yok, X-Next-Cursor) · kit =
 *       CH `/refinement/scrolls` sayısı · client-seed 400 · trial klavye TRIAL.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI, SK_FORGE_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { rollBps, verifyRoll } from '../../src/features/sk-klavye/dice.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { getScrollInventory } from '../../src/features/refinement/refinement.service';
import { addUserItemByCode, consumeUserItemByCode } from '../../src/features/user/item/user.item.service';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const A = 'sk_forge_user_a_0000000000001';
const Z = 'sk_forge_user_z_0000000000001';
const R = 'sk_forge_user_r_0000000000001';
const Y = 'sk_forge_user_y_0000000000001';
const BAGSIZ = 'sk_forge_nolink_000000000001';
const epostaOf = (uid: string) => `${uid.replace(/_/g, '.')}@test.local`;
const auth = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;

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

/** Gerçek bağlama yolu: h.34 paketi ($10.000) + G4 kiti (gold 300 · 3 Copy/1 Boost · klavye · Master). */
async function bagla(uid: string) {
  const r = await request(app)
    .post('/sk/wallet/link')
    .set('Authorization', `Bearer ${createMockIdToken(uid, epostaOf(uid), true, 'apple.com')}`)
    .send({ provider: 'APPLE' });
  expect(r.status).toBe(201);
}

const ver = async (uid: string, itemCode: string, n: number) =>
  prisma.$transaction((tx) => addUserItemByCode(tx, uid, itemCode, n, 0, 'EARNED', 'UNKNOWN'));

async function durum(uid: string) {
  const esya = async (kod: string) =>
    (await prisma.userItem.findFirst({ where: { userId: uid, level: 0, item: { itemCode: kod } } }))?.quantity ?? 0;
  const mc = await prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } });
  // CH'nin günlük seri ödülü (recordActivity → STREAK_*; tek defter h.30) vuruşun
  // bedeli değildir: ayrı sayılır ki $ düşümü tam ölçülsün.
  const seri = await prisma.economyMutation.aggregate({
    where: { userId: uid, kind: { startsWith: 'STREAK_' } },
    _sum: { deltaP1x: true },
  });
  return {
    gold: await esya('GOLD'),
    copy: await esya('REFINEMENT_COPY_SCROLL'),
    boost: await esya('REFINEMENT_BOOST_SCROLL'),
    p1x: mc ? Number(mc.p1xBalance) - Number(seri._sum.deltaP1x ?? 0) : null,
    seriP1x: Number(seri._sum.deltaP1x ?? 0),
    roll: await prisma.skRoll.count({ where: { userId: uid } }),
    log: await prisma.skForgeLog.count({ where: { userId: uid } }),
    gecit: await prisma.economyMutation.count({ where: { userId: uid, kind: 'SK_FORGE_COST' } }),
    klavyeler: (await prisma.skKeyboard.findMany({ where: { userId: uid }, orderBy: { serial: 'asc' }, select: { tier: true, plus: true } }))
      .map((k) => `${k.tier}+${k.plus}`)
      .join(','),
  };
}

async function esyalarOf(uid: string) {
  const r = await request(app).get('/sk/forge/items').set('Authorization', auth(uid));
  expect(r.status).toBe(200);
  return r.body as {
    keyboards: Array<{ id: string; tier: string; plus: number }>;
    masters: Array<{ id: string; tier: string; plus: number }>;
    scrolls: { copy: number; boost: number };
    seed: { hash: string; nonceCount: number; rotateAt: number };
    clientSeed: string;
  };
}

let sayac = 0;
const yeniKimlik = () => `strike-${Date.now().toString(36)}-${(sayac++).toString(36).padStart(4, '0')}`;
const vurus = (uid: string, keyboardId: string, boost: boolean, strikeId = yeniKimlik(), copy = true) =>
  request(app).post('/sk/forge/strike').set('Authorization', auth(uid)).send({ strikeId, keyboardId, boost, copy });

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  for (const id of [A, Z, R, Y, BAGSIZ]) await kullanici(id);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_CUZDAN_BAYRAGI, true);
  for (const id of [A, Z, R, Y]) await bagla(id);
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('/sk/forge (Quantum Reforge, SK motoru)', () => {
  it('F1 · kapı: bayrak 404 · bağlanmamış 409 · bağlı hesap kit + taahhüt, sır yok', async () => {
    await bayrak(SK_FORGE_BAYRAGI, false);
    expect((await request(app).get('/sk/forge/items').set('Authorization', auth(A))).status).toBe(404);
    await bayrak(SK_FORGE_BAYRAGI, true);

    const uclar = [
      request(app).get('/sk/forge/items'),
      request(app).get('/sk/forge/preview/x'),
      request(app).post('/sk/forge/strike').send({ strikeId: 'strike-0000-bagsiz', keyboardId: 'x', boost: false, copy: true }),
      request(app).get('/sk/forge/log'),
      request(app).get('/sk/forge/seeds'),
      request(app).post('/sk/forge/client-seed').send({ clientSeed: '0a1b2c3d' }),
      request(app).get('/sk/forge/kit'),
    ];
    for (const u of uclar) {
      const r = await u.set('Authorization', auth(BAGSIZ));
      expect([r.status, r.body.code]).toEqual([409, 'ACCOUNT_REQUIRED']);
    }
    expect(await prisma.skSeed.count({ where: { userId: BAGSIZ } })).toBe(0);

    const e = await esyalarOf(A);
    expect(e.keyboards.map((k) => `${k.tier}+${k.plus}`)).toEqual(['standard+0']);
    expect(e.masters.map((k) => `${k.tier}+${k.plus}`)).toEqual(['standard+0']);
    expect(e.scrolls).toEqual({ copy: 3, boost: 1 });
    expect(e.seed.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(e.seed).toMatchObject({ nonceCount: 0, rotateAt: 20 });
    expect(e.clientSeed).toMatch(/^[0-9a-f]{16}$/);
    const acik = await prisma.skSeed.findFirstOrThrow({ where: { userId: A, revealedAt: null } });
    expect(JSON.stringify(e)).not.toContain(acik.serverSeed);
    expect(JSON.stringify(e)).not.toContain('serverSeed');
  });

  it('F2 · önizleme: Master engeli EN/TR, Master adımı 10 gold · $100 · %90, Boost %100, copy=0', async () => {
    const e = await esyalarOf(A);
    const k = await request(app).get(`/sk/forge/preview/${e.keyboards[0].id}?boost=0&copy=1`).set('Authorization', auth(A));
    expect(k.status).toBe(200);
    expect(k.body).toMatchObject({
      step: { type: 'level', from: { tier: 'standard', plus: 0 }, to: { tier: 'standard', plus: 1 }, index: 0 },
      cost: { gold: 10, usd: 10_000, keys: 0 },
      chanceBps: 9_000,
      blocker: 'MASTER_LEVEL',
      masterOk: false,
    });
    expect(k.body.blockerText.en).toContain('Reforge the Master first');
    expect(k.body.blockerText.tr).toContain("Önce Master'ı reforge et");

    const m = await request(app).get(`/sk/forge/preview/${e.masters[0].id}`).set('Authorization', auth(A));
    expect(m.body).toMatchObject({ blocker: null, blockerText: null, masterOk: true, chanceBps: 9_000, cost: { gold: 10, usd: 10_000, keys: 0 } });
    const b = await request(app).get(`/sk/forge/preview/${e.masters[0].id}?boost=1`).set('Authorization', auth(A));
    expect(b.body.chanceBps).toBe(10_000);
    const c = await request(app).get(`/sk/forge/preview/${e.masters[0].id}?copy=0`).set('Authorization', auth(A));
    expect(c.body.blocker).toBe('MATERIAL_REQUIRED');
    expect((await request(app).get('/sk/forge/preview/yok-boyle-bir-sey').set('Authorization', auth(A))).body.code).toBe('KEYBOARD_NOT_FOUND');
  });

  it('F3 · engel 409 ve bakiye 402: hiçbir şey yazılmaz', async () => {
    const e = await esyalarOf(A);
    const once = await durum(A);
    const r = await vurus(A, e.keyboards[0].id, false);
    expect([r.status, r.body.code]).toEqual([409, 'MASTER_LEVEL']);
    // Hata gövdesi {status, message, code}: message = EN satırı; TR önizlemede (F2).
    expect(r.body.message).toBe('Your Master is at level 0. Reforge the Master first: no item goes above its level, so strike the Master, then the item.');
    const m = await vurus(A, e.masters[0].id, false, yeniKimlik(), false);
    expect([m.status, m.body.code]).toEqual([409, 'MATERIAL_REQUIRED']);
    expect(await durum(A)).toEqual(once);
    // p1x: MemoryCore'un açılış 3.000'i + h.34 paketi 1.000.000.
    expect(once).toMatchObject({ gold: 300, copy: 3, boost: 1, p1x: 1_003_000, seriP1x: 0, roll: 0, log: 0, gecit: 0 });

    // Bakiye: Y'nin gold'u 5'e iner → 402 NO_GOLD, yine hiçbir şey yazılmaz.
    await prisma.$transaction((tx) => consumeUserItemByCode(tx, Y, 'GOLD', 295));
    const ey = await esyalarOf(Y);
    const yOnce = await durum(Y);
    const g = await vurus(Y, ey.masters[0].id, true);
    expect([g.status, g.body.code]).toEqual([402, 'NO_GOLD']);
    expect(g.body.message).toBe('This step needs 10 gold.');
    expect(await durum(Y)).toEqual(yOnce);
  });

  it('F4 · Boost ile Master +1; aynı strikeId aynı cevap, ikinci bedel yok; başka vuruşa aynı kimlik 409', async () => {
    const e = await esyalarOf(A);
    const kimlik = yeniKimlik();
    const r = await vurus(A, e.masters[0].id, true, kimlik);
    expect(r.status).toBe(201);
    expect(r.body.success).toBe(true);
    expect(r.body.item).toMatchObject({ id: e.masters[0].id, kind: 'MASTER', tier: 'standard', plus: 1 });
    expect(r.body.item.name).toBe('Quantum Reforge Master Standard +1');
    expect(r.body.roll).toMatchObject({ nonce: 0, clientSeed: e.clientSeed, seedHash: e.seed.hash, serverSeed: null });
    expect(r.body.log).toMatchObject({
      id: kimlik,
      keyboardId: e.masters[0].id,
      kind: 'MASTER',
      fromTier: 'standard', fromPlus: 0, toTier: 'standard', toPlus: 1,
      boost: true, copy: true, cost: { gold: 10, usd: 10_000, keys: 0 }, chanceBps: 10_000, success: true,
    });
    expect(r.body.seed).toEqual({ hash: e.seed.hash, rotated: false });
    expect(r.body.streak.currentStreak).toBeGreaterThanOrEqual(1);
    const ump = await prisma.userMissionProgress.findUnique({ where: { userId: A } });
    expect(ump?.currentStreak).toBe(r.body.streak.currentStreak);

    const sonra = await durum(A);
    expect(sonra).toMatchObject({ gold: 290, copy: 2, boost: 0, p1x: 1_003_000 - 10_000, roll: 1, log: 1, gecit: 1, klavyeler: 'STANDARD+0,STANDARD+1' });
    expect(sonra.seriP1x).toBeGreaterThan(0); // CH seri kapısı gerçekten işledi
    const roll = await prisma.skRoll.findFirstOrThrow({ where: { userId: A } });
    expect(roll).toMatchObject({ purpose: 'FORGE', refId: kimlik, nonce: 0, bps: r.body.roll.bps });
    const gecit = await prisma.economyMutation.findFirstOrThrow({ where: { userId: A, kind: 'SK_FORGE_COST' } });
    expect(gecit).toMatchObject({ idempotencyKey: `sk-forge:${A}:${kimlik}`, refId: kimlik, source: 'GAMEPLAY' });
    expect(Number(gecit.deltaP1x)).toBe(-10_000);

    const tekrar = await vurus(A, e.masters[0].id, true, kimlik);
    expect(tekrar.status).toBe(200);
    expect(tekrar.body).toEqual(r.body);
    expect(await durum(A)).toEqual(sonra);

    const baska = await vurus(A, e.keyboards[0].id, true, kimlik);
    expect([baska.status, baska.body.code]).toEqual([409, 'STRIKE_ID_REUSED']);
    expect(await durum(A)).toEqual(sonra);

    // Master +1 → klavyenin ilk adımı artık açık.
    const k = await request(app).get(`/sk/forge/preview/${e.keyboards[0].id}`).set('Authorization', auth(A));
    expect(k.body.blocker).toBeNull();
  });

  it('F5 · eşya YANMAZ: önceden hesaplanan başarısız atış, sonra başarılı atış; tahmin = sunucu', async () => {
    await ver(Z, 'REFINEMENT_COPY_SCROLL', 10);
    const e = await esyalarOf(Z);
    const master = e.masters[0].id;
    // Önce Boost ile +1: başarısızlığın eşyayı +0'a düşürmediği de ölçülsün.
    expect((await vurus(Z, master, true)).body.item.plus).toBe(1);

    // Oyuncu tohumunu değiştirerek (sunucu tohumu her seferinde döner) sıradaki
    // atışı ≥ %90 olan bir tohum bul. Sır yalnız TEST tarafında okunur.
    async function sonrakiAtis(): Promise<number> {
      const s = await prisma.skSeed.findFirstOrThrow({ where: { userId: Z, revealedAt: null } });
      const w = await prisma.skWallet.findUniqueOrThrow({ where: { userId: Z } });
      return rollBps(s.serverSeed, w.clientSeed!, s.nonceCount);
    }
    async function tohumBul(kosul: (bps: number) => boolean): Promise<number> {
      for (let i = 0; i < 300; i++) {
        const bps = await sonrakiAtis();
        if (kosul(bps)) return bps;
        const hex = (i + 1).toString(16).padStart(8, '0') + 'ab';
        const r = await request(app).post('/sk/forge/client-seed').set('Authorization', auth(Z)).send({ clientSeed: hex });
        expect(r.status).toBe(200);
      }
      throw new Error('uygun tohum bulunamadı');
    }

    const kotu = await tohumBul((b) => b >= 9_000);
    const once = await durum(Z);
    const f = await vurus(Z, master, false);
    expect(f.status).toBe(201);
    expect(f.body.success).toBe(false);
    expect(f.body.roll.bps).toBe(kotu);
    expect(f.body.item).toMatchObject({ id: master, tier: 'standard', plus: 1 });
    expect(f.body.log).toMatchObject({ success: false, chanceBps: 9_000, fromPlus: 1, toPlus: 2 });
    const sonra = await durum(Z);
    expect(sonra).toMatchObject({
      gold: once.gold - 10, copy: once.copy - 1, boost: once.boost, p1x: once.p1x! - 10_000,
      roll: once.roll + 1, log: 2, gecit: 2, klavyeler: once.klavyeler,
    });
    expect(await prisma.skKeyboard.count({ where: { userId: Z } })).toBe(2);

    const iyi = await tohumBul((b) => b < 9_000);
    const s = await vurus(Z, master, false);
    expect(s.body).toMatchObject({ success: true, roll: { bps: iyi }, item: { plus: 2 } });
  }, 60_000);

  it('F6 · 20. vuruşta tohum döner; verifyRoll GERÇEK defterde; Standard +10 → MASTER_TIER', async () => {
    await ver(R, 'REFINEMENT_COPY_SCROLL', 30);
    await ver(R, 'REFINEMENT_BOOST_SCROLL', 30);
    await ver(R, 'GOLD', 2_000);
    const e = await esyalarOf(R);
    const ilkHash = e.seed.hash;
    const cevaplar: Array<{ roll: { nonce: number; serverSeed: string | null }; seed: { hash: string; rotated: boolean } }> = [];
    for (const id of [e.masters[0].id, e.keyboards[0].id]) {
      for (let i = 0; i < 10; i++) {
        const r = await vurus(R, id, true);
        expect([r.status, r.body.success]).toEqual([201, true]);
        cevaplar.push(r.body);
      }
    }
    expect(cevaplar.map((c) => c.roll.nonce)).toEqual([...Array(20).keys()]);
    expect(cevaplar.slice(0, 19).every((c) => c.roll.serverSeed === null && !c.seed.rotated)).toBe(true);
    const son = cevaplar[19];
    expect(son.seed.rotated).toBe(true);
    expect(son.seed.hash).not.toBe(ilkHash);
    expect(son.roll.serverSeed).toMatch(/^[0-9a-f]{32}$/);
    expect(await durum(R)).toMatchObject({ klavyeler: 'STANDARD+10,STANDARD+10', log: 20, gecit: 20 });

    const seeds = await request(app).get('/sk/forge/seeds').set('Authorization', auth(R));
    expect(seeds.body.revealed).toHaveLength(1);
    expect(seeds.body.revealed[0]).toMatchObject({ hash: ilkHash, nonceCount: 20 });
    expect(seeds.body.active.hash).toBe(son.seed.hash);

    const log = await request(app).get('/sk/forge/log?limit=60').set('Authorization', auth(R));
    expect(log.body).toHaveLength(20);
    for (const l of log.body) {
      const g = { serverSeed: l.roll.serverSeed, hash: l.roll.seedHash, clientSeed: l.roll.clientSeed, nonce: l.roll.nonce, bps: l.roll.bps };
      expect(g.serverSeed).toBe(seeds.body.revealed[0].serverSeed);
      expect(verifyRoll(g)).toBe(true);
      // MUTASYON: sonuç ya da nonce oynatılırsa doğrulama düşer.
      expect(verifyRoll({ ...g, bps: (g.bps + 1) % 10_000 })).toBe(false);
      expect(verifyRoll({ ...g, nonce: g.nonce + 1 })).toBe(false);
    }

    const once = await durum(R);
    // S2-k: KEYS artık gerçek bakiye — engel sırası prototipe döndü; Paragon
    // dönüşümü önce Paragon Master ister (KEYS yolu `sk-forge-keys.test.ts`).
    const k = await vurus(R, e.keyboards[0].id, true);
    expect([k.status, k.body.code]).toEqual([409, 'MASTER_TIER']);
    expect(k.body.message).toBe('A Paragon keyboard needs a Paragon Master first.');
    expect(await durum(R)).toEqual(once);
  }, 60_000);

  it('F7 · yarış: aynı strikeId ×3 tek bedel; iki farklı vuruş ardışık nonce', async () => {
    await ver(Y, 'REFINEMENT_COPY_SCROLL', 10);
    await ver(Y, 'REFINEMENT_BOOST_SCROLL', 10);
    await ver(Y, 'GOLD', 500);
    const e = await esyalarOf(Y);
    const once = await durum(Y);
    const kimlik = yeniKimlik();
    const ucu = await Promise.all([1, 2, 3].map(() => vurus(Y, e.masters[0].id, true, kimlik)));
    expect(ucu.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(ucu[1].body.log).toEqual(ucu[0].body.log);
    expect(ucu[2].body.roll).toEqual(ucu[0].body.roll);
    const bir = await durum(Y);
    expect(bir).toMatchObject({ gold: once.gold - 10, copy: once.copy - 1, boost: once.boost - 1, roll: once.roll + 1, gecit: 1 });

    const iki = await Promise.all([vurus(Y, e.masters[0].id, true), vurus(Y, e.masters[0].id, true)]);
    expect(iki.map((r) => r.status)).toEqual([201, 201]);
    expect(iki.map((r) => r.body.roll.nonce).sort()).toEqual([bir.roll, bir.roll + 1]);
    expect(iki.map((r) => r.body.item.plus).sort()).toEqual([2, 3]);
    expect(await durum(Y)).toMatchObject({ gecit: 3, klavyeler: 'STANDARD+0,STANDARD+3' });
  }, 30_000);

  it('F8 · defter keyset · kit = CH scroll sayısı · client-seed 400 · trial klavye TRIAL', async () => {
    const sayfalar: string[][] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 10; i++) {
      const r = await request(app)
        .get(`/sk/forge/log?limit=6${cursor ? `&cursor=${cursor}` : ''}`)
        .set('Authorization', auth(R));
      expect(r.status).toBe(200);
      sayfalar.push(r.body.map((l: { id: string }) => l.id));
      cursor = r.headers['x-next-cursor'];
      if (!cursor) break;
    }
    expect(sayfalar.map((s) => s.length)).toEqual([6, 6, 6, 2]);
    const hepsi = sayfalar.flat();
    expect(new Set(hepsi).size).toBe(20);
    const db = await prisma.skForgeLog.findMany({ where: { userId: R }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { strikeId: true } });
    expect(hepsi).toEqual(db.map((d) => d.strikeId));
    expect((await request(app).get('/sk/forge/log?cursor=strike-yok-0000').set('Authorization', auth(R))).body.code).toBe('INVALID_CURSOR');

    for (const uid of [A, R, Y]) {
      const k = await request(app).get('/sk/forge/kit').set('Authorization', auth(uid));
      const ch = await getScrollInventory(uid);
      expect(k.body).toEqual({ copy: ch.copyScrolls, boost: ch.boostScrolls });
    }

    const bad = await request(app).post('/sk/forge/client-seed').set('Authorization', auth(A)).send({ clientSeed: 'xyz' });
    expect(bad.status).toBe(400);

    const trial = await prisma.$transaction((tx) =>
      klavyeYarat(tx, A, {
        kind: 'KEYBOARD', tier: 'paragon', plus: 30, trialEndsAt: new Date(Date.now() + 60_000),
        origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'test trial',
      }),
    );
    const once = await durum(A);
    const t = await vurus(A, trial.id, false);
    expect([t.status, t.body.code]).toEqual([409, 'TRIAL']);
    expect(await durum(A)).toEqual(once);
  });
});
