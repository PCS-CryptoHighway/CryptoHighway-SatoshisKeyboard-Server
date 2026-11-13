/**
 * X165 · KARAR 153 — SK_1 pozisyon PnL'i canlı ve yaşlı (2026-11-13)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  P1 — yayın şekli: canlı tikte `pcs:update` zarfı v1 · PNL_UPDATE · source
 *       `terminal-gozcu`; payload `{positionId,userId,pcs,asOf,rulesVersion:'SK_1'}`
 *       ve `pcs` = liste servisinin formülü (`sk1NetP1x`, satırdan).
 *  P2 — `asOf` = tikin `meta.ts`'i (fiyatın anı), `now` DEĞİL.
 *  P3 — kısıt: 5 tik/sn, her tikte farklı fiyat, 3 sn → pozisyon başına
 *       ≤ 1 yayın/sn (ardışık yayın aralığı ≥ 1000 ms).
 *  P4 — değişmeyen değerde yayın yok (aynı fiyat, 1 sn+ sonra bile).
 *  P5 — tik kesilince yayın durur: OFFLINE (`meta.ts` yok / 6 sn eski) tikte
 *       0 yayın; nabız offline olsa da yayın yok.
 *  P6 — equity: kullanıcı başına ≤ 1/2 sn, yalnız WS'de bağlıysa; parçalar
 *       SK_1 net + teminat (P1X); `asOf` + `rulesVersion` geçer.
 *  P7 — ortak `publishProjected`: payload alanları; aynı projected tekrar
 *       yayınlanmaz; worker çağrısında `asOf`/`rulesVersion` YOK (eski biçim).
 *  P8 — worker SK_1'i atlamaya DEVAM eder (455 S1 çapası): boot sorgusu
 *       yalnız CH_13; SK_1 değişim olayı önbelleğe girmez; SK_1 için worker
 *       `pcs:update` yayını 0.
 *  P9 — kapanmakta olan / izlenmeyen pozisyon yayınlanmaz; CLOSED sonrası 0.
 */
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
  subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

import { Decimal } from '@prisma/client/runtime/library';

import { publisher } from '../../src/core/config/redis';
import { publishProjected, EQUITY_UPDATE_CHANNEL } from '../../src/features/leverage/activeMission/equity.projected';
import { MARKETS } from '../../src/features/sk-cekirdek/sk.config';
import { openPosition } from '../../src/features/sk-piyasa/perps.rules';
import { pozisyondanSatir } from '../../src/features/sk-terminal/terminal.adapter';
import {
  EQUITY_YAYIN_ARALIGI_MS,
  PNL_YAYIN_ARALIGI_MS,
  TerminalGozcusu,
} from '../../src/features/sk-terminal/terminal.gozcu';
import { sk1NetP1x } from '../../src/features/sk-terminal/terminal.klasik.rules';
import { ActiveMissionWorker } from '../../src/workers/activeMission.worker';

const yayin = publisher.publish as unknown as jest.Mock;
const pnlYayinlari = () =>
  yayin.mock.calls.filter((c) => c[0] === 'pcs:update').map((c) => JSON.parse(c[1] as string));

const T0 = Date.UTC(2026, 10, 13, 12, 0, 0);
const BTC = MARKETS.find((m) => m.id === 'BTC')!;

function satir(id: string, side: 'long' | 'short' = 'long', userId = 'u-x165') {
  const pos = openPosition({ id, market: BTC, side, margin: 10, leverage: 10, markPrice: 100, now: T0, keyboardId: 'default' });
  return { id, userId, status: 'OPEN', ...pozisyondanSatir(pos, BTC, `ck-${id}`) };
}

type ProjMock = jest.Mock<ReturnType<typeof publishProjected>, Parameters<typeof publishProjected>>;
function gozcu(bagli = true) {
  const proj: ProjMock = jest.fn().mockResolvedValue(null);
  const g = new TerminalGozcusu(
    jest.fn().mockResolvedValue(false),
    jest.fn().mockResolvedValue(0),
    jest.fn().mockResolvedValue(0),
    () => bagli,
    proj as unknown as typeof publishProjected,
  );
  return { g, proj };
}

beforeEach(() => yayin.mockClear());

