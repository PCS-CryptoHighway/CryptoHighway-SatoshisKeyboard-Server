import prisma from '../../core/config/db';
import { Decimal } from '@prisma/client/runtime/library';
import logger from '../../core/config/logger';

const MAX_OFFLINE_HOURS = 12;
const P1X_PER_HOUR = 1_500_000;

export const claimPassiveHarvest = async (userId: string) => {
  const now = new Date();

  return await prisma.$transaction(async tx => {
    const memoryCore = await tx.memoryCore.findUnique({ where: { userId } });
    if (!memoryCore) throw new Error('memoryCore_not_found');

    // Baseline = son tycoon claim'i; hiç claim yoksa hesap (memoryCore) oluşturulma anı.
    // ÖNCE user.updatedAt'e bakılıyordu; o claim'de DEĞİŞMEDİĞİ için aynı offline periyot
    // tekrar tekrar claim edilip sınırsız P1X basılabiliyordu (audit CRITICAL).
    const baseline = memoryCore.lastTycoonClaimAt ?? memoryCore.createdAt;
    const diffMs = now.getTime() - baseline.getTime();
    const offlineHours = Math.min(diffMs / (1000 * 60 * 60), MAX_OFFLINE_HOURS);

    if (offlineHours < 0.01) {
      return { claimed: false, amount: '0', offlineHours: 0 };
    }

    const amount = new Decimal(Math.floor(offlineHours * P1X_PER_HOUR));

    // Atomik + optimistic guard: baseline (lastTycoonClaimAt) hâlâ okunduğu değerdeyse
    // bakiyeyi artır VE lastTycoonClaimAt'i now'a çek. Eşzamanlı ikinci claim 0 satır
    // günceller → no-op (double-claim engeli).
    const updated = await tx.memoryCore.updateMany({
      where: { userId, lastTycoonClaimAt: memoryCore.lastTycoonClaimAt },
      data: { p1xBalance: { increment: amount }, lastTycoonClaimAt: now },
    });

    if (updated.count === 0) {
      logger.warn('[Tycoon] concurrent claim ignored', { userId });
      return { claimed: false, amount: '0', offlineHours: 0 };
    }

    logger.info('[Tycoon] passive harvest claimed', {
      userId,
      amount: amount.toString(),
      offlineHours: offlineHours.toFixed(2),
    });

    return {
      claimed: true,
      amount: amount.toString(),
      offlineHours: Math.round(offlineHours * 100) / 100,
    };
  });
};
