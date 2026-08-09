/**
 * KALKAN §6-10 KAZISI (2026-08-09) — ABONELİK ROLÜ GÜVENLİ SÖKÜCÜ.
 *
 * Zincir (kod + prod verisiyle doğrulandı):
 *  1. Her kullanıcı kayıtta temel USER rolünü alır (user.service.ts
 *     createUser → assignRole('USER')).
 *  2. TÜM abonelik planlarının roleToAssignId'si AYNI USER rolüne işaret
 *     eder (seed: role-user; sistemde yalnız SUPER_ADMIN + USER var).
 *  3. Üç ayrı yol (webhook EXPIRED/CANCELED, admin update, admin cancel)
 *     abonelik biterken bu rolü deleteMany ile SÖKÜYORDU — abonelik hiç
 *     vermediği şeyi geri alıyordu. 20 rota requirePermission(...,['USER'])
 *     ile korunuyor: rolü sökülen kullanıcı temel uçlarda 403 yer.
 *
 * KURAL: rol sökümü ancak (a) rol temel USER rolü DEĞİLSE ve (b) başka bir
 * canlı abonelik (ACTIVE/PAST_DUE) aynı rolü vermiyorsa yapılır. Bugün tüm
 * planlar USER'a işaret ettiği için söküm fiilen no-op'tur — doğru olan da
 * bu: rol aboneliğin değil, kaydın malıdır. Yarın gerçek bir premium rol
 * tanımlanırsa (b) koşulu çok-abonelikli kullanıcıyı korur.
 */
import { Prisma, SubscriptionStatus } from '@prisma/client';
import logger from '../../core/config/logger';

/** Kayıtta verilen, aboneliğe AİT OLMAYAN taban roller — asla sökülmez. */
const BASE_ROLE_NAMES = new Set(['USER', 'SUPER_ADMIN']);

export async function removeSubscriptionRoleSafely(
  tx: Prisma.TransactionClient,
  userId: string,
  roleId: string,
  opts: { excludeSubscriptionId?: string; reason: string },
): Promise<boolean> {
  const role = await tx.role.findUnique({ where: { id: roleId }, select: { name: true } });
  if (!role) return false;

  if (BASE_ROLE_NAMES.has(role.name)) {
    logger.info('subscription.role.remove.skipped_base_role', {
      userId,
      roleId,
      roleName: role.name,
      reason: opts.reason,
    });
    return false;
  }

  const stillGranted = await tx.userSubscription.count({
    where: {
      userId,
      status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
      ...(opts.excludeSubscriptionId ? { id: { not: opts.excludeSubscriptionId } } : {}),
      subscriptionPlan: { roleToAssignId: roleId },
    },
  });
  if (stillGranted > 0) {
    logger.info('subscription.role.remove.skipped_still_granted', {
      userId,
      roleId,
      stillGranted,
      reason: opts.reason,
    });
    return false;
  }

  await tx.userRole.deleteMany({ where: { userId, roleId } });
  logger.info('subscription.role.removed', { userId, roleId, reason: opts.reason });
  return true;
}
