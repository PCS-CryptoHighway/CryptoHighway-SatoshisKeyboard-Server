import prisma from '../../core/config/db';
import { Decimal } from '@prisma/client/runtime/library';
import logger from '../../core/config/logger';

const MAX_OFFLINE_HOURS = 12;
const P1X_PER_HOUR = 1_500_000;

export const claimPassiveHarvest = async (userId: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error('user_not_found');

  const now = new Date();
  const lastLogin = user.updatedAt || user.createdAt;
  const diffMs = now.getTime() - lastLogin.getTime();
  const offlineHours = Math.min(diffMs / (1000 * 60 * 60), MAX_OFFLINE_HOURS);

  if (offlineHours < 0.01) {
    return { claimed: false, amount: '0', offlineHours: 0 };
  }

  const amount = new Decimal(Math.floor(offlineHours * P1X_PER_HOUR));

  const memoryCore = await prisma.memoryCore.findUnique({ where: { userId } });
  if (!memoryCore) throw new Error('memoryCore_not_found');

  await prisma.memoryCore.update({
    where: { userId },
    data: { p1xBalance: { increment: amount } },
  });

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
};
