/**
 * EMİR İPTALİ — tek yol (Blok 425a · DERSLER KARAR 130 c).
 *
 * Emir sahibinin iptali, sistem iptali (`cancelMarketDeploymentBySystem`) ve
 * eşleştirmede stok tutmayan karşı emrin iptali (`matching.engine.ts`) AYNI
 * fonksiyonu çağırır: rezerv bırakma kuralı tek yerde durur. Gövde
 * `market.deployment.service.ts`ten olduğu gibi taşındı; servis eşleştirme
 * motorunu ithal ettiği için motor servisi ithal edemezdi (döngü).
 */
import {
  MarketDeploymentStatus,
  MarketItemReservationStatus,
  MemoryCoreTransactionType,
  Prisma,
} from '@prisma/client';
import { releaseFunds } from '../../memoryCore/memoryCore.service';

export type MarketDeploymentWithTechNetwork = Prisma.MarketDeploymentGetPayload<{
  include: { techNetwork: true };
}>;

export async function cancelMarketDeploymentTx(
  tx: Prisma.TransactionClient,
  order: MarketDeploymentWithTechNetwork,
  cancelledAt: Date,
): Promise<boolean> {
  const claim = await tx.marketDeployment.updateMany({
    where: {
      id: order.id,
      status: { in: [MarketDeploymentStatus.OPEN, MarketDeploymentStatus.PARTIAL] },
    },
    data: {
      status: MarketDeploymentStatus.CANCELLED,
      cancelledAt,
    },
  });

  if (claim.count === 0) {
    return false;
  }

  // BUY side reservation cleanup
  if (order.side === 'BUY' && order.reservedAmount) {
    if (order.techNetwork.quoteAsset === 'P1X') {
      // reservedAmount field already represents currently locked (remaining) amount.
      // On cancel, release all remaining reservation back to available balance.
      if (order.reservedAmount.gt(0)) {
        await releaseFunds(
          tx,
          {
            userId: order.userId,
            amount: order.reservedAmount,
            pool: 'TERMINAL',
          },
          {
            type: MemoryCoreTransactionType.RELEASE,
            referenceType: 'MARKET_ORDER_CANCEL',
            referenceId: order.id,
            description: 'Market order cancelled — remaining reservation released',
          },
        );
      }
    } else {
      // NOT (audit doğrulama): ITEM rezervasyonu SOFT-lock'tur — oluştururken userItem.quantity
      // DÜŞÜRÜLMEZ, sadece marketItemReservation ile takip edilir (available = quantity − aktif
      // rezervasyon). İptalde CANCELLED yapmak item'ı tekrar available kılar (geri-ekleme
      // GEREKMEZ). P1X ise hard-lock (balance'ta reserve) → releaseFunds ile geri verilir. İki
      // farklı mekanizma, ikisi de doğru ('iptalde sadece P1X doğru' audit'i false-positive).
      await tx.marketItemReservation.updateMany({
        where: {
          marketOrderId: order.id,
          status: MarketItemReservationStatus.ACTIVE,
        },
        data: {
          status: MarketItemReservationStatus.CANCELLED,
        },
      });
    }
  }

  // SELL side base-item reservation cleanup
  if (order.side === 'SELL') {
    await tx.marketItemReservation.updateMany({
      where: {
        marketOrderId: order.id,
        status: MarketItemReservationStatus.ACTIVE,
      },
      data: {
        status: MarketItemReservationStatus.CANCELLED,
      },
    });
  }

  return true;
}
