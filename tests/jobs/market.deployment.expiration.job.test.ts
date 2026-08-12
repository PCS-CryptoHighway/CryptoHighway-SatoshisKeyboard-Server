/**
 * MARKETPLACE EXPIRY JOB — saf birim testi (DB yok).
 *
 * KARAR: (a) ONAR. Test edilen iş DURUYOR, yalnız modül/model adları değişti
 * (`a30a24c` RPG refactor'ü test'in `jest.mock` yollarını güncellemedi):
 *   src/features/marketplace/order/market.order.service
 *     → .../deployment/market.deployment.service
 *   `cancelMarketOrderBySystem` → `cancelMarketDeploymentBySystem`
 *   src/jobs/market.order.expiration.job → market.deployment.expiration.job
 *   prisma.marketOrder → prisma.marketDeployment
 *   order.tradePair    → order.techNetwork
 *   quoteAsset 'USD'   → 'P1X'
 * Davranış iddiası aynı: yalnız GERÇEKTEN iptal edilenlere bildirim gider.
 */
const mockFindExpiredOrders = jest.fn();
const mockCancelMarketDeploymentBySystem = jest.fn();
const mockSendNotificationEvent = jest.fn();

jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: {
    marketDeployment: {
      findMany: (...args: unknown[]) => mockFindExpiredOrders(...args),
    },
  },
}));

jest.mock('../../src/features/marketplace/deployment/market.deployment.service', () => ({
  cancelMarketDeploymentBySystem: (...args: unknown[]) =>
    mockCancelMarketDeploymentBySystem(...args),
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  sendNotificationEvent: (...args: unknown[]) => mockSendNotificationEvent(...args),
}));

import { processExpiredMarketOrders } from '../../src/jobs/market.deployment.expiration.job';

