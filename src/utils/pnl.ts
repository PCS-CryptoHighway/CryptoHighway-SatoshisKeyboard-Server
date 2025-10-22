import { Decimal } from '@prisma/client/runtime/library';
import { Position, PositionSide } from '@prisma/client';
import logger from '../core/config/logger';

export const calculatePnL = (pos: Position, currentPrice: Decimal): Decimal => {
  const positionSize = pos.marginUsd.times(pos.leverage).div(pos.entryPrice);
  let pnl: Decimal;
  if (pos.side === PositionSide.LONG) {
    pnl = currentPrice.minus(pos.entryPrice).times(positionSize);
  } else {
    pnl = pos.entryPrice.minus(currentPrice).times(positionSize);
  }
  return pnl;
};

export const logTrackedPositionCount = (openPositions: Map<string, Position[]>) => {
  let count = 0;
  openPositions.forEach(positions => {
    count += positions.length;
  });
  logger.info(
    `[PositionWorker] Currently tracking ${count} open positions across ${openPositions.size} symbols.`,
  );
};
