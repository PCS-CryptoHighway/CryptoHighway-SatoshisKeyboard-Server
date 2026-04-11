import { Worker, Job } from 'bullmq';
import { redisOptions } from '../core/config/redis';
import logger from '../core/config/logger';
import prisma from '../core/config/db';
import { NotificationTopic } from '@prisma/client';
import {
  MARKET_ORDER_QUEUE_NAME,
  MarketOrderJobData,
} from '../features/marketplace/deployment/market.deployment.queue';
import { matchOrder } from '../features/marketplace/engine/matching.engine';
import { sendNotificationEvent } from '../features/notification/notification.queue';

export class MarketDeploymentWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker<MarketOrderJobData>(
      MARKET_ORDER_QUEUE_NAME,
      async (job: Job<MarketOrderJobData>) => {
        await this.processJob(job);
      },
      {
        connection: redisOptions,
        concurrency: 5, // Process 5 orders concurrently
        limiter: {
          max: 100,
          duration: 1000,
        },
      },
    );

    this.worker.on('completed', job => {
      logger.info(`[MarketDeploymentWorker] Job ${job.id} completed`, { orderId: job.data.orderId });
    });

    this.worker.on('failed', (job, err) => {
      logger.error(`[MarketDeploymentWorker] Job ${job?.id} failed`, {
        orderId: job?.data.orderId,
        err: err.message,
      });
    });
  }

  public async start() {
    logger.info('[MarketDeploymentWorker] Started');
  }

  private async processJob(job: Job<MarketOrderJobData>) {
    const { orderId, techNetworkId } = job.data;
    const BATCH_SIZE = 50;
    let hasMore = true;
    let loopCount = 0;

    logger.info('[MarketDeploymentWorker] Processing order', { orderId });

    try {
      while (hasMore) {
        // Sonsuz döngü koruması (örn: 100.000 işlem / 50 = 2000 döngü)
        if (loopCount > 5000) {
          logger.warn('[MarketDeploymentWorker] Max loop count reached, pausing job', { orderId });
          // Job'ı daha sonra tekrar denemek üzere bitir veya yeni bir job oluştur
          // Şimdilik sadece logluyoruz, production'da 'delayed' job atılabilir.
          break;
        }

        const result = await prisma.$transaction(
          async tx => {
            const order = await tx.marketDeployment.findUnique({ where: { id: orderId } });
            if (!order || order.status === 'FILLED' || order.status === 'CANCELLED') {
              return { hasMore: false, filledOrderIds: [] as string[] }; // Order bitti veya yok
            }
            if (order.expiresAt && order.expiresAt <= new Date()) {
              logger.info('[MarketDeploymentWorker] Order is expired, skipping match', { orderId });
              return { hasMore: false, filledOrderIds: [] as string[] };
            }

            const tradePair = await tx.techNetwork.findUnique({ where: { id: techNetworkId } });
            if (!tradePair) {
              logger.warn('[MarketDeploymentWorker] Trade pair not found', { techNetworkId });
              return { hasMore: false, filledOrderIds: [] as string[] };
            }

            // Run matching engine for ONE batch
            // hasMore: true dönerse, hala eşleşecek emir var demektir.
            // Bir sonraki turda yeni transaction ile devam ederiz.
            return await matchOrder(tx, order, tradePair, BATCH_SIZE);
          },
          {
            timeout: 10000, // Her batch için 10sn süre yeterli
            maxWait: 5000,
          },
        );

        hasMore = result.hasMore;
        if (result.filledOrderIds.length) {
          await this.notifyFilledOrders(result.filledOrderIds);
        }
        loopCount++;

        // Kısa bir mola (CPU/DB nefes alsın)
        if (hasMore) {
          await new Promise(r => setTimeout(r, 50));
        }
      }

      logger.info('[MarketDeploymentWorker] Order processing complete', { orderId, loopCount });
    } catch (error) {
      logger.error('[MarketDeploymentWorker] Error processing order', { orderId, error });
      throw error;
    }
  }

  public async close() {
    await this.worker.close();
  }

  private async notifyFilledOrders(orderIds: string[]) {
    const uniqueOrderIds = Array.from(new Set(orderIds));
    if (!uniqueOrderIds.length) return;

    const orders = await prisma.marketDeployment.findMany({
      where: {
        id: { in: uniqueOrderIds },
        status: 'FILLED',
      },
      select: {
        id: true,
        userId: true,
        side: true,
        quantity: true,
        filledQuantity: true,
        techNetworkId: true,
      },
    });

    for (const order of orders) {
      try {
        await sendNotificationEvent({
          userId: order.userId,
          topic: NotificationTopic.MARKETPLACE,
          templateKey: 'marketplace_order_filled',
          data: {
            orderId: order.id,
            techNetworkId: order.techNetworkId,
            side: order.side,
            quantity: String(order.quantity),
            filledQuantity: String(order.filledQuantity),
          },
        });
      } catch (error) {
        logger.error('[MarketDeploymentWorker] failed to enqueue filled notification', {
          orderId: order.id,
          error,
        });
      }
    }
  }
}
