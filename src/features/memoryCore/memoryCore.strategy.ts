/**
 * @module memoryCore.strategy
 * @description Barbell Strategy risk calculation utilities.
 *
 * BARBELL mode:  Manual trading allowed, max 10% of total memoryCore balance.
 * MISSION_FOLLOW: Manual trading blocked, signals use 100% of balance.
 *
 * Total capital includes: sum(poolBalances.p1xBalance) + sum(poolBalances.p1xReserved) + ALL open position margins.
 */
import { Decimal } from '@prisma/client/runtime/library';
import { ActiveMissionStatus, DeploymentSource } from '@prisma/client';
import prisma from '../../core/config/db';

/** Risk cap for manual market positions in BARBELL mode (10%). */
const BARBELL_RISK_PERCENT = new Decimal(0.10);

/**
 * Calculates total capital: free balance + reserved + all open position margins (including SIGNAL).
 * Uses poolBalances relation since MemoryCore model does not have top-level p1xBalance/p1xReserved.
 */
export const getTotalCapital = async (userId: string): Promise<Decimal> => {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) return new Decimal(0);

  const p1xBalance = memoryCore.poolBalances.reduce(
    (sum, pb) => sum.plus(pb.p1xBalance),
    new Decimal(0),
  );
  const p1xReserved = memoryCore.poolBalances.reduce(
    (sum, pb) => sum.plus(pb.p1xReserved),
    new Decimal(0),
  );

  const allOpenMargin = await prisma.activeMission.aggregate({
    where: { userId, status: ActiveMissionStatus.OPEN },
    _sum: { baseEnergy: true },
  });

  return p1xBalance
    .plus(p1xReserved)
    .plus(allOpenMargin._sum.baseEnergy ?? 0);
};

/**
 * Calculates the maximum USD that can be allocated to manual market positions.
 * @param totalBalance - Total capital (free + reserved + all open margins)
 * @returns Max USD for market risk
 */
export const getMaxMarketRisk = (totalBalance: Decimal): Decimal => {
  return totalBalance.mul(BARBELL_RISK_PERCENT).floor();
};

/**
 * Returns the total margin currently locked in non-signal open positions.
 * @param userId - User ID
 */
export const getOpenMarketMarginUsed = async (userId: string): Promise<Decimal> => {
  const openMarketPositions = await prisma.activeMission.findMany({
    where: {
      userId,
      status: ActiveMissionStatus.OPEN,
      source: { not: DeploymentSource.MISSION },
    },
    select: { baseEnergy: true },
  });

  return openMarketPositions.reduce(
    (sum, p) => sum.plus(p.baseEnergy),
    new Decimal(0),
  );
};

/**
 * Calculates remaining USD a user can allocate to manual market positions.
 * Uses total capital (including signal positions) for the 10% base.
 */
export const getAvailableMarketMargin = async (
  userId: string,
): Promise<Decimal> => {
  const totalCapital = await getTotalCapital(userId);
  const usedMargin = await getOpenMarketMarginUsed(userId);
  const maxRisk = getMaxMarketRisk(totalCapital);
  return Decimal.max(maxRisk.minus(usedMargin), new Decimal(0));
};