describe('X165 · gözcü canlı PnL yayını', () => {
  it('P1 yayın şekli + liste ile aynı formül', async () => {
    const { g } = gozcu();
    const r = satir('pos-p1');
    g.ekle(r);
    const now = T0 + 3 * 3_600_000; // 3 sa: ödünç payı 2 hanede görünür (formül `now` ile işler)
    const metaTs = now - 300;
    await g.tik({ BTC: 101.5 }, metaTs, now);
    const [evt] = pnlYayinlari();
    expect(evt).toMatchObject({ version: 'v1', type: 'PNL_UPDATE', meta: { source: 'terminal-gozcu' } });
    expect(Object.keys(evt.payload).sort()).toEqual(['asOf', 'pcs', 'positionId', 'rulesVersion', 'userId']);
    expect(evt.payload).toMatchObject({ positionId: 'pos-p1', userId: 'u-x165', rulesVersion: 'SK_1' });
    expect(evt.payload.pcs).toBe(sk1NetP1x(r as never, 101.5, now).toFixed(2));
    expect(Number(evt.payload.pcs)).toBeGreaterThan(0);
  });

  it('P2 asOf = tikin meta.ts anı, now değil', async () => {
    const { g } = gozcu();
    g.ekle(satir('pos-p2'));
    const now = T0 + 60_000;
    const metaTs = now - 1_234;
    await g.tik({ BTC: 99 }, metaTs, now);
    const [evt] = pnlYayinlari();
    expect(evt.payload.asOf).toBe(new Date(metaTs).toISOString());
    expect(evt.payload.asOf).not.toBe(new Date(now).toISOString());
  });

  it('P3 5 tik/sn → pozisyon başına ≤ 1 yayın/sn', async () => {
    const { g } = gozcu();
    g.ekle(satir('pos-a'));
    g.ekle(satir('pos-b', 'short'));
    const bas = T0 + 60_000;
    for (let i = 0; i < 15; i++) {
      const now = bas + i * 200; // 5 tik/sn, 3 sn
      await g.tik({ BTC: 100 + i * 0.37 }, now - 50, now);
    }
    const hepsi = pnlYayinlari();
    for (const id of ['pos-a', 'pos-b']) {
      const anlar = hepsi.filter((e) => e.payload.positionId === id).map((e) => Date.parse(e.meta.ts));
      expect(anlar.length).toBe(3); // 0 · 1000 · 2000 ms
      for (let k = 1; k < anlar.length; k++) expect(anlar[k] - anlar[k - 1]).toBeGreaterThanOrEqual(PNL_YAYIN_ARALIGI_MS);
    }
    expect(hepsi.length).toBeLessThan(15 * 2);
  });

  it('P4 değişmeyen değerde yayın yok', async () => {
    const { g } = gozcu();
    // Ödünç saatlik işler: aynı fiyatta 2 hane değişmesin diye ödünç payı ihmal edilebilir kısa aralık.
    g.ekle(satir('pos-p4'));
    const bas = T0 + 1_000;
    await g.tik({ BTC: 100.2 }, bas, bas);
    await g.tik({ BTC: 100.2 }, bas + 1_100, bas + 1_100);
    await g.tik({ BTC: 100.2 }, bas + 1_900, bas + 1_900); // < KALP_MS (2 sn, S3c): kalp yok
    expect(pnlYayinlari()).toHaveLength(1);
    await g.tik({ BTC: 100.9 }, bas + 3_300, bas + 3_300);
    expect(pnlYayinlari()).toHaveLength(2);
  });

  it('P5 tik kesilince (OFFLINE) yayın durur', async () => {
    const { g, proj } = gozcu();
    g.ekle(satir('pos-p5'));
    const now = T0 + 60_000;
    await g.tik({ BTC: 101 }, now, now);
    expect(pnlYayinlari()).toHaveLength(1);
    yayin.mockClear();
    proj.mockClear();
    await g.tik({ BTC: 105 }, null, now + 2_000); // meta.ts yok
    await g.tik({ BTC: 106 }, now + 4_000 - 6_000, now + 4_000); // 6 sn eski
    g.nabiz(now + 20_000);
    expect(pnlYayinlari()).toHaveLength(0);
    expect(proj).not.toHaveBeenCalled();
    expect(g.besleme).toBe('offline');
  });

  it('P6 equity: ≤ 1/2 sn/kullanıcı, yalnız bağlıysa, SK_1 parçaları + asOf', async () => {
    const { g, proj } = gozcu(true);
    const r1 = satir('pos-e1');
    const r2 = satir('pos-e2', 'short');
    g.ekle(r1);
    g.ekle(r2);
    g.ekle(satir('pos-e3', 'long', 'u-baska'));
    const bas = T0 + 60_000;
    for (let i = 0; i < 25; i++) {
      const now = bas + i * 200; // 5 sn
      await g.tik({ BTC: 100 + i * 0.1 }, now - 10, now);
    }
    const kendi = proj.mock.calls.filter((c) => c[1] === 'u-x165');
    expect(kendi).toHaveLength(3); // 0 · 2000 · 4000 ms
    const [deps, uid, parcalar, secenek] = kendi[0];
    expect(deps).toHaveProperty('prisma');
    expect(uid).toBe('u-x165');
    expect(parcalar).toHaveLength(2);
    expect(parcalar[0].marginP1x.toFixed(2)).toBe('1000.00'); // 10 $ teminat = 1000 P1X
    expect(parcalar[0].pnlP1x.toFixed(2)).toBe(sk1NetP1x(r1 as never, 100, bas).toFixed(2));
    expect(secenek).toMatchObject({ source: 'terminal-gozcu', rulesVersion: 'SK_1', asOf: new Date(bas - 10).toISOString() });
    expect(EQUITY_YAYIN_ARALIGI_MS).toBe(2_000);

    const { g: g2, proj: proj2 } = gozcu(false);
    g2.ekle(satir('pos-e4'));
    await g2.tik({ BTC: 101 }, bas, bas);
    expect(proj2).not.toHaveBeenCalled(); // WS'de bağlı değil → DB okuması yok
  });

  it('P9 kapanan pozisyon yayınlanmaz; CLOSED sonrası 0', async () => {
    const { g } = gozcu();
    g.ekle(satir('pos-p9'));
    const now = T0 + 60_000;
    await g.olay('CLOSED', 'pos-p9');
    await g.tik({ BTC: 101 }, now, now);
    expect(pnlYayinlari()).toHaveLength(0);
  });
});

