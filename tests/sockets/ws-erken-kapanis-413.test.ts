/**
 * #413 · bağlantı akışındaki await'ler (auth · sAdd · anlık görüntü) sürerken kapanan soket
 * `clients`'ta ölü kayıt ve online kümesinde hayalet BIRAKMAZ.
 *   E1 anlık görüntü beklenirken kapanır → kayıt yok, online kümesinden düşer, zamanlayıcı kalmaz
 *   E2 auth beklenirken kapanır → aynı
 *   E3 aynı kullanıcının CANLI başka soketi varken erken kapanan ikinci soket ötekini düşürmez
 *   E4 kapanmayan soket bugünkü gibi kayıtlı (vakum)
 * DB'siz: Redis, firebase, DB taklit (ws-fiyat-anlik-400 kalıbı).
 */
import { EventEmitter } from 'events';

const verifyIdToken = jest.fn();
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: (...a: unknown[]) => verifyIdToken(...a) }) },
}));

let okumadaKapat: (() => void) | null = null;
const sRem = jest.fn().mockResolvedValue(1);
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: {
      sIsMember: jest.fn().mockResolvedValue(false),
      hSet: jest.fn().mockResolvedValue(0),
      zRange: jest.fn(async () => {
        if (okumadaKapat) { const f = okumadaKapat; okumadaKapat = null; f(); }
        return ['1700000000000:97000'];
      }),
    },
    publisher: { isOpen: true, sAdd: yok, sRem: (...a: unknown[]) => sRem(...a), del: yok, sIsMember: jest.fn().mockResolvedValue(false), hSet: yok, publish: yok },
    subscriber: { subscribe: jest.fn(async () => undefined) },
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
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
}));

import type { WebSocketServer } from 'ws';
import { initWebSocketServer } from '../../src/sockets/wssOnline';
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
  terminate() {
    this.readyState = 3;
  }
  kapan() {
    // istemci kopar: ws kütüphanesi CLOSED + 'close' olayı
    this.readyState = 3;
    this.emit('close');
  }
  ping() {}
}
type Kanca = (ws: SahteSoket, req: { url: string; headers?: Record<string, string> }) => Promise<void> | void;
let baglan: Kanca;
const istek = (uid: string) => ({ url: `/?token=mock-${uid}`, headers: { 'user-agent': 'CryptoHighway/2001' } });
const auth = (uid: string) => ({ uid, exp: Math.floor(Date.now() / 1000) + 3600 });
const onlineDusumu = (uid: string) => sRem.mock.calls.filter((c) => c[0] === 'ws:online_users' && c[1] === uid).length;

beforeAll(() => {
  const sahteWss = { on: (olay: string, k: Kanca) => { if (olay === 'connection') baglan = k; } } as unknown as WebSocketServer;
  initWebSocketServer(sahteWss);
});
beforeEach(() => {
  sRem.mockClear();
  okumadaKapat = null;
});

it('E4 vakum: kapanmayan soket kayıtlı', async () => {
  verifyIdToken.mockResolvedValueOnce(auth('e4'));
  const A = new SahteSoket();
  await baglan(A, istek('e4'));
  expect(wsKullaniciBagliMi('e4')).toBe(true);
});

it('E1 anlık görüntü beklenirken kapanan soket kayıt bırakmaz, online kümesinden düşer', async () => {
  verifyIdToken.mockResolvedValueOnce(auth('e1'));
  const A = new SahteSoket();
  okumadaKapat = () => A.kapan();
  await baglan(A, istek('e1'));
  expect(wsKullaniciBagliMi('e1')).toBe(false);
  expect(onlineDusumu('e1')).toBe(1);
});

it('E2 auth beklenirken kapanan soket kayıt bırakmaz', async () => {
  const A = new SahteSoket();
  verifyIdToken.mockImplementationOnce(async () => {
    A.kapan();
    return auth('e2');
  });
  await baglan(A, istek('e2'));
  expect(wsKullaniciBagliMi('e2')).toBe(false);
  expect(onlineDusumu('e2')).toBe(1);
});

it('E3 aynı kullanıcının canlı soketi varken erken kapanan ikinci soket ötekini düşürmez', async () => {
  verifyIdToken.mockResolvedValueOnce(auth('e3'));
  const A = new SahteSoket();
  await baglan(A, istek('e3'));
  expect(wsKullaniciBagliMi('e3')).toBe(true);
  sRem.mockClear();
  verifyIdToken.mockResolvedValueOnce(auth('e3'));
  const B = new SahteSoket();
  okumadaKapat = () => B.kapan();
  await baglan(B, istek('e3'));
  expect(wsKullaniciBagliMi('e3')).toBe(true); // A hâlâ kayıtlı
  expect(A.gonderilen.some((k) => k.includes('sessionReplaced'))).toBe(false);
  expect(onlineDusumu('e3')).toBe(0);
});
