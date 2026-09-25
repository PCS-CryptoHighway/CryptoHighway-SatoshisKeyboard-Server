import { Queue } from 'bullmq';
import { bullmqUrlConnection } from '../../../core/config/bullmq';

export const MARKET_ORDER_QUEUE_NAME = 'market-order-queue';

export const marketOrderQueue = new Queue(MARKET_ORDER_QUEUE_NAME, {
  connection: bullmqUrlConnection,
});

export interface MarketOrderJobData {
  orderId: string;
  techNetworkId: string;
}