describe('X165 · ortak publishProjected', () => {
  const memoryCore = {
    poolBalances: [
      { p1xBalance: new Decimal('2000'), p1xReserved: new Decimal('10') },
      { p1xBalance: new Decimal('500.5'), p1xReserved: new Decimal('0') },
    ],
  };
  const deps = () => ({
    prisma: { memoryCore: { findUnique: jest.fn().mockResolvedValue(memoryCore) } },
    publisher: { publish: jest.fn().mockResolvedValue(1) },
  });
  const parcalar = [
    { marginP1x: new Decimal(1000), pnlP1x: new Decimal('12.34') },
    { marginP1x: new Decimal(500), pnlP1x: new Decimal('-2.04') },
  ];

  it('P7 payload; tekrar yok; worker biçiminde asOf/rulesVersion yok', async () => {
    const d = deps();
    const sonYayin = new Map<string, string>();
    const p = await publishProjected(d, 'u1', parcalar, { source: 'position-worker', sonYayin });
    expect(p).toEqual({
      userId: 'u1',
      balanceP1x: '2500.50',
      reservedP1x: '10.00',
      baseEnergy: '1500.00',
      pendingCraftP1x: '10.30',
      projectedP1x: '4010.80',
    });
    const [kanal, mesaj] = d.publisher.publish.mock.calls[0];
    expect(kanal).toBe(EQUITY_UPDATE_CHANNEL);
    expect(JSON.parse(mesaj)).toMatchObject({ version: 'v1', type: 'EQUITY_UPDATE', meta: { source: 'position-worker' } });
    expect(await publishProjected(d, 'u1', parcalar, { source: 'position-worker', sonYayin })).toBeNull();
    expect(d.publisher.publish).toHaveBeenCalledTimes(1);

    const g = await publishProjected(deps(), 'u1', parcalar, {
      source: 'terminal-gozcu',
      sonYayin: new Map(),
      asOf: '2025-06-02T12:00:00.000Z',
      rulesVersion: 'SK_1',
    });
    expect(g).toMatchObject({ asOf: '2025-06-02T12:00:00.000Z', rulesVersion: 'SK_1', projectedP1x: '4010.80' });
  });

  it('memoryCore yoksa yayın yok', async () => {
    const d = deps();
    d.prisma.memoryCore.findUnique.mockResolvedValue(null);
    expect(await publishProjected(d, 'u1', parcalar, { source: 'x', sonYayin: new Map() })).toBeNull();
    expect(d.publisher.publish).not.toHaveBeenCalled();
  });
});

