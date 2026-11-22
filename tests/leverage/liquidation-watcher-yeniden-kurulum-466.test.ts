/**
 * #466 · LiquidationWatcher yeniden kurulabilir ve yalnız KENDİ dinleyicisini söker.
 *
 *  L1 — açılış yarıda düşer (DB okuması) → hata çağırana gider, bekçi "başladı" KİLİDİNDE kalmaz,
 *       gözcü durur, abonelik kalmaz.
 *  L2 — ikinci deneme (Redis hazır kurulumunun sonraki `ready`i) iki kanala TEK kez abone olur;
 *       üçüncü start no-op (çift dinleyici yok).
 *  L3 — stop() `unsubscribe(kanal, KENDİ dinleyicisi)` çağırır: aynı kanaldaki WS köprüsü
 *       dinleyicisi sökülmez (dinleyicisiz unsubscribe telefona fiyatı da keserdi).
 */
process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';

jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {
    on() {
      return this;
    }
    close = jest.fn().mockResolvedValue(undefined);
  },
}));
jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: {
    subscribe: jest.fn().mockResolvedValue(undefined),
    unsubscribe: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: { activeMission: { findMany: jest.fn() } },
}));
jest.mock('../../src/features/sk-terminal/terminal.gozcu', () => ({
  terminalGozcusu: { baslat: jest.fn(), durdur: jest.fn() },
}));
jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: { add: jest.fn().mockResolvedValue(undefined), addBulk: jest.fn() },
}));
jest.mock('../../src/features/leverage/data-provider/grid-feed.service', () => ({
  getCurrentPrice: jest.fn(),
  getQuotedPrice: jest.fn(),
}));
jest.mock('../../src/features/tme/tme.service', () => ({
  tickTme: jest.fn().mockResolvedValue(undefined),
  openStandAttempt: jest.fn().mockResolvedValue(undefined),
  rollTmeDays: jest.fn().mockResolvedValue({ processed: 0, skipped: false }),
  isMovementCloseReason: (r: unknown) => r === 'MANUAL',
}));

import prisma from '../../src/core/config/db';
import { subscriber } from '../../src/core/config/redis';
import { terminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import {
  startLiquidationWatcher,
  stopLiquidationWatcher,
} from '../../src/features/leverage/activeMission/liquidation.watcher';

const findMany = prisma.activeMission.findMany as unknown as jest.Mock;
const subscribe = subscriber.subscribe as unknown as jest.Mock;
const unsubscribe = subscriber.unsubscribe as unknown as jest.Mock;
const durdur = terminalGozcusu.durdur as unknown as jest.Mock;
/** L2'de kurulan dinleyiciler (jest çağrı defteri testler arasında temizlenebilir). */
let kurulanDinleyiciler = new Map<string, unknown>();

describe('#466 LiquidationWatcher yeniden kurulum', () => {
  it('L1 açılış yarıda düşerse kilitte kalmaz', async () => {
    findMany.mockRejectedValueOnce(new Error('DB yok'));
    await expect(startLiquidationWatcher()).rejects.toThrow('DB yok');
    expect(subscribe).not.toHaveBeenCalled();
    expect(durdur).toHaveBeenCalledTimes(1);
  });

  it('L2 ikinci deneme iki kanala tek kez abone olur; üçüncü start no-op', async () => {
    findMany.mockResolvedValue([]);
    await startLiquidationWatcher();
    await startLiquidationWatcher();
    expect(subscribe.mock.calls.map((c) => c[0]).sort()).toEqual(['activeMissions:change', 'market:price_update']);
    kurulanDinleyiciler = new Map(subscribe.mock.calls.map((c) => [c[0] as string, c[1]]));
  });

  it('L3 stop yalnız kendi dinleyicisini söker', async () => {
    await stopLiquidationWatcher();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
    for (const [kanal, fn] of unsubscribe.mock.calls) {
      expect(typeof fn).toBe('function');
      expect(fn).toBe(kurulanDinleyiciler.get(kanal));
    }
  });
});
