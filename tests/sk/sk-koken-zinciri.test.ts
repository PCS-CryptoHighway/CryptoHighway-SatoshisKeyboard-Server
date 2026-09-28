/**
 * KÖKEN ZİNCİRİ — nakit → gold → paket → ödül → ilan (M2 · denetim 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `DENETIM-M2-KOKEN-2026-09-28.md`. S2-e'nin gözlemi: GOLD TOPUP gold satırını
 * `PURCHASE` yapıyor, gold ile açılan paketin ödülü ise `EARNED` doğuyor —
 * nakit kökenli değer `EARNED`e "aklanıyor" mu?
 *
 * Bu süit zincirin HER halkasını gerçek kodda ölçer ve KARARI çiviler:
 *  · gold ile alınan her şey CH'de zaten `EARNED` doğar (`matching.engine.ts`
 *    "Credit Buyer Inventory": alıcı OYUN İÇİ parayla aldı → Gold rayı);
 *    paket aynı eylemin (gold → eşya) aynı kuralıdır — ikinci bir kural
 *    değil. Gold IAP, nakit → gold rayına GİRİŞİN kendisidir (GEREK-1353'ün
 *    kapattığı şey nakit → EŞYA → gold, yani gold IAP'i ATLAYAN yol).
 *  · GOLD tek yığındır: kit/seri/ödül gold'u ile nakit gold'u aynı satırda
 *    (`UserItem` user+item+level tekil) ve köken yalnız yukarı değişir ⇒
 *    gold satırının kökenini ödüle taşımak, bir kez gold almış oyuncunun
 *    kazanılmış gold'la açtığı paketi de sonsuza dek ilan edilemez yapardı
 *    (ölçülemeyen ayrım üstüne kural: L086/L244 — yazılmayan varsayılır,
 *    garanti yalnız emin olunan alana).
 *  · H2O farklıdır: oyuncular arası satılmaz (§3.5, nakit rayı); H2O ile
 *    açılan ödül H2O yığınının kökenini alır (S2-c K11) ve PURCHASE ise
 *    ilan edilemez — bu süit o kapıyı da davranışsal olarak kapatır.
 *
 *  Z1 nakit GOLD → satır PURCHASE; sonra gelen EARNED gold onu geri çeviremez
 *     (tek yığın, ayrım ölçülemez).
 *  Z2 PURCHASE damgalı gold ile paket → ödül EARNED / PURCHASED_GOLD.
 *  Z3 o ödül GOLD karşılığı ilan EDİLEBİLİR (matching.engine emsaliyle aynı
 *     hüküm); tohumda scroll ↔ P1X çifti YOK — zincir P1X'e değil gold'a çıkar.
 *  Z4 H2O (PURCHASE) ile açılan ödül ilan EDİLEMEZ.
 *  Z5 kaynak çivisi: üç kural yan yana — purchase.service GOLD TOPUP
 *     `'PURCHASE'` · matching.engine alıcı `'EARNED'`+`'PURCHASED_GOLD'` ·
 *     paket.service `odulKokeni` gold → `'EARNED'`.
 */
jest.mock('../../src/features/marketplace/deployment/market.deployment.queue', () => ({
  MARKET_ORDER_QUEUE_NAME: 'market-order-queue',
  marketOrderQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));

import fs from 'fs';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { addItemToUserWithQuantity } from '../../src/features/item/item.service';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_PAKET_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const NAKIT = 'sk_koken_nakit_0000000000001';
const H2O_NAKIT = 'sk_koken_h2o_00000000000001';

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const token = (uid: string) => `Bearer ${createMockIdToken(uid, `${uid}@test.local`, true)}`;

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: `${id}@test.local`,
      identities: { email: [`${id}@test.local`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      isGuest: false,
      status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
  await createMemoryCore(id);
  await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date() } });
}

const esyaId = async (kod: string) => (await prisma.item.findUniqueOrThrow({ where: { itemCode: kod } })).id;

const satir = (uid: string, kod: string) =>
  prisma.userItem.findFirstOrThrow({ where: { userId: uid, level: 0, item: { itemCode: kod } } });

