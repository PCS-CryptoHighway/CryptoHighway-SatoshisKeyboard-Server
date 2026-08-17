import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { rollupUserSegments } from '../../src/features/analytics/segment.service';

/**
 * BİR KEZ AÇILAN BAYRAK KAPANMIYORDU — TEKLİF RAYI KALICI BOŞ.
 *
 * `rollupUserSegments` yalnız `lifetimeByUser` haritasındaki kullanıcıları
 * günceller: yani bu turda ÖLÇÜLEBİLİR harcaması olanları. Bir oyuncu
 * haritadan düşerse (`add()` `usd <= 0` olanı ATLAR) mevcut `UserSegment`
 * satırına HİÇ dokunulmaz ve eski `spendVelocityFlag: true` donar.
 *
 * Teorik değil: prod'da `defaultPrice 0` olan AKTİF bir SKU var (F0-B
 * sorgusu — mükerrer starter_pack). O ürünü almış oyuncunun harcaması 0
 * sayılır → haritadan düşer → bayrağı sonsuza dek açık kalır.
 *
 * Bedeli: GUARDRAIL #6 bayraklı kullanıcıda teklif rayını TAMAMEN boşaltır
 * (offer-engine.service.ts:9-10). Oyuncu bir daha hiçbir teklif görmez —
 * sessizce, kalıcı olarak.
 *
 * N-23'ün dersi birebir aynıydı (`resultedInSuspension` de temizlenmiyordu).
 * Çivilenen invaryant: **bayrak bir DURUMDUR; doğru olmadığı her turda geri
 * alınır.**
 */

const STALE = 'sv-stale';      // eski bayraklı, bu turda harcaması ölçülemiyor
const ACTIVE = 'sv-active';    // bu turda gerçekten hızlı harcayan
const COOLED = 'sv-cooled';    // geçmişte harcamış ama son 7 günde değil

async function makeUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

/** USD fiyatlı bir TOPUP satın alması — segment hesabının okuduğu yol. */
async function makePurchase(userId: string, usd: number, daysAgo: number) {
  const product = await prisma.storeProduct.create({
    data: {
      managementName: `sv-prod-${userId}-${daysAgo}`,
      appleProductId: `com.test.sv.${userId}.${daysAgo}`,
      googleProductId: `com.test.sv.g.${userId}.${daysAgo}`,
      productType: 'CONSUMABLE',
      status: 'ACTIVE',
      priceTier: 'T1',
      defaultPrice: usd,
      defaultPriceCurrency: 'USD',
    },
  });
  const topup = await prisma.topUp.create({
    data: { storeProductId: product.id, amount: '1000', currency: 'GOLD' },
  });
  await prisma.purchase.create({
    data: {
      userId,
      provider: 'APPLE',
      transactionId: `tx-${userId}-${daysAgo}-${Math.random()}`,
      status: 'COMPLETED',
      type: 'TOPUP',
      topupId: topup.id,
      createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  for (const u of [STALE, ACTIVE, COOLED]) await makeUser(u);

  // STALE: eski bir turdan kalma AÇIK bayrak, ama hiç ölçülebilir harcaması yok
  // (fiyatı 0 olan bir SKU'dan almış gibi — `add()` onu atlar).
  await prisma.userSegment.create({
    data: { userId: STALE, lifetimeSpendUsd: 0, spendVelocityFlag: true },
  });

  // ACTIVE: son 7 günde eşiğin (100 USD) üstünde
  await makePurchase(ACTIVE, 150, 2);

  // COOLED: 30 gün önce harcamış, son 7 günde yok
  await makePurchase(COOLED, 150, 30);
  await prisma.userSegment.create({
    data: { userId: COOLED, lifetimeSpendUsd: 150, spendVelocityFlag: true },
  });
}, 90000);

afterAll(async () => {
  // 🔴 FIXTURE SIZINTISI KAPATILDI (2026-08-17). Bu süit her koşuda
  // `com.test.sv.*` adında AKTİF `StoreProduct` satırları yaratıyor ve
  // hiçbirini silmiyordu → satırlar paylaşılan test DB'sinde KALICI birikiyor.
  // Nasıl bulundu: yeni katalog kapsam nöbeti (`catalog-prices-coverage`)
  // "AKTİF her ürün tek gerçek kaynakta yazılı" diye sorunca bu sızıntı
  // ihlal olarak çıktı — yani bir süitin çöpü BAŞKA bir süiti kırıyordu
  // ([[feedback-flaky-test-is-signal]]: kararsızlık ertelenmez, ölçülür).
  // Sıra ZORUNLU: Purchase → TopUp → StoreProduct (FK zinciri).
  await prisma.purchase.deleteMany({
    where: { topup: { storeProduct: { appleProductId: { startsWith: 'com.test.sv.' } } } },
  });
  await prisma.topUp.deleteMany({
    where: { storeProduct: { appleProductId: { startsWith: 'com.test.sv.' } } },
  });
  await prisma.storeProduct.deleteMany({
    where: { appleProductId: { startsWith: 'com.test.sv.' } },
  });
  await prisma.$disconnect();
});

describe('spendVelocityFlag bir DURUMDUR', () => {
  it('tur koşar', async () => {
    const r = await rollupUserSegments();
    expect(r.updated).toBeGreaterThanOrEqual(2);
  }, 60000);

  it('ÖLÇÜLEMEYEN harcamalı eski bayrak TEMİZLENİR (asıl kırık)', async () => {
    const seg = await prisma.userSegment.findUnique({ where: { userId: STALE } });
    // Eski hâlde burası `true` kalırdı ve o oyuncu bir daha teklif görmezdi.
    expect(seg?.spendVelocityFlag).toBe(false);
  }, 30000);

  it('SOĞUMUŞ harcayanın bayrağı kapanır (döngü içi yol — regresyon)', async () => {
    const seg = await prisma.userSegment.findUnique({ where: { userId: COOLED } });
    expect(seg?.spendVelocityFlag).toBe(false);
  }, 30000);

  it('GERÇEKTEN hızlı harcayanın bayrağı AÇIK kalır — aşırı temizleme yok', async () => {
    const seg = await prisma.userSegment.findUnique({ where: { userId: ACTIVE } });
    expect(seg?.spendVelocityFlag).toBe(true);
  }, 30000);
});
