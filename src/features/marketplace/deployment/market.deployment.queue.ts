import { Queue } from 'bullmq';
import { redisOptions } from '../../../core/config/redis';

export const MARKET_ORDER_QUEUE_NAME = 'market-order-queue';

export const marketOrderQueue = new Queue(MARKET_ORDER_QUEUE_NAME, {
  connection: redisOptions,
});

export interface MarketOrderJobData {
  orderId: string;
  techNetworkId: string;
}
