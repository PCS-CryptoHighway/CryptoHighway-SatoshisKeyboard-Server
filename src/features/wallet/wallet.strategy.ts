/**
 * @module wallet.strategy
 * @description Barbell Strategy risk calculation utilities.
 *
 * BARBELL mode:  Manual trading allowed, max 10% of total wallet balance.
 * SIGNAL_FOLLOW: Manual trading blocked, signals use 100% of balance.
 *
 * Total capital includes: Wallet.usdBalance + Wallet.usdReserved + ALL open position margins (SIGNAL included).
 */
import { Decimal } from '@prisma/client/runtime/library';
import { PositionStatus, OrderSource } from '@prisma/client';
import prisma from '../../core/config/db';

/** Risk cap for manual market positions in BARBELL mode (10%). */
const BARBELL_RISK_PERCENT = new Decimal(0.10);

/**
 * Calculates total capital: free balance + reserved + all open position margins (including SIGNAL).
 */
export const getTotalCapital = async (userId: string): Promise<Decimal> => {
  const wallet = await prisma.wallet.findUnique({
    where: { userId },
    select: { usdBalance: true, usdReserved: true },
  });
  if (!wallet) return new Decimal(0);

  const allOpenMargin = await prisma.position.aggregate({
    where: { userId, status: PositionStatus.OPEN },
    _sum: { marginUsd: true },
  });

  return wallet.usdBalance
    .plus(wallet.usdReserved)
    .plus(allOpenMargin._sum.marginUsd ?? 0);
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
