import { MarketDeploymentStatus, NotificationTopic } from '@prisma/client';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { sendNotificationEvent } from '../features/notification/notification.queue';
import { cancelMarketDeploymentBySystem } from '../features/marketplace/deployment/market.deployment.service';
import { emirMiktarMetni } from '../features/marketplace/coin-emri';

const EXPIRED_ORDER_BATCH_SIZE = 100;

const buildPairLabel = (order: {
  techNetwork: { baseItem: { name: string }; quoteAsset: 'P1X' | 'ITEM'; quoteItem: { name: string } | null };
}) => {
  const quoteName =
    order.techNetwork.quoteAsset === 'P1X' ? '$' : order.techNetwork.quoteItem?.name ?? 'ITEM'; // P1X adı görünmez (h.34)
  return `${order.techNetwork.baseItem.name}/${quoteName}`;
};

export const processExpiredMarketOrders = async () => {
  const now = new Date();
  let scanned = 0;
  let cancelled = 0;
  let notified = 0;

  logger.info('marketOrder.expire.job.start', { now: now.toISOString() });

  while (true) {
    const expiredOrders = await prisma.marketDeployment.findMany({
      where: {
        type: 'LIMIT',
        status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
        expiresAt: { lte: now },
      },
      include: {
        techNetwork: {
          include: {
            baseItem: true,
            quoteItem: true,
          },
        },
      },
      orderBy: [{ expiresAt: 'asc' }, { createdAt: 'asc' }],
      take: EXPIRED_ORDER_BATCH_SIZE,
    });

    if (expiredOrders.length === 0) {
      break;
    }

    scanned += expiredOrders.length;
    // N-25: bu turda GERÇEKTEN ilerleme oldu mu? (aşağıdaki sonsuz-döngü kapısı)
    let progressedThisBatch = 0;

    for (const order of expiredOrders) {
      try {
        const didCancel = await cancelMarketDeploymentBySystem(order.id, now);
        if (!didCancel) continue;

        cancelled += 1;
        progressedThisBatch += 1;

        await sendNotificationEvent({
          userId: order.userId,
          topic: NotificationTopic.MARKETPLACE,
          templateKey: 'marketplace_order_expired',
          data: {
            orderId: order.id,
            pair: buildPairLabel(order),
            side: order.side,
            quantity: emirMiktarMetni(order),
            price: order.price?.toString() ?? '-',
            expiresAt: order.expiresAt?.toISOString() ?? '',
          },
        });
        notified += 1;
      } catch (error) {
        logger.error('marketOrder.expire.job.order.error', {
          orderId: order.id,
          error,
        });
      }
    }

    // ═══ N-25 (2026-08-11) — SONSUZ DÖNGÜ KAPISI ═══
    //
    // `while (true)` her turda AYNI filtreyi (OPEN/PARTIAL + expiresAt<=now)
    // aynı `orderBy` ile yeniden sorguluyor. Bir emrin iptali kalıcı olarak
    // başarısız olursa — `cancelMarketDeploymentBySystem` HttpError dışındaki
    // her hatayı yeniden fırlatıyor (`:462-465`), üstteki `catch` yutup
    // `continue` diyor — o emir filtreden DÜŞMÜYOR. Dolu bir partinin
    // tamamı ısrarla başarısız olursa döngü **hiç bitmez**: `< BATCH_SIZE`
    // kapısı asla tetiklenmez, iş her 5 dakikada bir DB'yi döver.
    // (`didCancel === false` dalı da aynı sonucu verir.)
    //
    // Kural: dolu bir parti SIFIR ilerleme ürettiyse tur durur ve bunu
    // GÜRÜLTÜYLE söyler. Sessizce dönmeye devam etmek, arızayı görünmez
    // kılmanın en pahalı biçimidir.
    if (progressedThisBatch === 0) {
      logger.error('marketOrder.expire.job.no_progress', {
        batchSize: expiredOrders.length,
        scanned,
        cancelled,
        firstOrderId: expiredOrders[0]?.id,
      });
      break;
    }

    if (expiredOrders.length < EXPIRED_ORDER_BATCH_SIZE) {
      break;
    }
  }

  logger.info('marketOrder.expire.job.finish', {
    scanned,
    cancelled,
    notified,
  });

  return { scanned, cancelled, notified };
};
