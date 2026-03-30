/**
 * @module wallet.strategy
 * @description Barbell Strategy risk calculation utilities.
 *
 * BARBELL mode:  Manual trading allowed, max 10% of total wallet balance.
 * SIGNAL_FOLLOW: Manual trading blocked, signals use 100% of balance.
 */
import { Decimal } from '@prisma/client/runtime/library';
import { PositionStatus, OrderSource } from '@prisma/client';
import prisma from '../../core/config/db';

/** Risk cap for manual market positions in BARBELL mode (10%). */
const BARBELL_RISK_PERCENT = new Decimal(0.10);

/**
 * Calculates the maximum USD that can be allocated to manual market positions.
 * @param totalBalance - Total wallet usdBalance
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
  const openMarketPositions = await prisma.position.findMany({
    where: {
      userId,
      status: PositionStatus.OPEN,
      source: { not: OrderSource.SIGNAL },
    },
    select: { marginUsd: true },
  });

  return openMarketPositions.reduce(
    (sum, p) => sum.plus(p.marginUsd),
    new Decimal(0),
  );
};

/**
 * Calculates remaining USD a user can allocate to manual market positions.
 * @param userId - User ID
 * @param totalBalance - Total wallet usdBalance (free balance + reserved)
 * @returns Available margin for new market positions
 */
export const getAvailableMarketMargin = async (
  userId: string,
  totalBalance: Decimal,
): Promise<Decimal> => {
  const usedMargin = await getOpenMarketMarginUsed(userId);
  const maxRisk = getMaxMarketRisk(totalBalance);
  return Decimal.max(maxRisk.minus(usedMargin), new Decimal(0));
};