const ac = (uid: string, openingId: string, currency: 'gold' | 'h2o') =>
  request(app).post('/sk/packs/open').set('Authorization', token(uid)).send({ openingId, packId: 'scroll', currency });

/** Ödül scroll'u için GOLD kotasyonlu çift — `store.item.service`in kendiliğinden kurduğu şeklin aynısı. */
async function goldCifti(kod: string) {
  const [base, gold] = await Promise.all([esyaId(kod), esyaId('GOLD')]);
  const var_ = await prisma.techNetwork.findFirst({ where: { baseItemId: base, quoteAsset: 'ITEM', quoteItemId: gold } });
  if (var_) return var_;
  return prisma.techNetwork.create({
    data: { baseItemId: base, quoteAsset: 'ITEM', quoteItemId: gold, status: 'ACTIVE', minQuantity: 1 },
  });
}

const ilan = (userId: string, techNetworkId: string) =>
  createMarketDeployment({ userId, techNetworkId, side: 'SELL', type: 'LIMIT', price: '5', quantity: 1 } as never);

const kaynak = (rel: string) =>
  fs.readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[;,)\s])\/\/[^\n]*/g, '$1');

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await kullanici(NAKIT);
  await kullanici(H2O_NAKIT);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_PAKET_BAYRAGI, true);
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('köken zinciri — nakit → gold → paket → ödül → ilan', () => {
  it('Z1 · nakit GOLD satırı PURCHASE; sonra gelen kazanılmış gold onu geri çeviremez (tek yığın)', async () => {
    const gold = await esyaId('GOLD');
    // purchase.service.ts GOLD TOPUP dalının çağırdığı fonksiyon, aynı imzayla.
    await prisma.$transaction((tx) => addItemToUserWithQuantity(tx, NAKIT, gold, 1_000, 0, 'PURCHASE', 'UNKNOWN'));
    expect((await satir(NAKIT, 'GOLD')).origin).toBe('PURCHASE');

    // Kit / seri / ödül gold'u da AYNI satıra düşer (SK_STARTER_KIT `applyMutationTx` → 'EARNED').
    await prisma.$transaction((tx) => addUserItemByCode(tx, NAKIT, 'GOLD', 300, 0, 'EARNED', 'UNKNOWN'));
    const s = await satir(NAKIT, 'GOLD');
    expect(s.quantity).toBe(1_300);
    expect(s.origin).toBe('PURCHASE'); // 300 kazanılmış gold artık ayırt edilemez
    expect(await prisma.userItem.count({ where: { userId: NAKIT, item: { itemCode: 'GOLD' } } })).toBe(1);
  });

  it('Z2 · PURCHASE damgalı gold ile açılan paketin ödülü EARNED / PURCHASED_GOLD (gold rayı)', async () => {
    const r = await ac(NAKIT, 'koken-z2-0001', 'gold');
    expect(r.status).toBe(201);
    expect(r.body.opening.currency).toBe('gold');
    expect((await satir(NAKIT, 'GOLD')).quantity).toBe(1_300 - 121);
    const kod = r.body.opening.reward.copy > 0 ? 'REFINEMENT_COPY_SCROLL' : 'REFINEMENT_BOOST_SCROLL';
    const odul = await satir(NAKIT, kod);
    expect(odul.origin).toBe('EARNED');
    expect(odul.acquisition).toBe('PURCHASED_GOLD');
  });

  it('Z3 · o ödül GOLD karşılığı ilan EDİLEBİLİR — pazardan gold ile alınan eşyayla aynı hüküm; scroll ↔ P1X çifti tohumda YOK', async () => {
    const odul = await prisma.userItem.findFirstOrThrow({
      where: { userId: NAKIT, level: 0, item: { itemCode: { in: ['REFINEMENT_COPY_SCROLL', 'REFINEMENT_BOOST_SCROLL'] } }, quantity: { gt: 0 } },
      include: { item: true },
    });
    const cift = await goldCifti(odul.item.itemCode);
    const emir = await ilan(NAKIT, cift.id);
    expect(emir).toBeTruthy();
    expect(await prisma.marketDeployment.count({ where: { userId: NAKIT } })).toBe(1);

    // Zincir nereye çıkar: kanonik tohumun P1X çiftleri yalnız `item-gold` ve `item-1`
    // (`start.ts#seedTradePairs`); scroll için P1X çifti ne tohumda ne bu DB'de var —
    // zincir gold'a çıkar, P1X'e değil (P1X'e çıkış GOLD ↔ P1X çiftinden, o da
    // EARNED gold için tasarlanmış ray: `tests/marketplace/nakit-rayi` N1/N2).
    const tohum = kaynak('seed/start.ts');
    const p1xTohum = tohum.match(/quoteAsset:\s*'P1X' as const/g) ?? [];
    expect(p1xTohum).toHaveLength(2);
    expect(tohum).toMatch(/id:\s*'tradepair-gold-usd',\s*baseItemSeedId:\s*'item-gold',\s*quoteAsset:\s*'P1X'/);
    expect(tohum).toMatch(/id:\s*'tradepair-item1-usd',\s*baseItemSeedId:\s*'item-1',\s*quoteAsset:\s*'P1X'/);
    const scrollP1x = await prisma.techNetwork.count({
      where: { quoteAsset: 'P1X', baseItem: { itemCode: { in: ['REFINEMENT_COPY_SCROLL', 'REFINEMENT_BOOST_SCROLL', 'SK_COSMETIC'] } } },
    });
    expect(scrollP1x).toBe(0);
  });

  it('Z4 · H2O (PURCHASE) ile açılan ödül PURCHASE doğar ve ilan EDİLEMEZ (nakit rayı kapalı)', async () => {
    await prisma.$transaction((tx) => addUserItemByCode(tx, H2O_NAKIT, 'H2O', 3_020, 0, 'PURCHASE', 'PURCHASED_CASH'));
    const r = await ac(H2O_NAKIT, 'koken-z4-0001', 'h2o');
    expect(r.status).toBe(201);
    const kod = r.body.opening.reward.copy > 0 ? 'REFINEMENT_COPY_SCROLL' : 'REFINEMENT_BOOST_SCROLL';
    const odul = await satir(H2O_NAKIT, kod);
    expect(odul.origin).toBe('PURCHASE');

    const cift = await goldCifti(kod);
    await expect(ilan(H2O_NAKIT, cift.id)).rejects.toMatchObject({ code: 'PURCHASED_ITEM_NOT_TRADABLE' });
    expect(await prisma.marketDeployment.count({ where: { userId: H2O_NAKIT } })).toBe(0);
  });

  it('Z5 · kaynak çivisi: üç kural yan yana — nakit gold PURCHASE · pazar alıcısı EARNED · paket ödülü gold\'da EARNED', () => {
    const purchase = kaynak('features/purchase/purchase.service.ts');
    // GOLD TOPUP: addItemToUserWithQuantity(tx, userId, itemId, amount, 0, 'PURCHASE', 'UNKNOWN')
    expect(purchase).toMatch(/currency\s*===\s*'GOLD'[\s\S]{0,600}addItemToUserWithQuantity\([\s\S]{0,300}'PURCHASE'/);

    const engine = kaynak('features/marketplace/engine/matching.engine.ts');
    // Alıcı OYUN İÇİ parayla aldı → origin EARNED, acquisition PURCHASED_GOLD (rozet basmaz).
    expect(engine).toMatch(/baseItemId,\s*level:\s*0\s*\}[\s\S]{0,400}origin:\s*'EARNED',\s*acquisition:\s*'PURCHASED_GOLD'/);

    const paket = kaynak('features/sk-paket/paket.service.ts');
    expect(paket).toMatch(/async function odulKokeni\([\s\S]{0,200}if \(para === 'gold'\) return 'EARNED';/);
    // H2O: yığının kökeni okunur, PURCHASE ise PURCHASE.
    expect(paket).toMatch(/itemCode:\s*'H2O'[\s\S]{0,200}origin === 'PURCHASE' \? 'PURCHASE' : 'EARNED'/);
  });
});
