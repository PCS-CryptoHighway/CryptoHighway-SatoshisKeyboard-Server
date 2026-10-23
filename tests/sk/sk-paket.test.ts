/**
 * `/sk/packs` — açık oranlı paketler, entegrasyon (M2 · S2-c, `M2-MIMARI-NOTU.md` §4.3 · §7 madde 2)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1 — KAPALI DOĞAR: bayrak kapalı 404, açık 200; liste oranları 10 000,
 *       H2O centi, KEYS keyUnits (S2-k; KEYS açılışı `sk-forge-keys.test.ts`).
 *  K2 — Bağlı hesap şartı: hesap yok · misafir · cüzdanı bağlanmamış → 409
 *       ACCOUNT_REQUIRED, hiçbir şey yazılmaz.
 *  K3 — Açılış (gold · Scroll): bakiye fiyat+ücret kadar düşer, ödül tek
 *       envantere EARNED/PURCHASED_GOLD girer, gerçek SkRoll (PACK) satırı,
 *       oran satırı zarın bps'inden, seri İŞLENMEZ (KARAR 129 b: paket satın
 *       almadır), gövde §4.3.
 *  K4 — İdempotent: aynı openingId → 200 + AYNI açılış, ikinci ücret yok;
 *       eşzamanlı iki istek → tek açılış, tek ücret.
 *  K5 — Bakiye yetmez → 409 INSUFFICIENT_H2O / _GOLD; açılış, zar, geçit
 *       kaydı YOK (transaction geri sarılır).
 *  K6 — Geri alım yalnız SON açılışta: eskisi 409 BUYBACK_CLOSED; sonuncusu
 *       200 (%85, ödül geri alınır); ikinci kez 409.
 *  K7 — Pencere: 60 sn içinde açık, sonra 409 (saat enjekte).
 *  K8 — Ödül harcandıysa (scroll kullanıldı) 409, iade YOK.
 *  K9 — H2O · Cosmetic: centi düşer, kozmetik örnek satırı (level = seri,
 *       cosmeticVariant = kozmetik) + ikinci zar; geri alım 3 825 centi,
 *       kozmetik envanterden düşer.
 *  K10 — `verifyRoll` GERÇEK kayıtta: tohum açığa çıkınca her paket atışı
 *        doğrulanır ve açılışın oran satırı / kozmetiği o bps'ten türer;
 *        bps ±1 → false.
 *  K11 — Köken kafesi: H2O yığını PURCHASE ise ödül PURCHASE doğar.
 *  K12 — Defter: yeniden eskiye, keyset cursor, eski açılışın
 *        `buybackUntil`i bir sonraki açılış anında kapanır.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { verifyRoll } from '../../src/features/sk-klavye/dice.rules';
import { PACK_BY_ID, pickCosmetic, pickOdds } from '../../src/features/sk-klavye/packs.rules';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { paketAc, paketGeriSat } from '../../src/features/sk-paket/paket.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_PAKET_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { istemciTohumunuDegistir } from '../../src/features/sk-zar/zar.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const BAGLI = 'sk_paket_bagli_0000000000001';
const IKINCI = 'sk_paket_ikinci_000000000001';
const MISAFIR = 'sk_paket_misafir_00000000001';
const BAGSIZ = 'sk_paket_bagsiz_000000000001';
const HESAPSIZ = 'sk_paket_hesapsiz_0000000001';
const KOKEN = 'sk_paket_koken_0000000000001';

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const token = (uid: string) => `Bearer ${createMockIdToken(uid, `${uid}@test.local`, true)}`;

async function kullanici(id: string, o: { guest?: boolean; bagli?: boolean } = {}) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: `${id}@test.local`,
      identities: { email: [`${id}@test.local`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      isGuest: o.guest ?? false,
      status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
  await createMemoryCore(id);
  if (o.bagli !== false) {
    await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date() } });
  }
}

async function ver(uid: string, kod: string, miktar: number, origin: 'EARNED' | 'PURCHASE' = 'EARNED') {
  await prisma.$transaction((tx) => addUserItemByCode(tx, uid, kod, miktar, 0, origin, 'UNKNOWN'));
}

async function miktar(uid: string, kod: string, level = 0): Promise<number> {
  const s = await prisma.userItem.findFirst({ where: { userId: uid, level, item: { itemCode: kod } } });
  return s?.quantity ?? 0;
}

const ac = (uid: string, openingId: string, packId = 'scroll', currency = 'gold') =>
  request(app).post('/sk/packs/open').set('Authorization', token(uid)).send({ openingId, packId, currency });
const geriSat = (uid: string, openingId: string) =>
  request(app).post(`/sk/packs/${openingId}/sell-back`).set('Authorization', token(uid));

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  // sk-cuzdan.test ile aynı taban: GOLD · REFINEMENT_* · SK eşyaları (sk-items.seed kanonik hattan)
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await kullanici(BAGLI);
  await kullanici(IKINCI);
  await kullanici(KOKEN);
  await kullanici(MISAFIR, { guest: true, bagli: false });
  await kullanici(BAGSIZ, { bagli: false });
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('/sk/packs', () => {
  it('K1 · kapalı doğar; açıkken liste oranlı, centi; KEYS sütunu kazanılamazken yok (KARAR 55)', async () => {
    await bayrak(SK_PAKET_BAYRAGI, false);
    expect((await request(app).get('/sk/packs').set('Authorization', token(BAGLI))).status).toBe(404);
    expect((await ac(BAGLI, 'kapali-000001')).status).toBe(404);

    await bayrak(SK_PAKET_BAYRAGI, true);
    const r = await request(app).get('/sk/packs').set('Authorization', token(BAGLI));
    expect(r.status).toBe(200);
    expect(Array.isArray(r.body)).toBe(true);
    expect(r.body.map((p: { id: string }) => p.id)).toEqual(['scroll', 'cosmetic']);
    for (const p of r.body) {
      expect(p.odds.reduce((n: number, o: { weightBps: number }) => n + o.weightBps, 0)).toBe(10_000);
      // S2-k üçüncü sütun (keyUnits) yalnız KEYS kazanılabilirken (KARAR 55; sk-keys-paket testi açık hâli ölçer).
      // Bu dosya hiçbir KEYS kulvarı takmaz → sütun yok.
      expect(Object.keys(p.price).sort()).toEqual(['gold', 'h2o']);
    }
    expect(r.body[0].price).toEqual({ gold: 120, h2o: 3_000 });
    expect(r.body[0].chainFee).toEqual({ gold: 1, h2o: 20 });
    expect(r.body[0].buyback).toEqual({ gold: 102, h2o: 2_550 });
  });

  it('K2 · bağlı hesap şartı: 409 ACCOUNT_REQUIRED, yazım yok', async () => {
    for (const uid of [HESAPSIZ, MISAFIR, BAGSIZ]) {
      const r = await ac(uid, `hesap-${uid.slice(9, 16)}`);
      expect(r.status).toBe(409);
      expect(r.body.code ?? r.body.errorCode ?? JSON.stringify(r.body)).toContain('ACCOUNT_REQUIRED');
    }
    expect(await prisma.skPackOpening.count()).toBe(0);
    expect(await prisma.skRoll.count()).toBe(0);
  });

  it('K3 · gold Scroll açılışı: bedel düşer, ödül envantere, gerçek zar, seri işlenmez', async () => {
    await ver(BAGLI, 'GOLD', 1_000);
    const copy0 = await miktar(BAGLI, 'REFINEMENT_COPY_SCROLL');
    const boost0 = await miktar(BAGLI, 'REFINEMENT_BOOST_SCROLL');

    const r = await ac(BAGLI, 'acilis-k3-0001');
    expect(r.status).toBe(201);
    const o = r.body.opening;
    expect(o).toMatchObject({ id: 'acilis-k3-0001', packId: 'scroll', currency: 'gold', price: 120, chainFee: 1, buybackAmount: 102, soldBackAt: null });
    expect(r.body.balances).toEqual({ usdCents: expect.any(Number), gold: 1_000 - 121, h2oCenti: 0, keyUnits: 0 }); // S2-e': KEYS aynı kaynaktan · S2-k: + KEYS
    expect(await miktar(BAGLI, 'GOLD')).toBe(879);

    const satir = pickOdds(PACK_BY_ID.scroll, o.roll.bps);
    expect(o.oddsId).toBe(satir.id);
    expect(o.rarity).toBe(satir.rarity);
    expect(o.reward).toEqual({ type: 'scrolls', ...(satir.reward as object) });
    expect(o.roll.serverSeed).toBeNull(); // açık tohumun sırrı sızmaz
    expect(o.cosmeticRoll).toBeNull();
    expect(new Date(o.buybackUntil).getTime() - new Date(o.createdAt).getTime()).toBe(60_000);

    expect(await miktar(BAGLI, 'REFINEMENT_COPY_SCROLL')).toBe(copy0 + o.reward.copy);
    expect(await miktar(BAGLI, 'REFINEMENT_BOOST_SCROLL')).toBe(boost0 + o.reward.boost);
    const kod = o.reward.copy > 0 ? 'REFINEMENT_COPY_SCROLL' : 'REFINEMENT_BOOST_SCROLL';
    const esya = await prisma.userItem.findFirstOrThrow({ where: { userId: BAGLI, level: 0, item: { itemCode: kod } } });
    expect(esya.origin).toBe('EARNED');
    expect(esya.acquisition).toBe('PURCHASED_GOLD');

    const roll = await prisma.skRoll.findFirstOrThrow({ where: { userId: BAGLI, refId: 'acilis-k3-0001' } });
    expect(roll.purpose).toBe('PACK');
    expect(roll.bps).toBe(o.roll.bps);
    const kayit = await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-pack:${BAGLI}:acilis-k3-0001` } });
    expect(kayit.kind).toBe('SK_PACK_OPEN');
    // KARAR 129 (b): paket satın almadır — seri, zincir ve günün ilk eylem P1X'i işlenmez.
    const ilerleme = await prisma.userMissionProgress.findUnique({ where: { userId: BAGLI } });
    expect(ilerleme?.currentStreak ?? 0).toBe(0);
    expect(ilerleme?.totalExecutions ?? 0).toBe(0);
  });

  it('K4 · idempotent: aynı openingId aynı cevap; eşzamanlı ikisi tek ücret', async () => {
    const gold0 = await miktar(BAGLI, 'GOLD');
    const r = await ac(BAGLI, 'acilis-k3-0001');
    expect(r.status).toBe(200);
    expect(r.body.opening.id).toBe('acilis-k3-0001');
    expect(await miktar(BAGLI, 'GOLD')).toBe(gold0);
    expect(await prisma.skPackOpening.count({ where: { userId: BAGLI } })).toBe(1);

    const [a, b] = await Promise.all([ac(BAGLI, 'acilis-k4-yaris'), ac(BAGLI, 'acilis-k4-yaris')]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.opening.roll).toEqual(b.body.opening.roll);
    expect(await miktar(BAGLI, 'GOLD')).toBe(gold0 - 121);
    expect(await prisma.skPackOpening.count({ where: { userId: BAGLI, openingId: 'acilis-k4-yaris' } })).toBe(1);
    expect(await prisma.skRoll.count({ where: { userId: BAGLI, refId: 'acilis-k4-yaris' } })).toBe(1);
  });

  it('K5 · bakiye yetmez → 409, hiçbir şey yazılmaz', async () => {
    const once = { acilis: await prisma.skPackOpening.count(), zar: await prisma.skRoll.count(), kayit: await prisma.economyMutation.count() };
    const h = await ac(IKINCI, 'acilis-k5-h2o0', 'scroll', 'h2o');
    expect(h.status).toBe(409);
    expect(JSON.stringify(h.body)).toContain('INSUFFICIENT_H2O');
    await ver(IKINCI, 'GOLD', 120); // fiyat var, zincir ücreti yok
    const g = await ac(IKINCI, 'acilis-k5-gold', 'scroll', 'GOLD'); // büyük harf de kabul
    expect(g.status).toBe(409);
    expect(JSON.stringify(g.body)).toContain('INSUFFICIENT_GOLD');
    expect(await miktar(IKINCI, 'GOLD')).toBe(120);
    expect({ acilis: await prisma.skPackOpening.count(), zar: await prisma.skRoll.count(), kayit: await prisma.economyMutation.count() }).toEqual(once);
  });

  it('K6 · geri alım yalnız son açılışta, bir kez; %85 ve ödül geri alınır', async () => {
    const eski = await geriSat(BAGLI, 'acilis-k3-0001'); // K4'ten sonra son değil
    expect(eski.status).toBe(409);
    expect(JSON.stringify(eski.body)).toContain('BUYBACK_CLOSED');

    const son = await prisma.skPackOpening.findFirstOrThrow({ where: { userId: BAGLI, openingId: 'acilis-k4-yaris' } });
    const odul = son.rewardJson as { copy: number; boost: number };
    const gold0 = await miktar(BAGLI, 'GOLD');
    const copy0 = await miktar(BAGLI, 'REFINEMENT_COPY_SCROLL');
    const boost0 = await miktar(BAGLI, 'REFINEMENT_BOOST_SCROLL');
    const r = await geriSat(BAGLI, 'acilis-k4-yaris');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ refund: 102, currency: 'gold', balances: expect.objectContaining({ gold: gold0 + 102 }) });
    expect(await miktar(BAGLI, 'REFINEMENT_COPY_SCROLL')).toBe(copy0 - odul.copy);
    expect(await miktar(BAGLI, 'REFINEMENT_BOOST_SCROLL')).toBe(boost0 - odul.boost);
    const kayit = await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-pack-buyback:${BAGLI}:acilis-k4-yaris` } });
    expect(kayit.kind).toBe('SK_PACK_BUYBACK');
    expect(kayit.deltaGold).toBe(102);

    const iki = await geriSat(BAGLI, 'acilis-k4-yaris');
    expect(iki.status).toBe(409);
    expect(await miktar(BAGLI, 'GOLD')).toBe(gold0 + 102);
    expect((await geriSat(BAGLI, 'olmayan-acilis')).status).toBe(404);
  });

  it('K7 · pencere 60 sn: içinde açık, dışında kapalı', async () => {
    await ver(IKINCI, 'GOLD', 1_000);
    const t0 = new Date('2031-01-01T00:00:00Z');
    await paketAc(IKINCI, { openingId: 'acilis-k7-0001', packId: 'scroll', currency: 'gold' }, t0);
    await expect(paketGeriSat(IKINCI, 'acilis-k7-0001', new Date(t0.getTime() + 60_000))).rejects.toMatchObject({ code: 'BUYBACK_CLOSED' });
    await paketAc(IKINCI, { openingId: 'acilis-k7-0002', packId: 'scroll', currency: 'gold' }, new Date(t0.getTime() + 120_000));
    const r = await paketGeriSat(IKINCI, 'acilis-k7-0002', new Date(t0.getTime() + 120_000 + 59_999));
    expect(r.refund).toBe(102);
  });

  it('K8 · ödül harcandıysa geri alım kapalı, iade yok', async () => {
    const t = new Date('2031-02-01T00:00:00Z');
    const { opening } = await paketAc(IKINCI, { openingId: 'acilis-k8-0001', packId: 'scroll', currency: 'gold' }, t);
    const kod = opening.reward.type === 'scrolls' && opening.reward.copy > 0 ? 'REFINEMENT_COPY_SCROLL' : 'REFINEMENT_BOOST_SCROLL';
    const sahip = await miktar(IKINCI, kod);
    await prisma.userItem.updateMany({ where: { userId: IKINCI, level: 0, item: { itemCode: kod } }, data: { quantity: 0 } }); // forge'da harcandı
    const gold0 = await miktar(IKINCI, 'GOLD');
    await expect(paketGeriSat(IKINCI, 'acilis-k8-0001', new Date(t.getTime() + 1_000))).rejects.toMatchObject({ code: 'BUYBACK_CLOSED' });
    expect(await miktar(IKINCI, 'GOLD')).toBe(gold0);
    expect((await prisma.skPackOpening.findFirstOrThrow({ where: { openingId: 'acilis-k8-0001' } })).soldBackAt).toBeNull();
    expect(sahip).toBeGreaterThan(0);
  });

  it('K9 · H2O Cosmetic: centi düşer, kozmetik örnek satırı, geri alım 3 825 centi', async () => {
    await ver(BAGLI, 'H2O', 5_000);
    const r = await ac(BAGLI, 'acilis-k9-kozm', 'cosmetic', 'h2o');
    expect(r.status).toBe(201);
    const o = r.body.opening;
    expect(o).toMatchObject({ currency: 'h2o', price: 4_500, chainFee: 20, buybackAmount: 3_825 });
    expect(r.body.balances.h2oCenti).toBe(5_000 - 4_520);
    expect(o.reward.type).toBe('cosmetic');
    expect(o.cosmeticRoll).not.toBeNull();
    const satir = pickOdds(PACK_BY_ID.cosmetic, o.roll.bps);
    expect(o.rarity).toBe(satir.rarity);
    const def = pickCosmetic(satir.rarity, o.cosmeticRoll.bps);
    expect(o.reward).toMatchObject({ cosmeticId: def.id, name: def.name, kind: def.kind, rarity: def.rarity, season: 1 });
    const esya = await prisma.userItem.findFirstOrThrow({ where: { userId: BAGLI, level: o.reward.serial, item: { itemCode: 'SK_COSMETIC' } } });
    expect(esya.quantity).toBe(1);
    expect(esya.cosmeticVariant).toBe(def.id);

    const g = await geriSat(BAGLI, 'acilis-k9-kozm');
    expect(g.status).toBe(200);
    expect(g.body).toMatchObject({ refund: 3_825, currency: 'h2o' });
    expect(g.body.balances.h2oCenti).toBe(480 + 3_825);
    expect(await miktar(BAGLI, 'SK_COSMETIC', o.reward.serial)).toBe(0);
  });

  it('K10 · verifyRoll gerçek kayıtta: açılışlar zardan türer; bps ±1 false', async () => {
    await istemciTohumunuDegistir(BAGLI, 'abcdef0123456789'); // açık tohum açığa çıkar
    const acilislar = await prisma.skPackOpening.findMany({
      where: { userId: BAGLI },
      include: { roll: { include: { seed: true } }, cosmeticRoll: { include: { seed: true } } },
    });
    expect(acilislar.length).toBeGreaterThanOrEqual(3);
    for (const a of acilislar) {
      for (const r of [a.roll, a.cosmeticRoll]) {
        if (!r) continue;
        expect(r.seed.revealedAt).not.toBeNull();
        const k = { serverSeed: r.seed.serverSeed, hash: r.seed.hash, clientSeed: r.clientSeed, nonce: r.nonce, bps: r.bps };
        expect(verifyRoll(k)).toBe(true);
        expect(verifyRoll({ ...k, bps: (k.bps + 1) % 10_000 })).toBe(false);
      }
      const pack = PACK_BY_ID[a.packId === 'SCROLL' ? 'scroll' : 'cosmetic'];
      expect(pickOdds(pack, a.roll.bps).id).toBe(a.oddsRowId);
    }
    const defter = await request(app).get('/sk/packs/openings').set('Authorization', token(BAGLI));
    expect(defter.body.every((o: { roll: { serverSeed: string | null } }) => typeof o.roll.serverSeed === 'string')).toBe(true);
  });

  it('K11 · köken kafesi: PURCHASE kökenli H2O ile açılan ödül PURCHASE doğar', async () => {
    await ver(KOKEN, 'H2O', 3_020, 'PURCHASE');
    const r = await ac(KOKEN, 'acilis-k11-001', 'scroll', 'h2o');
    expect(r.status).toBe(201);
    const kod = r.body.opening.reward.copy > 0 ? 'REFINEMENT_COPY_SCROLL' : 'REFINEMENT_BOOST_SCROLL';
    const esya = await prisma.userItem.findFirstOrThrow({ where: { userId: KOKEN, level: 0, item: { itemCode: kod } } });
    expect(esya.origin).toBe('PURCHASE');
    expect(r.body.balances.h2oCenti).toBe(0);
  });

  it('K12 · defter: yeniden eskiye, keyset, eski açılışın penceresi sonrakiyle kapanır', async () => {
    const tum = await request(app).get('/sk/packs/openings').set('Authorization', token(IKINCI));
    expect(tum.status).toBe(200);
    const ids = tum.body.map((o: { id: string }) => o.id);
    expect(ids).toEqual(['acilis-k8-0001', 'acilis-k7-0002', 'acilis-k7-0001']);
    const [k8, k72, k71] = tum.body;
    expect(k71.buybackUntil).toBe(new Date(new Date(k71.createdAt).getTime() + 60_000).toISOString());
    expect(k72.soldBackAt).not.toBeNull();
    expect(k8.soldBackAt).toBeNull();

    const s2 = await request(app).get('/sk/packs/openings?cursor=acilis-k8-0001').set('Authorization', token(IKINCI));
    expect(s2.body.map((o: { id: string }) => o.id)).toEqual(['acilis-k7-0002', 'acilis-k7-0001']);
    expect((await request(app).get('/sk/packs/openings?cursor=yok-boyle-bir').set('Authorization', token(IKINCI))).status).toBe(400);

    // Pencere içinde iki açılış: eskisinin penceresi yenisinin anında kapanır.
    await ver(IKINCI, 'GOLD', 500);
    const t = new Date('2031-03-01T00:00:00Z');
    await paketAc(IKINCI, { openingId: 'acilis-k12-001', packId: 'scroll', currency: 'gold' }, t);
    await paketAc(IKINCI, { openingId: 'acilis-k12-002', packId: 'scroll', currency: 'gold' }, new Date(t.getTime() + 5_000));
    const d = await request(app).get('/sk/packs/openings').set('Authorization', token(IKINCI));
    const [yeni, eski] = d.body;
    expect(yeni.id).toBe('acilis-k12-002');
    expect(eski.buybackUntil).toBe(yeni.createdAt);
  });
});
