/**
 * X165 · KARAR 153 K2 — WS `pnlUpdate` / `equityUpdate` yeni alanları DÜŞÜRMEZ (2026-11-13).
 *
 * Üretim yolu: sahte soket `initWebSocketServer`a bağlanır, `pcs:update` ve
 * `equity:update` kanallarının GERÇEK işleyicileri yakalanıp beslenir (sk-m4-ws emsali).
 *  W1 — SK_1 `pcs:update` (`asOf`, `rulesVersion`) istemciye AYNEN gider.
 *  W2 — eski CH_13 biçimi (asOf yok) aynen gider (eski istemci kırılmaz).
 *  W3 — izlenmeyen pozisyon (watchPositions dolu, id yok) gitmez.
 *  W4 — `equity:update` `asOf`/`rulesVersion` aynen gider.
 *  W5 — bağlı kullanıcı sorgusu (`wsBaglilar`) wssOnline'ın defterini okur.
 */
import { EventEmitter } from 'events';

const verifyIdToken = jest.fn();
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: (...a: unknown[]) => verifyIdToken(...a) }) },
}));

const isleyiciler = new Map<string, (m: string) => void>();
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: { sIsMember: jest.fn().mockResolvedValue(false), hSet: jest.fn().mockResolvedValue(0) },
    publisher: { isOpen: true, sAdd: yok, sRem: yok, del: yok, sIsMember: jest.fn().mockResolvedValue(false), hSet: yok, publish: yok },
    subscriber: {
      subscribe: jest.fn(async (kanal: string, fn: (m: string) => void) => {
        isleyiciler.set(kanal, fn);
      }),
    },
  };
});
jest.mock('../../src/features/mission/mission.progress.service', () => ({ ensureDailySync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../src/features/lfa/lfa.redis', () => ({
  initLFAState: jest.fn().mockResolvedValue(undefined),
  getLFAState: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../src/features/lfa/lfa.service', () => ({ formatHugeNumber: (s: string) => s }));
jest.mock('../../src/features/lfa/lfa.socket', () => ({
  handleLFAAction: jest.fn().mockResolvedValue(undefined),
  resendPendingDrop: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/leverage/activeMission/activeMission.service', () => ({
  closeActiveMission: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../src/workers/notification-event.worker', () => ({ NOTIFICATION_CHANNEL: 'notifications:new' }));
// X165-S2: kapı açık türleri DB'den okur; bu kullanıcının yalnız SK_1'i açık.
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: { activeMission: { findMany: jest.fn().mockResolvedValue([{ rulesVersion: 'SK_1' }]) } },
}));

import type { WebSocketServer } from 'ws';
import { initializeRedisSubscriptionsForWs, initWebSocketServer } from '../../src/sockets/wssOnline';
import { wsKullaniciBagliMi } from '../../src/sockets/wsBaglilar';

class SahteSoket extends EventEmitter {
  readyState = 1;
  gonderilen: string[] = [];
  send(veri: string) {
    this.gonderilen.push(veri);
  }
  close() {
    this.readyState = 3;
  }
  tur(type: string): any[] {
    return this.gonderilen.map((k) => JSON.parse(k)).filter((k) => k?.type === type);
  }
}
type Kanca = (ws: SahteSoket, req: { url: string }) => Promise<void> | void;
let baglan: Kanca;
const nefes = () => new Promise((c) => setImmediate(c));
async function mesaj(ws: SahteSoket, govde: unknown) {
  ws.emit('message', Buffer.from(JSON.stringify(govde)));
  await nefes();
  await nefes();
}
function bas(kanal: string, zarf: unknown) {
  const fn = isleyiciler.get(kanal);
  if (!fn) throw new Error(`${kanal} işleyicisi kurulmadı`);
  fn(JSON.stringify(zarf));
}

const UID = 'x165-ws-a';
let A: SahteSoket;

beforeAll(async () => {
  const sahteWss = { on: (olay: string, k: Kanca) => { if (olay === 'connection') baglan = k; } } as unknown as WebSocketServer;
  initWebSocketServer(sahteWss);
  await initializeRedisSubscriptionsForWs(sahteWss);
  verifyIdToken.mockResolvedValueOnce({ uid: UID, exp: Math.floor(Date.now() / 1000) + 3600 });
  A = new SahteSoket();
  await baglan(A, { url: `/?token=mock-${UID}` });
  await mesaj(A, { type: 'subscribe', payload: { topics: ['pcs'], positionIds: ['pos-izli'] } });
});
beforeEach(() => {
  A.gonderilen = [];
});

const zarf = (type: string, payload: unknown) => ({ version: 'v1', type, payload, meta: { ts: new Date().toISOString(), source: 'terminal-gozcu' } });

it('W1 SK_1 pnlUpdate asOf + rulesVersion aynen', () => {
  const p = { positionId: 'pos-izli', userId: UID, pcs: '12.34', asOf: '2025-06-02T12:00:00.500Z', rulesVersion: 'SK_1' };
  bas('pcs:update', zarf('PNL_UPDATE', p));
  expect(A.tur('pnlUpdate')).toEqual([{ type: 'pnlUpdate', payload: p }]);
});

it('W2 eski CH_13 biçimi aynen', () => {
  const p = { positionId: 'pos-izli', userId: UID, pcs: '-3.10' };
  bas('pcs:update', zarf('PNL_UPDATE', p));
  expect(A.tur('pnlUpdate')).toEqual([{ type: 'pnlUpdate', payload: p }]);
});

it('W3 izlenmeyen pozisyon gitmez', () => {
  bas('pcs:update', zarf('PNL_UPDATE', { positionId: 'pos-baska', userId: UID, pcs: '1.00', asOf: 'x', rulesVersion: 'SK_1' }));
  expect(A.tur('pnlUpdate')).toEqual([]);
});

it('W4 equityUpdate asOf + rulesVersion aynen (yalnız-SK_1 kullanıcı)', async () => {
  const p = {
    userId: UID, balanceP1x: '2500.00', reservedP1x: '0.00', baseEnergy: '1000.00',
    pendingCraftP1x: '12.34', projectedP1x: '3512.34', asOf: '2025-06-02T12:00:00.500Z', rulesVersion: 'SK_1',
  };
  bas('equity:update', zarf('EQUITY_UPDATE', p));
  await nefes();
  expect(A.tur('equityUpdate')).toEqual([{ type: 'equityUpdate', payload: p }]);
});

it('W5 bağlı kullanıcı sorgusu wssOnline defterini okur', () => {
  expect(wsKullaniciBagliMi(UID)).toBe(true);
  expect(wsKullaniciBagliMi('kimse')).toBe(false);
});
