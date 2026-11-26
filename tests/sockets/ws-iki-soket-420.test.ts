/**
 * #420 · aynı uid'nin İKİ soketi: biri kapanınca `sRem(online, uid)` öteki CANLI/bekleyen
 * soketi çevrimiçi kümesinden düşürmez (#413 denetimi, #400 yarış ailesi).
 *   K1 iki soket bağlantı await'lerinde bekler, ilki erken kapanır → sRem YOK, ikinci kaydolur;
 *      ikinci de kapanınca → sRem (kullanıcı düşer)
 *   K2 A kayıtlı, B bekliyor, A kapanır → sRem YOK, B kaydolur; B kapanınca → sRem
 *   K3 tek soket normal kapanış → sRem (vakum: düzeltme temizliği öldürmedi)
 *   K4 anlık görüntü adımı fırlatsa bile bekleyen sayacı sızmaz (`finally`): sonraki tek soket
 *      kapanınca sRem 1 — `finally` sıradan satıra çevrilince kırmızı
 * MUTASYON: `bekleyenVarMi` iki çağrı yerinden sökülürse (eski sRem) K1/K2 kırmızı.
 * DB'siz: Redis, firebase, DB taklit (ws-erken-kapanis-413 kalıbı).
 */
import { EventEmitter } from 'events';

const verifyIdToken = jest.fn();
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: (...a: unknown[]) => verifyIdToken(...a) }) },
}));

// Kapı kapalıyken anlık görüntü okuması bekler → iki soket aynı anda "bekleyen" kalır.
let kapi: Promise<void> | null = null;
const sRem = jest.fn().mockResolvedValue(1);
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: {
      sIsMember: jest.fn().mockResolvedValue(false),
      hSet: jest.fn().mockResolvedValue(0),
      zRange: jest.fn(async () => {
        if (kapi) await kapi;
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

// K4 · anlık görüntü adımını FIRLATTIRMAK için (gerçek `butceliFiyatAnlikKaresi` hatayı yutar);
// bayrak kapalıyken gerçek fonksiyona devreder.
let anlikFirlat = false;
jest.mock('../../src/sockets/fiyatAnlik', () => {
  const gercek = jest.requireActual('../../src/sockets/fiyatAnlik');
  return {
    ...gercek,
    butceliFiyatAnlikKaresi: (...a: unknown[]) => {
      if (anlikFirlat) { anlikFirlat = false; return Promise.reject(new Error('anlık görüntü düştü')); }
      return gercek.butceliFiyatAnlikKaresi(...a);
    },
  };
});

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
  kapi = null;
  anlikFirlat = false;
});

/** Kapalı bir kapı + açıcısı. */
function kapiKur(): () => void {
  let ac!: () => void;
  kapi = new Promise<void>((r) => { ac = r; });
  return () => { kapi = null; ac(); };
}
const bosalt = () => new Promise((r) => setImmediate(r));

it('K1 iki bekleyen soket: ilki erken kapanır → küme korunur; ikisi de kapanınca düşer', async () => {
  const ac = kapiKur();
  const A = new SahteSoket();
  const B = new SahteSoket();
  verifyIdToken.mockResolvedValueOnce(auth('k1')).mockResolvedValueOnce(auth('k1'));
  const pA = baglan(A, istek('k1'));
  const pB = baglan(B, istek('k1'));
  await bosalt(); // ikisi de auth + sAdd'i geçti, anlık görüntüde bekliyor
  A.kapan();
  ac();
  await Promise.all([pA, pB]);
  expect(wsKullaniciBagliMi('k1')).toBe(true); // B kayıtlı
  expect(onlineDusumu('k1')).toBe(0); // 🔴 eski kod: A'nın sRem'i B'yi düşürürdü
  B.kapan();
  await bosalt();
  expect(wsKullaniciBagliMi('k1')).toBe(false);
  expect(onlineDusumu('k1')).toBe(1);
});

it('K2 A kayıtlı, B bekliyor, A kapanır → küme korunur; B kapanınca düşer', async () => {
  verifyIdToken.mockResolvedValueOnce(auth('k2'));
  const A = new SahteSoket();
  await baglan(A, istek('k2'));
  expect(wsKullaniciBagliMi('k2')).toBe(true);
  const ac = kapiKur();
  verifyIdToken.mockResolvedValueOnce(auth('k2'));
  const B = new SahteSoket();
  const pB = baglan(B, istek('k2'));
  await bosalt(); // B kümeye ekledi, kayıt kararını bekliyor
  A.kapan(); // A'nın close işleyicisi: kendi soketi, ama B bekliyor
  await bosalt();
  expect(onlineDusumu('k2')).toBe(0); // 🔴 eski kod: 1
  ac();
  await pB;
  expect(wsKullaniciBagliMi('k2')).toBe(true);
  expect(onlineDusumu('k2')).toBe(0);
  B.kapan();
  await bosalt();
  expect(wsKullaniciBagliMi('k2')).toBe(false);
  expect(onlineDusumu('k2')).toBe(1);
});

it('K3 vakum: tek soket normal kapanış kümeden düşürür', async () => {
  verifyIdToken.mockResolvedValueOnce(auth('k3'));
  const A = new SahteSoket();
  await baglan(A, istek('k3'));
  A.kapan();
  await bosalt();
  expect(wsKullaniciBagliMi('k3')).toBe(false);
  expect(onlineDusumu('k3')).toBe(1);
});

it('K4 anlık görüntü fırlatsa bile bekleyen sayacı sızmaz; sonraki soket kapanınca sRem 1', async () => {
  anlikFirlat = true;
  verifyIdToken.mockResolvedValueOnce(auth('k4'));
  const A = new SahteSoket();
  await expect(baglan(A, istek('k4'))).rejects.toThrow('anlık görüntü düştü'); // VAKUM: yol gerçekten fırladı
  expect(wsKullaniciBagliMi('k4')).toBe(false);
  verifyIdToken.mockResolvedValueOnce(auth('k4'));
  const B = new SahteSoket();
  await baglan(B, istek('k4'));
  expect(wsKullaniciBagliMi('k4')).toBe(true);
  B.kapan();
  await bosalt();
  expect(onlineDusumu('k4')).toBe(1); // 🔴 sayaç sızsaydı A «bekleyen» kalır, sRem 0 olurdu
});
