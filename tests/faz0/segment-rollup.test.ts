import prisma from '../../src/core/config/db';
import { rollupUserSegments } from '../../src/features/analytics/segment.service';
import { resetDatabase } from '../utils/resetDatabase';
import { gercekSaatte } from '../utils/gercek-saat';

/**
 * MONEY IN guardrail — spendVelocityFlag rollup'ının GERÇEK çalıştığının
 * kanıtı (önceden fiyat verisi 0 + PACK/abonelik hariçti → bayrak süstü).
 * Üç USD bacağı: TOPUP(defaultPrice) + PACK(priceUsd) + SUBSCRIPTION
 * (grant log; lifetime hariç) + 7 gün penceresi.
 */

const USER_HOT = 'segRollupHotUser00001'; // 7g içinde >=100 USD → flag true
const USER_COLD = 'segRollupColdUser0001'; // eski harcama → flag false
const USER_LIFE = 'segRollupLifeUser0001'; // yalnız lifetime grant → 0 USD

const DAY = 24 * 60 * 60 * 1000;

async function createUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  for (const u of [USER_HOT, USER_COLD, USER_LIFE]) await createUser(u);

  // ── Fiyatlı ürünler ────────────────────────────────────────────────
  const goldProduct = await prisma.storeProduct.create({
    data: {
      googleProductId: 'test.gold.60',
      appleProductId: 'test.gold.60',
      priceTier: 'tier_x',
      defaultPrice: 60,
      defaultPriceCurrency: 'USD',
    },
  });
  const topup = await prisma.topUp.create({
    data: { storeProductId: goldProduct.id, currency: 'GOLD', amount: 1000 },
  });

  const pack = await prisma.packDefinition.create({
    data: {
      key: 'seg_test_pack',
      appleProductId: 'test.pack.50',
      googleProductId: 'test.pack.50',
      name: 'Seg Test Pack',
      gold: 1,
      priceUsd: 50,
      active: true,
    },
  });

  const subProduct = await prisma.storeProduct.create({
    data: {
      googleProductId: 'test.sub.4499',
      appleProductId: 'test.sub.4499',
      priceTier: 'tier_y',
      defaultPrice: 44.99,
      defaultPriceCurrency: 'USD',
    },
  });
  const role = await prisma.role.create({ data: { name: 'seg-test-role', status: 'ACTIVE' } });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      name: 'Seg Test Plan',
      roleToAssignId: role.id,
      tierLevel: 4,
      storeProductId: subProduct.id,
    },
  });

  // ── USER_HOT: 7g içinde TOPUP(60) + PACK(50) = 110 → flag TRUE ─────
  await prisma.purchase.create({
    data: {
      userId: USER_HOT,
      provider: 'APPLE',
      transactionId: 'seg-hot-topup-1',
      status: 'COMPLETED',
      type: 'TOPUP',
      topupId: topup.id,
    },
  });
  await prisma.purchase.create({
    data: {
      userId: USER_HOT,
      provider: 'APPLE',
      transactionId: 'seg-hot-pack-1',
      status: 'COMPLETED',
      type: 'PACK',
      packId: pack.id,
    },
  });

  // ── USER_COLD: 9 gün önce sub ödemesi (44.99) — lifetime'a girer,
  //    7g penceresine GİRMEZ → flag false ─────────────────────────────
  const coldSub = await prisma.userSubscription.create({
    data: {
      userId: USER_COLD,
      subscriptionPlanId: plan.id,
      storeProductId: subProduct.id,
      originalTransactionId: 'seg-cold-orig-1', // GERÇEK ödeme işareti
      platform: 'APPLE',
    },
  });
  await prisma.subscriptionGrantLog.create({
    data: {
      userId: USER_COLD,
      subscriptionId: coldSub.id,
      reason: 'FIRST_PURCHASE',
      monthIndex: 0,
      tierLevel: 4,
      grantedAt: new Date(Date.now() - 9 * DAY),
    },
  });

  // ── USER_LIFE: lifetime/early-adopter (originalTransactionId NULL) —
  //    grant log'u ödeme DEĞİLDİR, toplama hiç girmez ─────────────────
  const lifeSub = await prisma.userSubscription.create({
    data: {
      userId: USER_LIFE,
      subscriptionPlanId: plan.id,
      storeProductId: subProduct.id,
      originalTransactionId: null,
      platform: 'APPLE',
    },
  });
  await prisma.subscriptionGrantLog.create({
    data: {
      userId: USER_LIFE,
      subscriptionId: lifeSub.id,
      reason: 'MONTHLY_RENEWAL',
      monthIndex: 1,
      tierLevel: 4,
      grantedAt: new Date(),
    },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('spendVelocityFlag rollup — gerçek USD üç bacaktan', () => {
  it('TOPUP+PACK 7g içinde eşiği aşınca flag true; lifetime doğru', async () => {
    const { updated } = await rollupUserSegments();
    expect(updated).toBeGreaterThanOrEqual(2);

    const hot = await prisma.userSegment.findUnique({ where: { userId: USER_HOT } });
    expect(hot).not.toBeNull();
    expect(Number(hot!.lifetimeSpendUsd)).toBeCloseTo(110, 1);
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(hot!.spendVelocityFlag).toBe(true);
    });
  });

  it('9 gün önceki abonelik ödemesi: lifetime sayılır, 7g penceresi DEĞİL → flag false', async () => {
    const cold = await prisma.userSegment.findUnique({ where: { userId: USER_COLD } });
    expect(cold).not.toBeNull();
    expect(Number(cold!.lifetimeSpendUsd)).toBeCloseTo(44.99, 1);
    expect(cold!.spendVelocityFlag).toBe(false);
  });

  it('lifetime/early-adopter grant (originalTransactionId null) hiç toplanmaz', async () => {
    const life = await prisma.userSegment.findUnique({ where: { userId: USER_LIFE } });
    // Hiç ödemesi yok → segment satırı ya yoktur ya 0'dır.
    if (life) {
      expect(Number(life.lifetimeSpendUsd)).toBe(0);
      expect(life.spendVelocityFlag).toBe(false);
    } else {
      expect(life).toBeNull();
    }
  });
});

