/**
 * TP/SL TETİK YOLU — worker ve watcher GERÇEKTEN sürülür (T13, T19, T21, T22).
 *
 * Kural kopyalanmaz, DAVRANIŞ ölçülür: testler `handlePriceUpdate` /
 * `onPriceUpdate` gövdelerini çağırır ve `closeActiveMission`'ın hangi
 * `closeReason` ile çağrıldığına bakar.
 *
 * Pinlenen değişmezler:
 *   • Uydurma fiyatla (FALLBACK künyesi) HİÇBİR karar üretilmez — likidasyon,
 *     TP/SL ve `pcs:update` dâhil (T13).
 *   • Gözlem penceresi TP/SL'i de susturur: pencere SL üzerinden BYPASS
 *     edilemez (T19).
 *   • Pub/sub payload'ı hydrate edilir; edilmezse TP/SL sessizce ölü kalırdı
 *     (T21) ve `UPDATED` olayı worker restart'ı beklemeden tetikler (T22).
 */

// `GRID_STREAM_ENABLED=false` ⇒ `start()` polling kurmadan erken döner.
process.env.GRID_STREAM_ENABLED = 'false';

import { Decimal } from '@prisma/client/runtime/library';

const SERVICE_PATH = '../../src/features/leverage/activeMission/activeMission.service';
const NOTIF_PATH = '../../src/features/notification/notification.queue';
const GRID_PATH = '../../src/features/leverage/data-provider/grid-feed.service';
const SAFETY_PATH = '../../src/features/leverage/activeMission/liquidation.safety';
const WORKER_PATH = '../../src/workers/activeMission.worker';

const D = (n: number | string) => new Decimal(n);

/** margin 100 · kaldıraç 10 · giriş 100 ⇒ size 10 ⇒ pnl = (fiyat−100)×10 */
const makePosition = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  userId: `user-${id}`,
  symbol: 'BTCUSDT',
  side: 'REINFORCE',
  status: 'OPEN',
  baseEnergy: D(100),
  powerMultiplier: D(10),
  deploymentIndex: D(100),
  takeProfit: null,
  stopLoss: null,
  ...patch,
});

type Harness = {
  worker: any;
  closeActiveMission: jest.Mock;
  getQuotedPrice: jest.Mock;
  publisher: { publish: jest.Mock; setEx: jest.Mock };
  safety: typeof import('../../src/features/leverage/activeMission/liquidation.safety');
  logger: { warn: jest.Mock; info: jest.Mock; error: jest.Mock; debug: jest.Mock };
};

const boot = async (observeWindowMs: string, now: number): Promise<Harness> => {
  jest.resetModules();

  const closeActiveMission = jest.fn().mockResolvedValue(undefined);
  const getQuotedPrice = jest.fn();
  jest.doMock(SERVICE_PATH, () => ({ closeActiveMission }));
  jest.doMock(NOTIF_PATH, () => ({ sendNotificationEvent: jest.fn().mockResolvedValue(undefined) }));
  jest.doMock(GRID_PATH, () => ({ getCurrentPrice: jest.fn(), getQuotedPrice }));

  process.env.LIQUIDATION_OBSERVE_ONLY_MS = observeWindowMs;

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const safety = require(SAFETY_PATH);
  safety.__resetObserveWindowForTests();

  const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(now);

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { ActiveMissionWorker } = require(WORKER_PATH);

  const logger = { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() };
  const publisher = {
    publish: jest.fn().mockResolvedValue(0),
    setEx: jest.fn().mockResolvedValue('OK'),
  };
  const worker = new ActiveMissionWorker({
    prisma: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
    logger,
    publisher,
    subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn() },
  });

  await worker.start();
  nowSpy.mockRestore();

  return { worker, closeActiveMission, getQuotedPrice, publisher, safety, logger };
};

const setClock = (t: number) => jest.spyOn(Date, 'now').mockReturnValue(t);

