import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { removeSubscriptionRoleSafely } from '../../src/features/subscription/subscription-role.guard';

/**
 * KALKAN §6-10 — abonelik rolü güvenli söküm sözleşmesi.
 *
 * Kilitlenenler:
 *  1. TEMEL USER ROLÜ ASLA SÖKÜLMEZ: kayıtta verilir, aboneliğin malı
 *     değildir. (Eski davranış: abonelik bitince sökülüyordu → 20 rotada
 *     requirePermission(...,['USER']) 403 — uyuyan yetki kırığı.)
 *  2. Gerçek premium rol, başka canlı abonelik vermiyorsa SÖKÜLÜR.
 *  3. Başka ACTIVE abonelik aynı rolü veriyorsa premium rol KALIR.
 */

const UID = 'roleguard_user_0000000001';
let userRoleId: string;
let premiumRoleId: string;
let planPremiumId: string;

beforeAll(async () => {
  await resetDatabase();

  const userRole = await prisma.role.upsert({
    where: { name: 'USER' },
    update: {},
    create: { name: 'USER', status: 'ACTIVE' },
  });
  userRoleId = userRole.id;
  const premiumRole = await prisma.role.create({
    data: { name: 'PREMIUM_TEST', status: 'ACTIVE' },
  });
  premiumRoleId = premiumRole.id;

  await prisma.user.create({
    data: {
      id: UID,
      username: 'roleguard_user',
      email: 'roleguard@cryptohighway.com',
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
      userRoles: { create: [{ roleId: userRoleId }, { roleId: premiumRoleId }] },
    },
  });

  const product = await prisma.storeProduct.create({
    data: {
      appleProductId: 'com.test.roleguard',
      googleProductId: 'test.roleguard',
      priceTier: '1',
      defaultPrice: 1,
    },
  });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      name: 'Premium Test Plan',
      duration: 'MONTHLY',
      roleToAssignId: premiumRoleId,
      storeProductId: product.id,
    },
  });
  planPremiumId = plan.id;
}, 60000);

const hasRole = async (roleId: string) =>
  (await prisma.userRole.count({ where: { userId: UID, roleId } })) === 1;

describe('removeSubscriptionRoleSafely', () => {
  it('TEMEL USER rolü hiçbir gerekçeyle sökülmez', async () => {
    const removed = await removeSubscriptionRoleSafely(prisma, UID, userRoleId, {
      reason: 'test_webhook_expired',
    });
    expect(removed).toBe(false);
    expect(await hasRole(userRoleId)).toBe(true);
  });

  it('başka canlı abonelik aynı rolü veriyorsa premium rol KALIR', async () => {
    const otherSub = await prisma.userSubscription.create({
      data: {
        userId: UID,
        subscriptionPlanId: planPremiumId,
        status: 'ACTIVE',
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 86400000),
        platform: 'APPLE',
        originalTransactionId: 'otx_roleguard_alive',
      },
    });
    const removed = await removeSubscriptionRoleSafely(prisma, UID, premiumRoleId, {
      excludeSubscriptionId: 'expiring-sub-id-not-this-one',
      reason: 'test_expiry_with_sibling',
    });
    expect(removed).toBe(false);
    expect(await hasRole(premiumRoleId)).toBe(true);
    await prisma.userSubscription.delete({ where: { id: otherSub.id } });
  });

  it('canlı abonelik kalmadıysa premium rol SÖKÜLÜR', async () => {
    const removed = await removeSubscriptionRoleSafely(prisma, UID, premiumRoleId, {
      reason: 'test_expiry_last_sub',
    });
    expect(removed).toBe(true);
    expect(await hasRole(premiumRoleId)).toBe(false);
    // USER rolü hâlâ yerinde — söküm sızmadı.
    expect(await hasRole(userRoleId)).toBe(true);
  });
});

/**
 * ═══ 🔴 HİÇBİR PLAN YÖNETİCİ ROLÜ ATAYAMAZ (2026-08-21) ═════════════════
 *
 * Ölçüm sırasında bulundu: prod'da `VIP Lifetime` planı `SUPER_ADMIN` rolünü
 * atıyor. BUGÜN CANLI BİR AÇIK DEĞİL — ölçüldü: planın `storeProduct`ı YOK
 * (satın alınamaz), onu tutan abonelik 0, SUPER_ADMIN rolü olan kullanıcı 0.
 *
 * Ama yol açık: biri o plana bir `storeProduct` bağladığı gün, bir SATIN ALMA
 * bir SÜPER YÖNETİCİ üretir. `purchaseSubscription` planın `roleToAssignId`ini
 * sorgusuz `userRole.upsert` ediyor — rolün NE OLDUĞUNA bakmıyor.
 *
 * Bu kapı o günü engeller. Mevcut muhafız rol SÖKÜMÜNÜ çiviliyordu; bu, rol
 * ATAMASINI çiviler — `SUPER_ADMIN` bu dosyada daha önce 0 kez geçiyordu.
 *
 * ⚠ Kapı VERİYE bakar, koda değil: yanlış yapılandırma koddan değil seed'den
 * ya da elle bir UPDATE'ten gelir.
 */
describe('🔴 Ayrıcalık yükseltme — abonelik planı admin rolü ATAYAMAZ', () => {
  const YASAK_ROLLER = ['SUPER_ADMIN', 'ADMIN'];

  it('VAKUM KORUMASI: sorgu gerçekten plan okuyor', async () => {
    const n = await prisma.subscriptionPlan.count();
    expect(n).toBeGreaterThan(0);
  });

  it('🔴 HİÇBİR abonelik planı ADMIN/SUPER_ADMIN atamaz', async () => {
    const planlar = await prisma.subscriptionPlan.findMany({
      select: { name: true, tierLevel: true, roleToAssignId: true },
    });
    const roller = await prisma.role.findMany({ select: { id: true, name: true } });
    const adById = new Map(roller.map(r => [r.id, r.name]));

    const ihlaller = planlar
      .filter(p => p.roleToAssignId && YASAK_ROLLER.includes(adById.get(p.roleToAssignId) ?? ''))
      .map(p => `${p.name} (tier ${p.tierLevel}) → ${adById.get(p.roleToAssignId!)}`);

    expect({
      ihlaller,
      neden:
        'Bir plana storeProduct bağlandığı gün, satın alma SÜPER YÖNETİCİ üretir. ' +
        '`purchaseSubscription` rolün NE OLDUĞUNA bakmadan upsert ediyor.',
    }).toMatchObject({ ihlaller: [] });
  });

  it('kapı KÖR DEĞİL — yasak rol GERÇEKTEN yakalanıyor', async () => {
    // Desen körse yukarıdaki test her koşulda yeşil kalırdı.
    const sa = await prisma.role.upsert({
      where: { name: 'SUPER_ADMIN' },
      update: {},
      create: { name: 'SUPER_ADMIN', status: 'ACTIVE' } as any,
    });
    const adById = new Map([[sa.id, sa.name]]);
    const sahte = [{ name: 'Sahte', tierLevel: 9, roleToAssignId: sa.id }];
    const yakalanan = sahte.filter(p =>
      YASAK_ROLLER.includes(adById.get(p.roleToAssignId) ?? ''),
    );
    expect(yakalanan).toHaveLength(1);
  });
});
