/**
 * #466 · WS Redis abonelikleri İDEMPOTENT + `/health` için fiyat aboneliği durumu.
 *
 *  A1 — WS sunucusu bu süreçte kurulmadıysa durum `unknown` (birim testi/araç `down` boyamaz).
 *  A2 — WS sunucusu var, abonelik yok → `down` (2026-11-22 olayının hâli).
 *  A3 — kurulum yarıda düşer (bir kanal hata) → `false`; ikinci çağrı YALNIZ eksik kanalları kurar
 *       (kurulmuş kanala ikinci dinleyici = telefona çift kare).
 *  A4 — üçüncü çağrı hiçbir kanala yeniden abone olmaz; fiyat aboneliği `live`.
 *  A5 — subscriber kopuk (isReady false) → `down`.
 */
const subscribe = jest.fn();
const sub: { isReady: boolean; subscribe: jest.Mock } = { isReady: true, subscribe };
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: jest.fn() }) },
}));
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: { sIsMember: jest.fn().mockResolvedValue(false), hSet: jest.fn().mockResolvedValue(0) },
    publisher: { isOpen: true, sAdd: yok, sRem: yok, del: yok, sIsMember: jest.fn().mockResolvedValue(false), hSet: yok, publish: yok },
    get subscriber() {
      return sub;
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
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
}));

import type { WebSocketServer } from 'ws';
import {
  initializeRedisSubscriptionsForWs,
  initWebSocketServer,
  wsFiyatAboneligiDurumu,
} from '../../src/sockets/wssOnline';

const FIYAT = 'market:price_update';
const sahteWss = { on: () => {} } as unknown as WebSocketServer;

/** Başarıyla kurulan (atmayan) abonelikler: kanal → kaç dinleyici. */
const kurulan = new Map<string, number>();
let dusurulecek: string | null = null;
subscribe.mockImplementation(async (kanal: string) => {
  if (kanal === dusurulecek) {
    dusurulecek = null;
    throw new Error('Redis koptu');
  }
  kurulan.set(kanal, (kurulan.get(kanal) ?? 0) + 1);
});

describe('#466 WS Redis abonelikleri', () => {
  it('A1 WS sunucusu kurulmadı → unknown', () => {
    expect(wsFiyatAboneligiDurumu()).toBe('unknown');
  });

  it('A2 WS sunucusu var, abonelik yok → down', () => {
    initWebSocketServer(sahteWss);
    expect(wsFiyatAboneligiDurumu()).toBe('down');
  });

  it('A3 yarıda düşen kurulum false döner; ikinci çağrı yalnız eksikleri kurar', async () => {
    dusurulecek = FIYAT;
    await expect(initializeRedisSubscriptionsForWs(sahteWss)).resolves.toBe(false);
    expect(wsFiyatAboneligiDurumu()).toBe('down');
    const ilkKanallar = kurulan.size;
    expect(ilkKanallar).toBeGreaterThan(0);
    expect(kurulan.has(FIYAT)).toBe(false);

    await expect(initializeRedisSubscriptionsForWs(sahteWss)).resolves.toBe(true);
    expect(kurulan.get(FIYAT)).toBe(1);
    expect(kurulan.size).toBeGreaterThan(ilkKanallar);
    for (const [kanal, n] of kurulan) expect([kanal, n]).toEqual([kanal, 1]);
  });

  it('A4 üçüncü çağrı yeniden abone olmaz; fiyat aboneliği live', async () => {
    const once = subscribe.mock.calls.length;
    await expect(initializeRedisSubscriptionsForWs(sahteWss)).resolves.toBe(true);
    expect(subscribe.mock.calls.length).toBe(once);
    expect(wsFiyatAboneligiDurumu()).toBe('live');
  });

  it('A5 subscriber kopuk → down', () => {
    sub.isReady = false;
    expect(wsFiyatAboneligiDurumu()).toBe('down');
    sub.isReady = true;
    expect(wsFiyatAboneligiDurumu()).toBe('live');
  });
});