describe('processExpiredMarketOrders', () => {
  beforeEach(() => {
    mockFindExpiredOrders.mockReset();
    mockCancelMarketDeploymentBySystem.mockReset();
    mockSendNotificationEvent.mockReset();
  });

  it('süresi dolan AÇIK emirleri iptal eder; bildirimi YALNIZ gerçekten iptal edilene gönderir', async () => {
    mockFindExpiredOrders
      .mockResolvedValueOnce([
        {
          id: 'order-1',
          userId: 'user-1',
          side: 'SELL',
          quantity: 2,
          price: { toString: () => '12.5' },
          expiresAt: new Date('2026-01-01T00:00:00.000Z'),
          techNetwork: {
            baseItem: { name: 'Gold' },
            quoteAsset: 'P1X',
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
          techNetwork: {
            baseItem: { name: 'Silver' },
            quoteAsset: 'ITEM',
            quoteItem: { name: 'Copper' },
          },
        },
      ])
      .mockResolvedValueOnce([]);

    // order-1 gerçekten iptal edildi, order-2 (yarışı kaybetti) EDİLMEDİ.
    mockCancelMarketDeploymentBySystem.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    mockSendNotificationEvent.mockResolvedValue(undefined);

    const result = await processExpiredMarketOrders();

    expect(result).toEqual({ scanned: 2, cancelled: 1, notified: 1 });

    expect(mockCancelMarketDeploymentBySystem).toHaveBeenCalledTimes(2);
    expect(mockCancelMarketDeploymentBySystem).toHaveBeenNthCalledWith(
      1,
      'order-1',
      expect.any(Date),
    );
    expect(mockCancelMarketDeploymentBySystem).toHaveBeenNthCalledWith(
      2,
      'order-2',
      expect.any(Date),
    );

    expect(mockSendNotificationEvent).toHaveBeenCalledTimes(1);
    expect(mockSendNotificationEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        templateKey: 'marketplace_order_expired',
        data: expect.objectContaining({ orderId: 'order-1', pair: 'Gold/P1X' }),
      }),
    );
  });

  it('yalnız LIMIT + OPEN/PARTIAL + expiresAt ≤ now taranır (sorgu sözleşmesi)', async () => {
    mockFindExpiredOrders.mockResolvedValueOnce([]);

    await processExpiredMarketOrders();

    expect(mockFindExpiredOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: 'LIMIT',
          status: { in: ['OPEN', 'PARTIAL'] },
          expiresAt: { lte: expect.any(Date) },
        }),
      }),
    );
  });

  it('ITEM quote çiftinde etiket quote ITEM adını taşır', async () => {
    mockFindExpiredOrders
      .mockResolvedValueOnce([
        {
          id: 'o',
          userId: 'u',
          side: 'BUY',
          quantity: 1,
          price: null,
          expiresAt: new Date('2026-01-01T00:00:00.000Z'),
          techNetwork: {
            baseItem: { name: 'Gold' },
            quoteAsset: 'ITEM',
            quoteItem: { name: 'Copper' },
          },
        },
      ])
      .mockResolvedValueOnce([]);
    mockCancelMarketDeploymentBySystem.mockResolvedValue(true);

    await processExpiredMarketOrders();

    expect(mockSendNotificationEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ pair: 'Gold/Copper', price: '-' }),
      }),
    );
  });

  it('bir emir patlarsa job DEVAM eder (kalanlar işlenir)', async () => {
    mockFindExpiredOrders
      .mockResolvedValueOnce([
        {
          id: 'boom',
          userId: 'u1',
          side: 'SELL',
          quantity: 1,
          price: { toString: () => '1' },
          expiresAt: new Date(),
          techNetwork: { baseItem: { name: 'A' }, quoteAsset: 'P1X', quoteItem: null },
        },
        {
          id: 'ok',
          userId: 'u2',
          side: 'SELL',
          quantity: 1,
          price: { toString: () => '1' },
          expiresAt: new Date(),
          techNetwork: { baseItem: { name: 'B' }, quoteAsset: 'P1X', quoteItem: null },
        },
      ])
      .mockResolvedValueOnce([]);

    mockCancelMarketDeploymentBySystem
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce(true);

    const result = await processExpiredMarketOrders();

    expect(result).toEqual({ scanned: 2, cancelled: 1, notified: 1 });
    expect(mockSendNotificationEvent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u2' }),
    );
  });

  /**
   * N-25 (2026-08-11) — SONSUZ DÖNGÜ KAPISI.
   *
   * `while (true)` her turda AYNI filtreyi aynı sırayla sorguluyor. Bir emrin
   * iptali KALICI olarak başarısız olursa o emir filtreden düşmez; dolu bir
   * partinin tamamı ısrarla başarısız olursa `< BATCH_SIZE` kapısı ASLA
   * tetiklenmez ve iş sonsuza kadar döner — her 5 dakikada bir, DB'yi döverek.
   *
   * Bu test o senaryoyu birebir kurar: `findMany` HER ÇAĞRIDA dolu bir parti
   * (100) döndürür ve HER iptal reddedilir. Kapı yoksa test zaman aşımına
   * uğrar; kapı varsa tur tek partide durur.
   */
  it('DOLU PARTİ SIFIR İLERLEME ÜRETİRSE TUR DURUR (sonsuz döngü kapısı)', async () => {
    const fullBatch = Array.from({ length: 100 }, (_, i) => ({
      id: `stuck-${i}`,
      userId: `u${i}`,
      side: 'SELL',
      quantity: 1,
      price: { toString: () => '1' },
      expiresAt: new Date(),
      techNetwork: { baseItem: { name: 'A' }, quoteAsset: 'P1X', quoteItem: null },
    }));

    // Filtre HİÇ daralmıyor — sıkışmış emirler her sorguda geri geliyor.
    mockFindExpiredOrders.mockResolvedValue(fullBatch);
    // Hiçbiri iptal edilemiyor (kalıcı DB arızası taklidi).
    mockCancelMarketDeploymentBySystem.mockRejectedValue(new Error('db down'));

    const result = await processExpiredMarketOrders();

    // Tek parti tarandı ve durdu — ikinci tur YOK.
    expect(result).toEqual({ scanned: 100, cancelled: 0, notified: 0 });
    expect(mockFindExpiredOrders).toHaveBeenCalledTimes(1);
  }, 15000);

  it('`didCancel === false` dalı da ilerleme SAYILMAZ', async () => {
    const fullBatch = Array.from({ length: 100 }, (_, i) => ({
      id: `noop-${i}`,
      userId: `u${i}`,
      side: 'SELL',
      quantity: 1,
      price: { toString: () => '1' },
      expiresAt: new Date(),
      techNetwork: { baseItem: { name: 'A' }, quoteAsset: 'P1X', quoteItem: null },
    }));
    mockFindExpiredOrders.mockResolvedValue(fullBatch);
    mockCancelMarketDeploymentBySystem.mockResolvedValue(false);

    const result = await processExpiredMarketOrders();

    expect(result).toEqual({ scanned: 100, cancelled: 0, notified: 0 });
    expect(mockFindExpiredOrders).toHaveBeenCalledTimes(1);
  }, 15000);
});
