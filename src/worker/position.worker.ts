import { Spot } from '@binance/spot';

import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { Position, PositionCloseReason, PositionSide, PositionStatus } from '@prisma/client';

import { subscriber } from '../core/config/redis';
import { calculatePnL, logTrackedPositionCount } from '../utils/pnl';
import { closePosition } from '../features/leverage/position/position.service';

const POSITION_CHANGE_CHANNEL = 'positions:change';

const openPositions = new Map<string, Position[]>();

let wsConnection: any = null;
const activeStreams = new Set<string>();

const loadOpenPositions = async () => {
  logger.info('[PositionWorker] Loading open positions from DB...');
  try {
    const positionsFromDb = await prisma.position.findMany({
      where: { status: PositionStatus.OPEN },
    });

    openPositions.clear();

    for (const pos of positionsFromDb) {
      const symbol = pos.symbol;
      if (!openPositions.has(symbol)) {
        openPositions.set(symbol, []);
      }
      openPositions.get(symbol)!.push(pos);
    }

    logger.info(`[PositionWorker] Loaded ${positionsFromDb.length} positions initially.`);
    logTrackedPositionCount(openPositions);

    return Array.from(openPositions.keys());
  } catch (error) {
    logger.error('[PositionWorker] Failed to load positions:', error);
    return [];
  }
};

const upsertPositionInCache = (pos: Position) => {
  const position = {
    ...pos,
    entryPrice: new Decimal(pos.entryPrice),
    marginUsd: new Decimal(pos.marginUsd),
    stopLossPrice: pos.stopLossPrice ? new Decimal(pos.stopLossPrice) : null,
    takeProfitPrice: pos.takeProfitPrice ? new Decimal(pos.takeProfitPrice) : null,
  };

  if (!wsConnection) {
    logger.warn('[PositionWorker] WS Connection not ready, skipping cache upsert.');
    return;
  }

  logger.info(
    `[PositionWorker] Upserting position ${position.id} in cache (Symbol: ${position.symbol}, Status: ${position.status})`,
  );
  const symbol = position.symbol;
  const streamName = `${symbol.toLowerCase()}@bookTicker`;

  const currentPositions = openPositions.get(symbol) || [];
  const filteredPositions = currentPositions.filter(p => p.id !== position.id);

  if (position.status === PositionStatus.OPEN) {
    filteredPositions.push(position);
  }

  if (filteredPositions.length > 0) {
    openPositions.set(symbol, filteredPositions);

    if (!activeStreams.has(streamName) && position.status === PositionStatus.OPEN) {
      logger.info(`[PositionWorker] New symbol detected: ${symbol}. Subscribing...`);
      const stream = wsConnection.bookTicker({ symbol: symbol.toLowerCase() });
      stream.on('message', (data: any) => handlePriceMessage(data));
      activeStreams.add(streamName);
    }
  } else {
    openPositions.delete(symbol);
    if (activeStreams.has(streamName)) {
      logger.info(
        `[PositionWorker] No more positions for ${symbol}. Unsubscribing (from cache)...`,
      );
      activeStreams.delete(streamName);
    }
  }
};

const closePositionInWorker = async (
  pos: Position,
  closePrice: Decimal,
  reason: PositionCloseReason,
) => {
  const positionsForSymbol = openPositions.get(pos.symbol);
  if (!positionsForSymbol || !positionsForSymbol.find(p => p.id === pos.id)) {
    return;
  }
  const updatedPositions = positionsForSymbol.filter(p => p.id !== pos.id);
  if (updatedPositions.length > 0) {
    openPositions.set(pos.symbol, updatedPositions);
  } else {
    openPositions.delete(pos.symbol);
    activeStreams.delete(`${pos.symbol.toLowerCase()}@bookTicker`);
    logger.info(`[PositionWorker] Removed last position for ${pos.symbol} from cache.`);
  }
  logTrackedPositionCount(openPositions);

  logger.info(`[PositionWorker] Triggering close for position ${pos.id}. Reason: ${reason}`);
  try {
    closePosition({
      positionId: pos.id,
      closePrice: closePrice.toString(),
      closeReason: reason,
      userId: pos.userId,
    });
  } catch (error) {
    logger.error(`[PositionWorker] Error invoking closePosition service for ${pos.id}`, error);
  }
};

