/**
 * Subscription Grant Service — plan §10 implementation.
 *
 * `grantTierRewards` tek giriş noktasıdır; üç çağrı yerinde kullanılır:
 *   1. purchaseSubscription (FIRST_PURCHASE)                 — paid IAP başarılı olduktan sonra
 *   2. tryGrantEarlyUserReward (EARLY_ADOPTER)               — ilk 10k gift path
 *   3. processAppleWebhook DID_RENEW (MONTHLY_RENEWAL)       — real IAP yenilemesi
 *   4. lfa-subscription-monthly-grant worker (MONTHLY_RENEWAL) — lifetime grant cron'u
 *
 * İdempotency: SubscriptionGrantLog(subscriptionId, reason, monthIndex) unique.
 * Aynı monthIndex iki kez atanamaz → webhook replay veya cron çakışmasında
 * ikinci çağrı `existing` hit → erken return. Grant asla double olmaz.
 *
 * Transform prensibi: Early adopter welcome content (3.000 GOLD + 3 master)
 * bu servisin DIŞINDA, tryGrantEarlyUserReward içinde korunur. Buradan
 * gelen FIRST_PURCHASE / EARLY_ADOPTER grant'ı tier tablosu içeriğidir.
 */

import { Prisma, SubscriptionGrantReason } from '@prisma/client';
import logger from '../../../core/config/logger';
import { addUserItemByCode } from '../../user/item/user.item.service';
import { TIER_GRANTS, STARTER_PACK_GRANT, TierGrantContent } from './tier-grant.config';

export type TierLevel = 1 | 2 | 3 | 4;

export interface GrantContext {
  reason: SubscriptionGrantReason;
  /** UserSubscription.id — idempotency anchor. Starter pack için optional. */
  subscriptionId: string;
  /** 0 = first-grant, 1+ = N'inci ay monthly tick. MONTHLY_RENEWAL için zorunlu. */
  monthIndex: number;
}

/**
 * Bir kullanıcıya tier seviyesine göre grant uygular. Idempotent.
 * Zaten log'lanmış (subscriptionId, reason, monthIndex) kombinasyonu için noop.
 */
export async function grantTierRewards(
  userId: string,
  tierLevel: TierLevel,
  ctx: GrantContext,
  tx: Prisma.TransactionClient,
): Promise<void> {
  // 1. Idempotency check.
  const existing = await tx.subscriptionGrantLog.findUnique({
    where: {
      grant_idempotency: {
        subscriptionId: ctx.subscriptionId,
        reason: ctx.reason,
        monthIndex: ctx.monthIndex,
      },
    },
  });
  if (existing) {
    logger.info('subscription.grant.alreadyApplied', {
      userId,
      subscriptionId: ctx.subscriptionId,
      reason: ctx.reason,
      monthIndex: ctx.monthIndex,
    });
    return;
  }

  // 2. İçeriği seç — monthly tick ise monthly, değilse first-grant.
  const bundle = TIER_GRANTS[tierLevel];
  const content: TierGrantContent =
    ctx.reason === SubscriptionGrantReason.MONTHLY_RENEWAL ? bundle.monthly : bundle.firstGrant;

  // 3. Uygula.
  await applyGrantContent(userId, content, tx);

  // 4. Log kaydı — idempotency anchor.
  await tx.subscriptionGrantLog.create({
    data: {
      userId,
      subscriptionId: ctx.subscriptionId,
      reason: ctx.reason,
      monthIndex: ctx.monthIndex,
      tierLevel,
    },
  });

  logger.info('subscription.grant.applied', {
    userId,
    subscriptionId: ctx.subscriptionId,
    reason: ctx.reason,
    monthIndex: ctx.monthIndex,
    tierLevel,
  });
}

/**
 * Starter Pack (non-consumable IAP, com.cryptohighway.pack.starter) — bir kerelik grant.
 * Subscription'sız; kendi anchor'unu kullanır (ör. purchaseId).
 */
export async function grantStarterPack(
  userId: string,
  purchaseAnchorId: string,
  tx: Prisma.TransactionClient,
): Promise<void> {
  // Starter pack'in idempotency anchor'ı SubscriptionGrantLog değil — Apple transaction
  // bazlı idempotency purchase.service.ts (provider, transactionId) unique index'inde zaten var.
  // Burada tekrarı engellemek için ekstra check yapmaya gerek yok; çağıran bir kez aranır.
  await applyGrantContent(userId, STARTER_PACK_GRANT, tx);

  logger.info('subscription.grant.starterPackApplied', {
    userId,
    purchaseAnchorId,
  });
}

/**
 * TierGrantContent'i kullanıcıya uygular. Her alan 0/boş ise no-op.
 */
async function applyGrantContent(
  userId: string,
  content: TierGrantContent,
  tx: Prisma.TransactionClient,
): Promise<void> {
  // 3a. P1X — MemoryCore.p1xBalance + MemoryCorePoolBalance(MAIN) ikisi de.
  if (content.p1x && content.p1x !== '0') {
    const p1xDecimal = new Prisma.Decimal(content.p1x);
    const mc = await tx.memoryCore.findUnique({ where: { userId } });
    if (mc) {
      await tx.memoryCore.update({
        where: { id: mc.id },
        data: { p1xBalance: { increment: p1xDecimal } },
      });
      await tx.memoryCorePoolBalance.upsert({
        where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
        update: { p1xBalance: { increment: p1xDecimal } },
        create: { memoryCoreId: mc.id, pool: 'MAIN', p1xBalance: p1xDecimal },
      });
    } else {
      logger.warn('subscription.grant.memoryCoreMissing', { userId });
    }
  }

  // 3b. GOLD — UserItem{itemCode: GOLD, level: 0}.
  if (content.gold > 0) {
    await addUserItemByCode(tx, userId, 'GOLD', content.gold, 0);
  }

  // 3c. Scrolls.
  if (content.boostScrolls > 0) {
    await addUserItemByCode(tx, userId, 'REFINEMENT_BOOST_SCROLL', content.boostScrolls, 0);
  }
  if (content.copyScrolls > 0) {
    await addUserItemByCode(tx, userId, 'REFINEMENT_COPY_SCROLL', content.copyScrolls, 0);
  }

  // 3d. Equipment.
  for (const line of content.equipment) {
    await addUserItemByCode(tx, userId, line.itemCode, line.quantity, line.level);
  }

  // 3e. Master items.
  for (const line of content.masters) {
    await addUserItemByCode(tx, userId, line.itemCode, line.quantity, line.level);
  }
}