const feed = async (h: Harness, positions: any[], price: Decimal) => {
  (h.worker as any).openMissions.set('BTCUSDT', positions);
  await (h.worker as any).handlePriceUpdate('BTCUSDT', price);
  await Promise.resolve();
  await Promise.resolve();
};

/** Gerçek `pollPrices` — fiyat künyesi kapısı burada. */
const poll = async (h: Harness, positions: any[]) => {
  (h.worker as any).openMissions.set('BTCUSDT', positions);
  await (h.worker as any).pollPrices();
  await Promise.resolve();
  await Promise.resolve();
};

const T0 = 5_000_000;
const WINDOW = 120_000;

afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.LIQUIDATION_OBSERVE_ONLY_MS;
});

afterAll(() => {
  delete process.env.GRID_STREAM_ENABLED;
});

// ─────────────────────────────────────────────────────────────────────────────
describe('worker — TP/SL gerçekten tetikleniyor', () => {
  it('LONG TP: tick seviyeye ULAŞINCA TAKE_PROFIT, closePrice = TICK (seviye değil)', async () => {
    const h = await boot('0', T0);
    setClock(T0);
    const pos = [makePosition('p1', { takeProfit: D(110) })];

    await feed(h, pos, D('109.99'));
    expect(h.closeActiveMission).not.toHaveBeenCalled();

    await feed(h, pos, D(115));
    expect(h.closeActiveMission).toHaveBeenCalledTimes(1);
    expect(h.closeActiveMission.mock.calls[0][0]).toMatchObject({
      positionId: 'p1',
      closeReason: 'TAKE_PROFIT',
      closePrice: '115',
    });
  });

  it('LONG SL: tick seviyenin altına inince STOP_LOSS', async () => {
    const h = await boot('0', T0);
    setClock(T0);
    await feed(h, [makePosition('p2', { stopLoss: D(95) })], D('94.5'));
    expect(h.closeActiveMission.mock.calls[0][0]).toMatchObject({
      closeReason: 'STOP_LOSS',
      closePrice: '94.5',
    });
  });

  it('TP/SL kurulmamış pozisyon hiçbir fiyatta kapanmaz', async () => {
    const h = await boot('0', T0);
    setClock(T0);
    await feed(h, [makePosition('p3')], D(150));
    await feed(h, [makePosition('p3')], D('91'));
    expect(h.closeActiveMission).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T18 — aynı tick SL\'i VE likidasyon eşiğini aşarsa: LIQUIDATION kazanır', () => {
  it('closeReason = LIQUIDATION, STOP_LOSS ÜRETİLMEZ', async () => {
    const h = await boot('0', T0);
    setClock(T0);
    // fiyat 90 ⇒ pnl = −100 = teminatın tamamı (eşik) ve SL 95'in de altında.
    await feed(h, [makePosition('p4', { stopLoss: D(95) })], D(90));
    expect(h.closeActiveMission).toHaveBeenCalledTimes(1);
    expect(h.closeActiveMission.mock.calls[0][0].closeReason).toBe('LIQUIDATION');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T19 — gözlem penceresi TP/SL üzerinden BYPASS EDİLEMEZ', () => {
  it('pencere açıkken SL aşılmış olsa bile HİÇBİR kapanış yok', async () => {
    const h = await boot(String(WINDOW), T0);
    setClock(T0 + 1);
    await feed(h, [makePosition('p5', { stopLoss: D(95) })], D(90));
    expect(h.closeActiveMission).not.toHaveBeenCalled();
    const warned = h.logger.warn.mock.calls.find(c =>
      String(c[0]).includes('WOULD_LIQUIDATE (safety window)'),
    );
    expect(warned).toBeDefined();
  });

  it('pencere KAPANINCA aynı pozisyon LIQUIDATION olarak kapanır (tavan uygulanır)', async () => {
    const h = await boot(String(WINDOW), T0);
    setClock(T0 + WINDOW + 1);
    await feed(h, [makePosition('p5', { stopLoss: D(95) })], D(90));
    expect(h.closeActiveMission.mock.calls[0][0].closeReason).toBe('LIQUIDATION');
  });

  it('pencere açık + SAĞLIKLI pozisyon ⇒ TP normal çalışır (pencere yalnız eşik üstünü susturur)', async () => {
    const h = await boot(String(WINDOW), T0);
    setClock(T0 + 1);
    await feed(h, [makePosition('p6', { takeProfit: D(110) })], D(115));
    expect(h.closeActiveMission.mock.calls[0][0].closeReason).toBe('TAKE_PROFIT');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T13 — UYDURMA FİYAT (FALLBACK künyesi) ⇒ tick TAMAMEN atlanır', () => {
  it('TP/SL yok, likidasyon yok, pcs:update yayını yok, TEK warn', async () => {
    const h = await boot('0', T0);
    setClock(T0);
    h.getQuotedPrice.mockResolvedValue({ price: D(50_000), source: 'FALLBACK' });

    const positions = [
      makePosition('f1', { takeProfit: D(110) }), // 50.000'de TP fena hâlde aşılmış
      makePosition('f2', { stopLoss: D(95) }),
    ];
    await poll(h, positions);
    await poll(h, positions);

    expect(h.closeActiveMission).not.toHaveBeenCalled();
    const pnlPublishes = h.publisher.publish.mock.calls.filter(c => c[0] === 'pcs:update');
    expect(pnlPublishes).toHaveLength(0);

    const warns = h.logger.warn.mock.calls.filter(c =>
      String(c[0]).includes('price placeholder — tick skipped'),
    );
    expect(warns).toHaveLength(1);
  });

  it('künye PROXY olunca aynı pozisyon normal değerlendirilir', async () => {
    const h = await boot('0', T0);
    setClock(T0);
    h.getQuotedPrice.mockResolvedValue({ price: D(115), source: 'PROXY' });
    await poll(h, [makePosition('f3', { takeProfit: D(110) })]);
    expect(h.closeActiveMission).toHaveBeenCalledTimes(1);
    expect(h.closeActiveMission.mock.calls[0][0].closeReason).toBe('TAKE_PROFIT');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T21 / T22 — pub/sub yolu: hydrate ZORUNLU, UPDATED olayı restart beklemez', () => {
  it('T21 negatif kontrol: hydrate EDİLMEMİŞ string seviye Decimal karşılaştırmasında patlar', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { hydratePubSubMission } = require('../../src/features/leverage/sanitize-side');
    const raw = {
      id: 'h1',
      symbol: 'btcusdt',
      side: 'SHORT', // legacy TEL kelimesi ⇒ REINFORCE
      deploymentIndex: '100',
      baseEnergy: '100',
      energyP1x: '1000',
      craftedP1x: '0',
      takeProfit: '110',
      stopLoss: '95',
      settledP1x: '0',
    };

    // Ham payload: `.gte` bir string üzerinde YOKTUR.
    expect(() => (raw.takeProfit as unknown as Decimal).gte(D(1))).toThrow(TypeError);

    // `jest.resetModules` yüzünden Decimal sınıfı kimliği suite'ler arasında
    // farklı olabilir ⇒ instanceof yerine DAVRANIŞ ölçülür: karşılaştırma
    // yapabiliyor mu?
    const hydrated = hydratePubSubMission(raw) as Record<string, any>;
    expect(typeof hydrated.takeProfit.gte).toBe('function');
    expect(hydrated.takeProfit.gte(109)).toBe(true);
    expect(typeof hydrated.stopLoss.lte).toBe('function');
    expect(typeof hydrated.settledP1x.plus).toBe('function');
    expect(hydrated.side).toBe('REINFORCE');
    expect(hydrated.symbol).toBe('BTCUSDT');
  });

  it('T22: `UPDATED` olayı önbelleği TP/SL ile tazeler ⇒ SONRAKİ tick tetikler', async () => {
    const h = await boot('0', T0);
    setClock(T0);

    // Worker'ın gerçek pub/sub işleyicisi (subscribe mock'landı; handler'ı
    // doğrudan çağırmak yerine `upsertInCache` üzerinden aynı yolu sürüyoruz —
    // `hydratePubSubMission` bu metodun İÇİNDE çağrılır).
    (h.worker as any).upsertInCache({
      id: 'u1',
      userId: 'user-u1',
      symbol: 'BTCUSDT',
      side: 'SHORT', // legacy tel kelimesi
      status: 'OPEN',
      deploymentIndex: '100',
      baseEnergy: '100',
      energyP1x: '1000',
      craftedP1x: '0',
      takeProfit: '110',
      stopLoss: null,
      settledP1x: '0',
    });

    const cached = (h.worker as any).openMissions.get('BTCUSDT');
    expect(cached).toHaveLength(1);

    await (h.worker as any).handlePriceUpdate('BTCUSDT', D(115));
    await Promise.resolve();
    await Promise.resolve();

    expect(h.closeActiveMission).toHaveBeenCalledTimes(1);
    expect(h.closeActiveMission.mock.calls[0][0]).toMatchObject({
      positionId: 'u1',
      closeReason: 'TAKE_PROFIT',
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('watcher — İKİNCİ yol da TP/SL uygular (biri sessizleşirse stop yaşar)', () => {
  const bootWatcher = async () => {
    jest.resetModules();
    const closeActiveMission = jest.fn().mockResolvedValue(undefined);
    jest.doMock(SERVICE_PATH, () => ({ closeActiveMission }));
    // X182: watcher → terminal.gozcu zinciri gerçek BullMQ kuyruğunu (new Queue →
    // Redis bağlantısı) açıyordu ve test kapatmıyordu → jest çıkmıyordu. Worker
    // harness'ındaki gibi sahtelenir.
    jest.doMock(NOTIF_PATH, () => ({ sendNotificationEvent: jest.fn().mockResolvedValue(undefined) }));
    jest.doMock('../../src/core/config/db', () => ({
      __esModule: true,
      default: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
    }));
    jest.doMock('../../src/core/config/redis', () => ({
      __esModule: true,
      default: { isOpen: false },
      publisher: { setEx: jest.fn().mockResolvedValue('OK') },
      subscriber: { subscribe: jest.fn().mockResolvedValue(undefined) },
    }));
    process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require(SAFETY_PATH).__resetObserveWindowForTests();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('../../src/features/leverage/activeMission/liquidation.watcher');
    await mod.liquidationWatcher.start();
    return { watcher: mod.liquidationWatcher as any, closeActiveMission };
  };

  it('SHORT SL: watcher tick akışından STOP_LOSS üretir', async () => {
    const { watcher, closeActiveMission } = await bootWatcher();
    watcher.byBase.set('BTC', [
      makePosition('w1', { side: 'ATTACK', stopLoss: D(105) }),
    ]);

    await watcher.onPriceUpdate(
      JSON.stringify({ version: 'v1', type: 'PRICE', payload: { prices: { BTC: 106 } } }),
    );
    await Promise.resolve();
    await Promise.resolve();

    expect(closeActiveMission).toHaveBeenCalledTimes(1);
    expect(closeActiveMission.mock.calls[0][0]).toMatchObject({
      positionId: 'w1',
      closeReason: 'STOP_LOSS',
      closePrice: '106',
    });
  });

  it('SHORT: fiyat LEHTE hareket ederse stop tetiklenmez', async () => {
    const { watcher, closeActiveMission } = await bootWatcher();
    watcher.byBase.set('BTC', [makePosition('w2', { side: 'ATTACK', stopLoss: D(105) })]);
    await watcher.onPriceUpdate(
      JSON.stringify({ version: 'v1', type: 'PRICE', payload: { prices: { BTC: 90 } } }),
    );
    await Promise.resolve();
    expect(closeActiveMission).not.toHaveBeenCalled();
  });
});
