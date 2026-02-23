const mockFindExpiredOrders = jest.fn();
const mockCancelMarketOrderBySystem = jest.fn();
const mockSendNotificationEvent = jest.fn();

jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: {
    marketOrder: {
      findMany: (...args: unknown[]) => mockFindExpiredOrders(...args),
    },
  },
}));

jest.mock('../../src/features/marketplace/order/market.order.service', () => ({
  cancelMarketOrderBySystem: (...args: unknown[]) => mockCancelMarketOrderBySystem(...args),
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  sendNotificationEvent: (...args: unknown[]) => mockSendNotificationEvent(...args),
}));

import { processExpiredMarketOrders } from '../../src/jobs/market.order.expiration.job';

describe('processExpiredMarketOrders', () => {
  beforeEach(() => {
    mockFindExpiredOrders.mockReset();
    mockCancelMarketOrderBySystem.mockReset();
    mockSendNotificationEvent.mockReset();
  });

  it('cancels expired open orders and sends notifications only for cancelled ones', async () => {
    mockFindExpiredOrders
      .mockResolvedValueOnce([
        {
          id: 'order-1',
          userId: 'user-1',
          side: 'SELL',
          quantity: 2,
          price: { toString: () => '12.5' },
          expiresAt: new Date('2026-01-01T00:00:00.000Z'),
          tradePair: {
            baseItem: { name: 'Gold' },
            quoteAsset: 'USD',
            quoteItem: null,
          },
        },
        {
          id: 'order-2',
          userId: 'user-2',
          side: 'BUY',
          quantity: 1,
          price: { toString: () => '9.1' },
          expiresAt: new Date('2026-01-01T00:00:00.000Z'),
          tradePair: {
            baseItem: { name: 'Silver' },
            quoteAsset: 'ITEM',
            quoteItem: { name: 'Copper' },
          },
        },
      ])
      .mockResolvedValueOnce([]);

    mockCancelMarketOrderBySystem.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    mockSendNotificationEvent.mockResolvedValue(undefined);

    const result = await processExpiredMarketOrders();

    expect(result).toEqual({
      scanned: 2,
      cancelled: 1,
      notified: 1,
    });

    expect(mockCancelMarketOrderBySystem).toHaveBeenCalledTimes(2);
    expect(mockCancelMarketOrderBySystem).toHaveBeenNthCalledWith(1, 'order-1', expect.any(Date));
    expect(mockCancelMarketOrderBySystem).toHaveBeenNthCalledWith(2, 'order-2', expect.any(Date));

    expect(mockSendNotificationEvent).toHaveBeenCalledTimes(1);
    expect(mockSendNotificationEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        templateKey: 'marketplace_order_expired',
        data: expect.objectContaining({
          orderId: 'order-1',
          pair: 'Gold/USD',
        }),
      }),
    );
  });
});