/**
 * ═══ LTV DÜRÜSTLÜĞÜ — ÜÇ KUSUR, VERİ SİLİNMEDEN (2026-08-21) ════════════
 *
 * (1) GEÇMİŞ YENİDEN FİYATLANIYORDU: fiyat aboneliğin BUGÜNKÜ planından
 *     okunuyordu → Basic'ten Ultimate'a çıkan oyuncunun GEÇMİŞ Basic ayları
 *     $44,99'dan yeniden fiyatlanıyordu. Defter satırı KENDİ `tierLevel`ini
 *     taşıyor; fiyat oradan türetilmeli.
 * (2) HAYALET SATIRLAR: `computeMonthIndex` clamp'i yüzünden HER abonelik
 *     başlangıcının ERTESİ GÜNÜ bir `MONTHLY_RENEWAL idx=1` alıyordu
 *     (prod: 15 satır). Kod artık üretmiyor; satırlar DURUYOR ve LTV'ye
 *     birer aylık fiyat ekliyordu. ⚠ Veri SİLİNMEZ — okuyucu dürüstleşir.
 * (3) UPGRADE ÖDEMESİ görünmüyordu; artık okunuyor ama Apple ORANTILI ücret
 *     aldığı ve o tutar bizde OLMADIĞI için toplama girmez, AYRI sayılır.
 */
