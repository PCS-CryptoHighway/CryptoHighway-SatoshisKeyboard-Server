import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';

const TAX_RATE = 0.10; // 10% burn for inflation control

export const listObject = async (userId: string, userItemId: string, priceP1x: number) => {
  if (priceP1x <= 0) throw new HttpError(400, 'price_must_be_positive');

  const userItem = await prisma.userItem.findFirst({
    where: { id: userItemId, userId },
  });
  if (!userItem) throw new HttpError(404, 'item_not_found');

  const order = await prisma.$transaction(async (tx) => {
    await tx.userItem.delete({ where: { id: userItemId } });

    return tx.exchangeOrder.create({
      data: {
        sellerId: userId,
        userItemId,
        itemId: userItem.itemId,
        priceP1x,
        status: 'LISTED',
      },
    });
  });

  logger.info('[Exchange] listed', { userId, orderId: order.id, priceP1x });
  return order;
};

export const buyObject = async (buyerId: string, orderId: string) => {
  const order = await prisma.exchangeOrder.findUnique({ where: { id: orderId } });
  if (!order || order.status !== 'LISTED') throw new HttpError(404, 'order_not_found');
  if (order.sellerId === buyerId) throw new HttpError(400, 'cannot_buy_own_item');

  const buyerMemoryCore = await prisma.memoryCore.findUnique({ where: { userId: buyerId } });
  if (!buyerMemoryCore || Number(buyerMemoryCore.p1xBalance) < order.priceP1x) {
    throw new HttpError(400, 'insufficient_p1x');
  }

  const taxAmount = Math.floor(order.priceP1x * TAX_RATE);
  const sellerAmount = order.priceP1x - taxAmount;

  const result = await prisma.$transaction(async (tx) => {
    // Deduct from buyer
    await tx.memoryCore.update({
      where: { userId: buyerId },
      data: { p1xBalance: { decrement: order.priceP1x } },
    });

    // Pay seller (minus tax)
    await tx.memoryCore.update({
      where: { userId: order.sellerId },
      data: { p1xBalance: { increment: sellerAmount } },
    });

    // Transfer item to buyer
    await tx.userItem.create({
      data: {
        userId: buyerId,
        itemId: order.itemId,
        level: 0,
      },
    });

    // Mark order completed
    return tx.exchangeOrder.update({
      where: { id: orderId },
      data: { buyerId, status: 'SOLD', soldAt: new Date() },
    });
  });

  logger.info('[Exchange] sold', {
    orderId,
    buyerId,
    sellerId: order.sellerId,
    price: order.priceP1x,
    tax: taxAmount,
  });

  return result;
};
