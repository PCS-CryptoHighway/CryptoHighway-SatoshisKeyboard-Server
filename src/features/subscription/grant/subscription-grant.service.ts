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
import { TIER_GRANTS, TierGrantContent } from './tier-grant.config';

export type TierLevel = 1 | 2 | 3 | 4;

export interface GrantContext {
  reason: SubscriptionGrantReason;
  /** UserSubscription.id — idempotency anchor. Starter pack için optional. */
  subscriptionId: string;
  /** 0 = first-grant, 1+ = N'inci ay monthly tick. MONTHLY_RENEWAL için zorunlu. */
  monthIndex: number;
}

/**
 * FİİLEN VERİLENİN ÖZETİ — istemcinin teslim töreni bunu gösterir.
 *
 * NEDEN VAR (2026-08-12): iOS `PackRevealPayload.forSubscription` grant'ı
 * İSTEMCİ TARAFINDA temsilî kuruyordu — her item `.standard` tier, adet 1.
 * Sunucu ise Tier 3'te TÜM teçhizatı **seviye 10**, Tier 4'te ayrıca 4 master
 * ve 20 boost parşömeni veriyor (`tier-grant.config.ts`). Yani ödeyen oyuncuya
 * aldığından AZI gösteriliyordu; istemci gerçeği bilemezdi çünkü satın alma
 * yanıtı yalnız `UserSubscription` satırını döndürüyordu.
 *
 * Eksik-iddia da bir yanlış beyandır — fazla-iddia kadar. Tek doğru kaynak
 * grant'ı uygulayan koddur; özet o koddan doğar, ayrı bir tablodan değil.
 */
export interface GrantSummary {
  p1x: string;
  gold: number;
  /** GOLD hariç her satır (parşömen + teçhizat + master), verilen SEVİYESİYLE. */
  items: Array<{ itemCode: string; quantity: number; level: number }>;
}

/** İçerikten özet — `applyGrantContent`in AYNI alanlarından okur (drift imkânsız). */
function summarize(content: TierGrantContent): GrantSummary {
  const items: GrantSummary['items'] = [];
  if (content.boostScrolls > 0) {
    items.push({ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: content.boostScrolls, level: 0 });
  }
  if (content.copyScrolls > 0) {
    items.push({ itemCode: 'REFINEMENT_COPY_SCROLL', quantity: content.copyScrolls, level: 0 });
  }
  for (const line of [...content.equipment, ...content.masters]) {
    items.push({ itemCode: line.itemCode, quantity: line.quantity, level: line.level });
  }
  return { p1x: content.p1x, gold: content.gold, items };
}

/**
 * Bir kullanıcıya tier seviyesine göre grant uygular. Idempotent.
 * Zaten log'lanmış (subscriptionId, reason, monthIndex) kombinasyonu için noop.
 *
 * Dönüş: fiilen uygulanan içeriğin özeti — idempotent atlamada `null`
 * (hiçbir şey verilmedi, dolayısıyla gösterilecek teslim de yok).
 */
export async function grantTierRewards(
  userId: string,
  tierLevel: TierLevel,
  ctx: GrantContext,
  tx: Prisma.TransactionClient,
): Promise<GrantSummary | null> {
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
    return null;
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

  return summarize(content);
}

// KALKAN §6-9 (2026-08-09) — grantStarterPack SÖKÜLDÜ: çağıranı yoktu ve
// STARTER_PACK_GRANT (gold:100) ile canlı starter paketinin PackDefinition
// içeriği İKİ FARKLI GERÇEKTİ (iç tutarlılık ihlalinin kod düzeyi — H6'nın
// uyuyan sınıfı). Tek gerçek: PackDefinition; paket teslimi purchase PACK
// yolundan akar.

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
