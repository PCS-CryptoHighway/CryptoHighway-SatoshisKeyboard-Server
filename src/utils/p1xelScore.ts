import { Decimal } from '@prisma/client/runtime/library';
import { ActiveMission, DeploymentSide } from '@prisma/client';
import logger from '../core/config/logger';

export const calculatePnL = (pos: ActiveMission, currentPrice: Decimal): Decimal => {
  const positionSize = pos.baseEnergy.times(pos.powerMultiplier).div(pos.deploymentIndex);
  let pnl: Decimal;
  if (pos.side === DeploymentSide.ATTACK) {
    // ATTACK = fiyat düşerse kazanç (eski SHORT)
    pnl = pos.deploymentIndex.minus(currentPrice).times(positionSize);
  } else {
    // REINFORCE = fiyat yükselirse kazanç (eski LONG)
    pnl = currentPrice.minus(pos.deploymentIndex).times(positionSize);
  }
  return pnl;
};

export const logTrackedPositionCount = (openPositions: Map<string, ActiveMission[]>) => {
  let count = 0;
  openPositions.forEach(positions => {
    count += positions.length;
  });
  logger.info(
    `[PositionWorker] Currently tracking ${count} open positions across ${openPositions.size} symbols.`,
  );
};