describe('X165 · worker SK_1 atlamaya devam eder (455 S1)', () => {
  function worker() {
    const pub = { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') };
    const prisma = {
      activeMission: { findMany: jest.fn().mockResolvedValue([]) },
      memoryCore: { findUnique: jest.fn().mockResolvedValue({ poolBalances: [] }) },
    };
    const logger = { info: jest.fn(), debug: jest.fn(), warn: jest.fn(), error: jest.fn() };
    const w = new ActiveMissionWorker({ prisma, logger, publisher: pub, subscriber: {} }) as any;
    return { w, pub, prisma };
  }

  it('P8 boot sorgusu yalnız CH_13; SK_1 olayı önbelleğe girmez; SK_1 için pcs:update yok', async () => {
    const { w, pub, prisma } = worker();
    await w.loadOpenMissions();
    expect(prisma.activeMission.findMany).toHaveBeenCalledWith({ where: { status: 'OPEN', rulesVersion: 'CH_13' } });

    const sk1 = { ...satir('pos-w1'), symbol: 'BTC', side: 'REINFORCE', baseEnergy: '1000', rulesVersion: 'SK_1' };
    w.upsertInCache(sk1);
    expect(w.openMissions.size).toBe(0);
    await w.handlePriceUpdate('BTC', new Decimal(150));
    expect(pub.publish.mock.calls.filter((c: unknown[]) => c[0] === 'pcs:update')).toHaveLength(0);
  });

  it('P8b CH_13 yayın biçimi değişmedi: pcs:update 3 alan, equity:update asOf/rulesVersion taşımaz', async () => {
    const { w, pub } = worker();
    const ch13 = {
      id: 'pos-ch13', userId: 'u-ch13', symbol: 'BTC', side: 'REINFORCE', status: 'OPEN', rulesVersion: 'CH_13',
      baseEnergy: new Decimal(1000), powerMultiplier: 5, deploymentIndex: new Decimal(100), settledP1x: null,
      takeProfit: null, stopLoss: null,
    };
    w.upsertInCache(ch13);
    await w.handlePriceUpdate('BTC', new Decimal(101));
    await new Promise((c) => setImmediate(c));
    const pcs = pub.publish.mock.calls.filter((c: unknown[]) => c[0] === 'pcs:update').map((c: unknown[]) => JSON.parse(c[1] as string));
    expect(pcs).toHaveLength(1);
    expect(pcs[0].payload).toEqual({ positionId: 'pos-ch13', userId: 'u-ch13', pcs: '50.00' });
    const eq = pub.publish.mock.calls.filter((c: unknown[]) => c[0] === 'equity:update').map((c: unknown[]) => JSON.parse(c[1] as string));
    expect(eq).toHaveLength(1);
    expect(Object.keys(eq[0].payload).sort()).toEqual(['balanceP1x', 'baseEnergy', 'pendingCraftP1x', 'projectedP1x', 'reservedP1x', 'userId']);
    expect(eq[0].payload).toMatchObject({ baseEnergy: '1000.00', pendingCraftP1x: '50.00', projectedP1x: '1050.00' });
    expect(eq[0].meta.source).toBe('position-worker');
  });
});

describe('X165 · liste satırı pnlAsOf (K1)', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getActiveMissionsWithPnl } = require('../../src/features/leverage/activeMission/activeMission.service');

  it('L1 SK_1 satırı tik anını taşır (asOf = tikin anı); tik yoksa alan yok, satır aynen', async () => {
    const r = { ...satir('pos-l1'), craftedP1x: null, settledP1x: null };
    const tikAni = Date.now() - 700;
    const canli = { olc: jest.fn().mockResolvedValue({ price: 101, at: tikAni }), son: jest.fn() };
    const [s] = await getActiveMissionsWithPnl([r], canli);
    expect(s.pnlAsOf).toBe(new Date(tikAni).toISOString());
    expect(Number(s.craftedP1x)).toBeGreaterThan(0);

    const karanlik = { olc: jest.fn().mockResolvedValue(null), son: jest.fn() };
    const [k] = await getActiveMissionsWithPnl([r], karanlik);
    expect(k).toBe(r);
    expect(k).not.toHaveProperty('pnlAsOf');
  });
});