const handlePriceMessage = (data: any) => {
  try {
    if (!data.s || !data.b || !data.a) {
      return;
    }
    const symbol = data.s;
    const bidPrice = new Decimal(data.b);
    const askPrice = new Decimal(data.a);
    const midPrice = bidPrice.plus(askPrice).div(2);
    const positionsToCheck = openPositions.get(symbol);
    if (!positionsToCheck || positionsToCheck.length === 0) {
      return;
    }

    const positionsCopy = [...positionsToCheck];
    for (const pos of positionsCopy) {
      const pnl = calculatePnL(pos, midPrice);
      if (pnl.isNegative() && pnl.abs().gte(pos.marginUsd)) {
        closePositionInWorker(pos, midPrice, PositionCloseReason.LIQUIDATION);
        continue;
      }
      if (pos.stopLossPrice) {
        const isLong = pos.side === PositionSide.LONG;
        if (isLong && midPrice.lte(pos.stopLossPrice)) {
          closePositionInWorker(pos, pos.stopLossPrice, PositionCloseReason.STOP_LOSS);
          continue;
        }
        if (!isLong && midPrice.gte(pos.stopLossPrice)) {
          closePositionInWorker(pos, pos.stopLossPrice, PositionCloseReason.STOP_LOSS);
          continue;
        }
      }
      if (pos.takeProfitPrice) {
        const isLong = pos.side === PositionSide.LONG;
        if (isLong && midPrice.gte(pos.takeProfitPrice)) {
          closePositionInWorker(pos, pos.takeProfitPrice, PositionCloseReason.TAKE_PROFIT);
          continue;
        }
        if (!isLong && midPrice.lte(pos.takeProfitPrice)) {
          closePositionInWorker(pos, pos.takeProfitPrice, PositionCloseReason.TAKE_PROFIT);
          continue;
        }
      }
    }
  } catch (error) {
    logger.error('[PositionWorker] Error processing message:', error);
  }
};

export const startPriceWorker = async () => {
  try {
    await subscriber.subscribe(POSITION_CHANGE_CHANNEL, (message, channel) => {
      if (channel === POSITION_CHANGE_CHANNEL) {
        try {
          const position = JSON.parse(message) as Position;
          upsertPositionInCache(position);
        } catch (e) {
          logger.error('[PositionWorker] Failed to parse Redis message', e);
        }
      }
    });
    logger.info(`[PositionWorker] Subscribed to Redis channel: ${POSITION_CHANGE_CHANNEL}`);
  } catch (err) {
    logger.error('[PositionWorker] Failed to subscribe to Redis', err);
    setTimeout(startPriceWorker, 5000);
    return;
  }

  const symbolsToTrack = await loadOpenPositions();

  if (symbolsToTrack.length === 0) {
    logger.warn('[PositionWorker] No open positions to track. Worker will idle.');
  }

  const client = new Spot({
    configurationWebsocketStreams: {},
  });

  logger.info(`[PositionWorker] Connecting to Binance SPOT WebSocket Streams...`);

  try {
    wsConnection = await client.websocketStreams.connect();

    logger.info(
      `[PositionWorker] WebSocket connected. Subscribing to ${symbolsToTrack.length} bookTicker streams...`,
    );

    for (const symbol of symbolsToTrack) {
      const streamName = `${symbol.toLowerCase()}@bookTicker`;
      if (activeStreams.has(streamName)) continue;

      const stream = wsConnection.bookTicker({ symbol: symbol.toLowerCase() });
      stream.on('message', (data: any) => handlePriceMessage(data));

      activeStreams.add(streamName);
      logger.info(`[PositionWorker] Subscribed to ${streamName}`);
    }
  } catch (error) {
    logger.error('[PositionWorker] WebSocket connection failed:', error);
    logger.info('[PositionWorker] Retrying connection in 5 seconds...');
    setTimeout(startPriceWorker, 5000);
  }
};