describe('LTV kapsamı — bilinmeyen sıfır gibi sayılmaz', () => {
  const U_TIER = 'segTierUser000000001'; // geçmişi Basic, bugünü Ultimate
  const U_GHOST = 'segGhostUser00000001'; // hayalet yenileme satırı
  const U_UP = 'segUpgradeUser000001'; // yalnız UPGRADE satırı

  let basicPlanId = '';
  let ultimatePlanId = '';
  let ultimateProductId = '';

  beforeAll(async () => {
    for (const u of [U_TIER, U_GHOST, U_UP]) await createUser(u);

    const ult = await prisma.subscriptionPlan.findFirstOrThrow({
      where: { tierLevel: 4 },
      select: { id: true, storeProductId: true },
    });
    ultimatePlanId = ult.id;
    ultimateProductId = ult.storeProductId!;

    // TIER 1 zemini — $0,99 (geçmişin gerçek fiyatı).
    const basicProduct = await prisma.storeProduct.create({
      data: {
        googleProductId: 'test.sub.099',
        appleProductId: 'test.sub.099',
        priceTier: 'tier_x',
        defaultPrice: 0.99,
        defaultPriceCurrency: 'USD',
      },
    });
    const role = await prisma.role.findFirstOrThrow({ where: { name: 'seg-test-role' } });
    const basicPlan = await prisma.subscriptionPlan.create({
      data: {
        name: 'Seg Basic Plan',
        roleToAssignId: role.id,
        tierLevel: 1,
        storeProductId: basicProduct.id,
      },
    });
    basicPlanId = basicPlan.id;

    const gecmis = new Date(Date.now() - 30 * DAY);

    // (1) Aboneliği BUGÜN Ultimate; ama defter satırı tier 1 diyor.
    const tierSub = await prisma.userSubscription.create({
      data: {
        userId: U_TIER,
        subscriptionPlanId: ultimatePlanId,
        storeProductId: ultimateProductId,
        originalTransactionId: 'seg-tier-orig',
        platform: 'APPLE',
        startsAt: gecmis,
      },
    });
    await prisma.subscriptionGrantLog.create({
      data: {
        userId: U_TIER,
        subscriptionId: tierSub.id,
        reason: 'MONTHLY_RENEWAL',
        monthIndex: 1,
        tierLevel: 1, // ← o ay Basic'ti
        grantedAt: new Date(+gecmis + 20 * DAY),
      },
    });

    // (2) Yenileme, aboneliğin BAŞLADIĞI GÜN — olamaz.
    const ghostSub = await prisma.userSubscription.create({
      data: {
        userId: U_GHOST,
        subscriptionPlanId: ultimatePlanId,
        storeProductId: ultimateProductId,
        originalTransactionId: 'seg-ghost-orig',
        platform: 'APPLE',
        startsAt: gecmis,
      },
    });
    await prisma.subscriptionGrantLog.create({
      data: {
        userId: U_GHOST,
        subscriptionId: ghostSub.id,
        reason: 'MONTHLY_RENEWAL',
        monthIndex: 1,
        tierLevel: 4,
        grantedAt: new Date(+gecmis + 60 * 60 * 1000), // 1 saat sonra
      },
    });

    // (3) Yalnız UPGRADE — gerçek ödeme, tutarı bizde YOK.
    const upSub = await prisma.userSubscription.create({
      data: {
        userId: U_UP,
        subscriptionPlanId: ultimatePlanId,
        storeProductId: ultimateProductId,
        originalTransactionId: 'seg-up-orig',
        platform: 'APPLE',
        startsAt: gecmis,
      },
    });
    await prisma.subscriptionGrantLog.create({
      data: {
        userId: U_UP,
        subscriptionId: upSub.id,
        reason: 'UPGRADE',
        monthIndex: 1,
        tierLevel: 4,
        grantedAt: new Date(+gecmis + 10 * DAY),
      },
    });

    await rollupUserSegments();
  }, 120000);

  const ltv = async (userId: string) =>
    prisma.userSegment
      .findUnique({ where: { userId }, select: { lifetimeSpendUsd: true } })
      .then(r => (r ? Number(r.lifetimeSpendUsd) : null));

  it('🔴 VAKUM KORUMASI: zemin kuruldu — iki kademe ve üç kullanıcı var', async () => {
    const tierler = await prisma.subscriptionPlan.findMany({ select: { tierLevel: true } });
    expect(tierler.map(t => t.tierLevel).sort()).toEqual(expect.arrayContaining([1, 4]));
    expect(basicPlanId).toBeTruthy();
  });

  it('🔴 (1) GEÇMİŞ YENİDEN FİYATLANMAZ — satırın KENDİ tier\'i kullanılır', async () => {
    // Abonelik bugün Ultimate ($44,99) ama o ay Basic'ti ($0,99).
    // Eski kod 44.99 sayıyordu.
    expect(await ltv(U_TIER)).toBeCloseTo(0.99, 2);
  });

  it('🔴 (2) HAYALET YENİLEME LTV\'ye GİRMEZ — başlangıç günü yenileme olamaz', async () => {
    // Tek satırı hayalet olduğu için ölçülebilir harcaması YOK.
    expect(await ltv(U_GHOST)).toBeNull();
  });

  it('🔴 (3) UPGRADE toplama GİRMEZ — orantılı tutar bizde yok, uydurulmaz', async () => {
    expect(await ltv(U_UP)).toBeNull();
  });

  it('MEVCUT SÖZLEŞME BOZULMADI — gerçek yenileme hâlâ sayılıyor', async () => {
    // USER_COLD: 9 gün önce FIRST_PURCHASE, tier 4 → 44.99
    expect(await ltv(USER_COLD)).toBeCloseTo(44.99, 2);
  });
});

