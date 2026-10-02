import { Worker, Job } from 'bullmq';
import { bullmqUrlConnection } from '../core/config/bullmq';
import logger from '../core/config/logger';
import prisma from '../core/config/db';
import {
  NotificationTopic,
  Prisma,
  MemoryCoreTransactionType,
  MarketDeploymentStatus,
} from '@prisma/client';
import {
  MARKET_ORDER_QUEUE_NAME,
  MarketOrderJobData,
} from '../features/marketplace/deployment/market.deployment.queue';
import { matchOrder } from '../features/marketplace/engine/matching.engine';
import { releaseFunds } from '../features/memoryCore/memoryCore.service';
import { sendNotificationEvent } from '../features/notification/notification.queue';
import { coinEmri, emirDolanYerel, emirMiktarYerel } from '../features/marketplace/coin-emri';

export class MarketDeploymentWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker<MarketOrderJobData>(
      MARKET_ORDER_QUEUE_NAME,
      async (job: Job<MarketOrderJobData>) => {
        await this.processJob(job);
      },
      {
        connection: bullmqUrlConnection,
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

      // MARKET emirleri order book'ta beklemez. Eşleştirme döngüsü FILLED olmadan
      // bittiyse (likidite yetersiz), kalan rezervi iade et + emri terminal yap. Aksi
      // halde kısmi/sıfır dolan MARKET BUY'ın fazla rezerve P1X'i kalıcı kilitlenirdi
      // (audit CRITICAL: fon kaçağı).
      await this.finalizeMarketOrder(orderId, techNetworkId);

      logger.info('[MarketDeploymentWorker] Order processing complete', { orderId, loopCount });
    } catch (error) {
      logger.error('[MarketDeploymentWorker] Error processing order', { orderId, error });
      throw error;
    }
  }

  public async close() {
    await this.worker.close();
  }

  /**
   * MARKET emirleri order book'ta beklemez. Eşleştirme döngüsü FILLED olmadan bittiyse
   * (likidite yetersiz), emrin kalan rezervini (P1X veya ITEM) kullanıcıya iade eder ve
   * emri terminal duruma çeker. matching.engine'in TAM-dolumda yaptığı leftover-release
   * mantığının kısmi/sıfır-dolum karşılığı (audit CRITICAL: fon kaçağı).
   * ⚠️ Deploy öncesi marketplace e2e test edilmeli (BUY/SELL rezerv muhasebesi).
   */
  private async finalizeMarketOrder(orderId: string, techNetworkId: string) {
    try {
      await prisma.$transaction(async tx => {
        const order = await tx.marketDeployment.findUnique({ where: { id: orderId } });
        if (!order || order.type !== 'MARKET') return;
        if (
          order.status === MarketDeploymentStatus.FILLED ||
          order.status === MarketDeploymentStatus.CANCELLED
        ) {
          return;
        }

        const tradePair = await tx.techNetwork.findUnique({ where: { id: techNetworkId } });
        const leftover = order.reservedAmount ?? new Prisma.Decimal(0);

        if (leftover.gt(0) && tradePair) {
          if (order.side === 'BUY' && tradePair.quoteAsset === 'P1X') {
            // Alıcı P1X rezervinin kullanılmayan kısmını iade et (matching.engine ile aynı).
            await releaseFunds(
              tx,
              { userId: order.userId, amount: leftover, pool: 'TERMINAL' },
              {
                type: MemoryCoreTransactionType.RELEASE,
                referenceId: order.id,
                referenceType: 'MARKET_ORDER',
                description: 'MARKET order finalize: unused reservation return',
              },
            );
          } else if (order.reservedItemId) {
            // BUY(quote=ITEM): kullanılmayan rezervasyonu serbest bırak — YALNIZ
            // rezervasyon kaydı. ⚠️ ITEM rezervasyonu SOFT-lock'tur: emir açılırken
            // `userItem.quantity` DÜŞÜRÜLMEDİ, bu yüzden iade için GERİ EKLENMEZ —
            // eklenirse hiç düşülmemiş miktara hard credit olur ve item BASAR.
            // Serbest bırakma = rezervasyon quantity'sini düşürmek
            // (hold = quantity − consumedQuantity). matching.engine.ts'teki tam-dolum
            // leftover dalıyla aynı kural. (P1X dalı yukarıda: kilit HARD olduğu için
            // orada `releaseFunds` şarttır.)
            await tx.marketItemReservation.updateMany({
              where: { marketOrderId: order.id },
              data: { quantity: { decrement: leftover.toNumber() } },
            });
          }
        }

        // KARAR 25 — coin emrinde dolan `filledQuantityE8`de (int4 0'a kilitli).
        const doldu = coinEmri(order) ? (order.filledQuantityE8 ?? 0n) > 0n : order.filledQuantity > 0;
        await tx.marketDeployment.update({
          where: { id: order.id },
          data: {
            reservedAmount: new Prisma.Decimal(0),
            status: doldu ? MarketDeploymentStatus.FILLED : MarketDeploymentStatus.CANCELLED,
            filledAt: new Date(),
          },
        });

        logger.info('[MarketDeploymentWorker] MARKET order finalized', {
          orderId,
          releasedReservation: leftover.toString(),
          finalStatus: doldu ? 'FILLED' : 'CANCELLED',
        });
      });
    } catch (error) {
      logger.error('[MarketDeploymentWorker] finalizeMarketOrder error', { orderId, error });
    }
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
        quantityE8: true,
        filledQuantityE8: true,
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
            // KARAR 52 (i): adet cihazın dilinde (iki dilli harita).
            quantity: emirMiktarYerel(order),
            filledQuantity: emirDolanYerel(order),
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
