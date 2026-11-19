/**
 * X323 — ActiveMissionWorker canlılık nabzı fiyat taramasından AYRI.
 *
 * Kusur: nabız (`health:heartbeat:activeMissionWorker`, TTL 10 sn) yalnız
 * `pollPrices()` içinde yazılıyordu; `start()` ise `GRID_STREAM_ENABLED=false`
 * iken polling kurmadan dönüyordu. Sonuç: sağlam bir süreç `/health`te
 * «missing» (ölü işçi) raporlanıyordu — kalıcı yanlış alarm.
 *
 * Bu süit GRID kapalıyken nabzın (1) hemen, (2) 5 sn'de bir yazıldığını ve
 * (3) `stop()` sonrası sustuğunu çiviler.
 */

// Modül const'ı (`GRID_STREAM_ENABLED`) yüklenirken okunur — import'tan ÖNCE.
process.env.GRID_STREAM_ENABLED = 'false';
process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';

const SERVICE_PATH = '../../src/features/leverage/activeMission/activeMission.service';
const NOTIF_PATH = '../../src/features/notification/notification.queue';
const GRID_PATH = '../../src/features/leverage/data-provider/grid-feed.service';
const WORKER_PATH = '../../src/workers/activeMission.worker';

const KEY = 'health:heartbeat:activeMissionWorker';

describe('X323 ActiveMissionWorker nabzı (GRID_STREAM_ENABLED=false)', () => {
  let worker: any;
  let setEx: jest.Mock;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.resetModules();
    jest.doMock(SERVICE_PATH, () => ({ closeActiveMission: jest.fn() }));
    jest.doMock(NOTIF_PATH, () => ({ sendNotificationEvent: jest.fn().mockResolvedValue(undefined) }));
    jest.doMock(GRID_PATH, () => ({ getQuotedPrice: jest.fn() }));

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ActiveMissionWorker } = require(WORKER_PATH);
    setEx = jest.fn().mockResolvedValue('OK');
    worker = new ActiveMissionWorker({
      prisma: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
      logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() },
      publisher: { publish: jest.fn().mockResolvedValue(0), setEx },
      subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn() },
    });
    await worker.start();
  });

  afterEach(async () => {
    await worker?.stop();
    jest.useRealTimers();
  });

  it('İddia 1: start() sonrası nabız HEMEN bir kez yazılır (anahtar, TTL 10)', () => {
    expect(setEx).toHaveBeenCalledTimes(1);
    expect(setEx).toHaveBeenCalledWith(KEY, 10, expect.any(String));
  });

  it('İddia 2: 5 sn ilerleyince nabız yeniden yazılır', () => {
    jest.advanceTimersByTime(5000);
    expect(setEx).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(5000);
    expect(setEx).toHaveBeenCalledTimes(3);
  });

  it('İddia 3: stop() sonrası ilerletince yeni nabız yok', async () => {
    await worker.stop();
    const sayi = setEx.mock.calls.length;
    jest.advanceTimersByTime(20_000);
    expect(setEx).toHaveBeenCalledTimes(sayi);
    // `writeHeartbeat` `started` korumasıyla susar; timer'ın kendisi de
    // sökülmüş olmalı (X207 kapanış sözleşmesi — sızan interval yok).
    expect(jest.getTimerCount()).toBe(0);
  });

  it('setEx olmayan publisher senkron hata atmaz', async () => {
    await worker.stop();
    jest.resetModules();
    jest.doMock(SERVICE_PATH, () => ({ closeActiveMission: jest.fn() }));
    jest.doMock(NOTIF_PATH, () => ({ sendNotificationEvent: jest.fn().mockResolvedValue(undefined) }));
    jest.doMock(GRID_PATH, () => ({ getQuotedPrice: jest.fn() }));
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ActiveMissionWorker } = require(WORKER_PATH);
    worker = new ActiveMissionWorker({
      prisma: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
      logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() },
      publisher: { publish: jest.fn().mockResolvedValue(0) },
      subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn() },
    });
    await expect(worker.start()).resolves.toBeUndefined();
    expect(() => jest.advanceTimersByTime(5000)).not.toThrow();
  });
});