/**
 * ═══ LTV: ÖLÇÜM TAHMİNİ YENER — ama YALNIZ AYNI PARA BİRİMİNDE ══════════
 *
 * `lifetimeSpendUsd` USD'dir. Apple ölçülen tutarı oyuncunun para biriminde
 * bildirir ve bu depoda DÖVİZ KURU YOK (ölçüldü: `exchangeRate|fxRate|toUsd`
 * → 0 isabet). ₺ bir ödemeyi USD toplamına katmak, uydurma bir kur
 * uydurmaktır — LTV'nin engellemek için düzeltildiği hatanın ta kendisi.
 *
 * Sözleşme: USD ölçüm KULLANILIR (katalog tahminini yener) · USD olmayan
 * ölçüm KATALOG tahminine düşer ve AYRI SAYILIR ("USD sanılmasın").
 */
describe('🔴 LTV kaynağı — ölçüm mü tahmin mi', () => {
  const U_USD = 'segUsdMeasured000001'; // ölçüm VAR ve USD
  const U_TRY = 'segTryMeasured000001'; // ölçüm VAR ama ₺

  beforeAll(async () => {
    for (const u of [U_USD, U_TRY]) await createUser(u);
    const ult = await prisma.subscriptionPlan.findFirstOrThrow({
      where: { tierLevel: 4 },
      select: { id: true, storeProductId: true },
    });
    const gecmis = new Date(Date.now() - 30 * DAY);

    for (const [uid, mu, cur] of [
      [U_USD, 12_340, 'USD'],
      [U_TRY, 1_499_000, 'TRY'],
    ] as Array<[string, number, string]>) {
      const sub = await prisma.userSubscription.create({
        data: {
          userId: uid,
          subscriptionPlanId: ult.id,
          storeProductId: ult.storeProductId!,
          originalTransactionId: `seg-meas-${uid}`,
          platform: 'APPLE',
          startsAt: gecmis,
        },
      });
      await prisma.subscriptionGrantLog.create({
        data: {
          userId: uid,
          subscriptionId: sub.id,
          reason: 'MONTHLY_RENEWAL',
          monthIndex: 1,
          tierLevel: 4, // katalog tahmini $44,99
          grantedAt: new Date(+gecmis + 20 * DAY),
          priceMilliunits: mu,
          priceCurrency: cur,
        },
      });
    }
    await rollupUserSegments();
  }, 120000);

  const ltv2 = async (userId: string) =>
    prisma.userSegment
      .findUnique({ where: { userId }, select: { lifetimeSpendUsd: true } })
      .then(r => (r ? Number(r.lifetimeSpendUsd) : null));

  it('🔴 USD ÖLÇÜM tahmini YENER — $12,34 kullanılır, katalog $44,99 DEĞİL', async () => {
    expect(await ltv2(U_USD)).toBeCloseTo(12.34, 2);
  });

  it('🔴 ₺ ÖLÇÜM USD TOPLAMINA GİRMEZ — katalog tahminine düşer', async () => {
    // 1.499.000 milliunit ₺ USD sanılsaydı LTV $1.499 olurdu. Kur yok →
    // çevrilmez → katalog tahmini ($44,99) kullanılır ve ayrıca SAYILIR.
    const v = await ltv2(U_TRY);
    expect(v).toBeCloseTo(44.99, 2);
    expect(v).not.toBeCloseTo(1499, 0);
  });
});
