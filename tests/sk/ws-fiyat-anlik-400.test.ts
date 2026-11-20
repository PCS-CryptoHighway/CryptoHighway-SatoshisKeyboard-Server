/**
 * #400 · WS açılış anlık görüntüsü (TF 2017, iOS #381 rozet kuralı bu kareyi okur).
 *
 *   A1 bağlanır bağlanmaz İLK fiyat karesi anlık görüntü; bağlantı kabulünden ≤ 100 ms
 *   A2 biçim: mevcut `market:price_update` + add-only `payload.asOf` sembol → epoch ms
 *      (tik skoru = sunucunun tazelik saati); fiyatı olmayan sembol iki alanda da yok
 *   A3 bayat tik bayat damgasıyla gider (yaşına bakılmaz, uydurma yok)
 *   A4 1.x istemcisi (UA `CryptoHighway/397`) kare ALMAZ · UA 2001 alır · UA yok → alır
 *   A5 hiç tik yoksa kare yok (boş `prices` gitmez); Redis düşerse bağlantı yine kurulur
 *   A6 anlık görüntü canlı fanout kaydından ÖNCE: kayıttan sonra gelen canlı kare sonra
 *   A7 sözleşme: `asOf` hiçbir zaman çerçeve düzeyinde null / metin değil
 *   A8 bütçe: okuma ANLIK_BUTCE_MS'i aşarsa null (bağlantı beklemez)
 * DB'siz: Redis, firebase, DB taklit (sk-x165-ws.test.ts kalıbı).
 */
import { EventEmitter } from 'events';

const verifyIdToken = jest.fn();
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: (...a: unknown[]) => verifyIdToken(...a) }) },
}));

const isleyiciler = new Map<string, (m: string) => void>();
const tikler = new Map<string, string>();
let zRangeDusur = false;
let okumadaCanliBas: (() => void) | null = null;
let okumaGecikmeMs = 0;
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: {
      sIsMember: jest.fn().mockResolvedValue(false),
      hSet: jest.fn().mockResolvedValue(0),
      zRange: jest.fn(async (anahtar: string) => {
        if (zRangeDusur) throw new Error('redis yok');
        if (okumaGecikmeMs) await new Promise(c => setTimeout(c, okumaGecikmeMs));
        if (okumadaCanliBas) { const f = okumadaCanliBas; okumadaCanliBas = null; f(); }
        const t = tikler.get(anahtar);
        return t ? [t] : [];
      }),
    },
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
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
}));

import type { WebSocketServer } from 'ws';
import { initializeRedisSubscriptionsForWs, initWebSocketServer } from '../../src/sockets/wssOnline';
import { ANLIK_BUTCE_MS, butceliFiyatAnlikKaresi, fiyatAnlikKaresi } from '../../src/sockets/fiyatAnlik';
import { binanceSembolleri } from '../../src/features/market/binance.service';

class SahteSoket extends EventEmitter {
  readyState = 1;
  gonderilen: { t: number; kare: any }[] = [];
  send(veri: string) {
    this.gonderilen.push({ t: Date.now(), kare: JSON.parse(veri) });
  }
  close() {
    this.readyState = 3;
  }
  fiyat(): any[] {
    return this.gonderilen.map(g => g.kare).filter(k => k?.type === 'market:price_update');
  }
}
type Istek = { url: string; headers?: Record<string, string> };
type Kanca = (ws: SahteSoket, req: Istek) => Promise<void> | void;
let baglan: Kanca;
let sayac = 0;

async function bagla(ua?: string): Promise<{ ws: SahteSoket; t0: number }> {
  const uid = `ws400-${++sayac}`;
  verifyIdToken.mockResolvedValueOnce({ uid, exp: Math.floor(Date.now() / 1000) + 3600 });
  const ws = new SahteSoket();
  const t0 = Date.now();
  await baglan(ws, { url: `/?token=mock-${uid}`, headers: ua === undefined ? {} : { 'user-agent': ua } });
  return { ws, t0 };
}

const SIMDI = Date.now();
beforeAll(async () => {
  const sahteWss = { on: (olay: string, k: Kanca) => { if (olay === 'connection') baglan = k; } } as unknown as WebSocketServer;
  initWebSocketServer(sahteWss);
  await initializeRedisSubscriptionsForWs(sahteWss);
});
beforeEach(() => {
  tikler.clear();
  zRangeDusur = false;
  okumadaCanliBas = null;
  okumaGecikmeMs = 0;
  tikler.set('market:ticks:BTC:1s', `${SIMDI - 400}:97123.5`);
  tikler.set('market:ticks:ETH:1s', `${SIMDI - 120_000}:3201.25`); // bayat: 2 dk önce
});

it('A1 + A2 ilk fiyat karesi anlık görüntü, ≤ 100 ms, asOf sembol → tik anı', async () => {
  const { ws, t0 } = await bagla('CryptoHighway/2001 CFNetwork/1');
  const ilk = ws.gonderilen.find(g => g.kare?.type === 'market:price_update');
  expect(ilk).toBeDefined();
  expect(ilk!.t - t0).toBeLessThanOrEqual(100);
  expect(ilk!.kare).toEqual({
    type: 'market:price_update',
    payload: { prices: { BTC: 97123.5, ETH: 3201.25 }, asOf: { BTC: SIMDI - 400, ETH: SIMDI - 120_000 } },
  });
  // fiyatı olmayan SOL/JUP/PAXG hiçbir alanda yok
  expect(Object.keys(ilk!.kare.payload.asOf).sort()).toEqual(Object.keys(ilk!.kare.payload.prices).sort());
});

it('A3 bayat tik bayat damgasıyla: yaş süzülmez, damga değiştirilmez', async () => {
  const k = await fiyatAnlikKaresi();
  expect(k!.payload.asOf.ETH).toBe(SIMDI - 120_000);
  expect(k!.payload.prices.ETH).toBe(3201.25);
});

it('A4 UA 397 kare ALMAZ · UA 2001 alır · UA yok alır', async () => {
  expect((await bagla('CryptoHighway/397 CFNetwork/1')).ws.fiyat()).toEqual([]);
  expect((await bagla('CryptoHighway/2001 CFNetwork/1')).ws.fiyat()).toHaveLength(1);
  expect((await bagla()).ws.fiyat()).toHaveLength(1);
});

it('A5 tik yoksa kare yok; Redis düşerse bağlantı yine kurulur', async () => {
  tikler.clear();
  expect(await fiyatAnlikKaresi()).toBeNull();
  expect((await bagla('CryptoHighway/2001')).ws.fiyat()).toEqual([]);
  zRangeDusur = true;
  const { ws } = await bagla('CryptoHighway/2001');
  expect(ws.fiyat()).toEqual([]);
  // bağlantı kayıtlı: canlı kare ona da gider
  isleyiciler.get('market:price_update')!(JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices: { BTC: 1 } } }));
  expect(ws.fiyat()).toEqual([{ type: 'market:price_update', payload: { prices: { BTC: 1 } } }]);
});

it('A6 anlık görüntü canlı kareden önce', async () => {
  const { ws } = await bagla('CryptoHighway/2001');
  isleyiciler.get('market:price_update')!(JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices: { BTC: 97200 } } }));
  const f = ws.fiyat();
  expect(f).toHaveLength(2);
  expect(f[0].payload.asOf).toBeDefined();
  expect(f[1]).toEqual({ type: 'market:price_update', payload: { prices: { BTC: 97200 } } });
});

it('A7 sözleşme: asOf her zaman sembol → sonlu sayı nesnesi', async () => {
  const k = await fiyatAnlikKaresi();
  const asOf = k!.payload.asOf as unknown;
  expect(asOf).not.toBeNull();
  expect(typeof asOf).toBe('object');
  expect(Array.isArray(asOf)).toBe(false);
  for (const [sym, ms] of Object.entries(asOf as Record<string, unknown>)) {
    expect(binanceSembolleri()).toContain(sym);
    expect(typeof ms).toBe('number');
    expect(Number.isFinite(ms as number)).toBe(true);
  }
});

it('A8 bütçe aşılırsa null, okuma hatası null', async () => {
  expect(ANLIK_BUTCE_MS).toBe(100);
  const yavas = () => new Promise<any>(c => setTimeout(() => c({ type: 'market:price_update', payload: { prices: { BTC: 1 }, asOf: { BTC: 1 } } }), 300));
  const t0 = Date.now();
  expect(await butceliFiyatAnlikKaresi(yavas, 50)).toBeNull();
  expect(Date.now() - t0).toBeLessThan(250);
  expect(await butceliFiyatAnlikKaresi(() => Promise.reject(new Error('x')), 50)).toBeNull();
});

it('A6b okuma sürerken gelen canlı kare anlık görüntüden ÖNCE bu sokete düşmez (eski yeniyi ezmez)', async () => {
  okumadaCanliBas = () =>
    isleyiciler.get('market:price_update')!(JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices: { BTC: 97300 } } }));
  const { ws } = await bagla('CryptoHighway/2001');
  const f = ws.fiyat();
  // kayıt anlık görüntüden sonra: okuma anındaki canlı kare bu sokete gitmedi, ilk kare anlık görüntü
  expect(f).toHaveLength(1);
  expect(f[0].payload.asOf).toBeDefined();
});

it('A9 aynı uid yarışı (denetim RET 66d9d015): snapshot okuması sürerken ikinci bağlantı gelir → ilki sessionReplaced alır ve kapanır, ikincisi kayıtlı', async () => {
  okumaGecikmeMs = 30; // iki bağlantı da okumada beklesin
  const uid = 'ws400-yaris';
  verifyIdToken.mockResolvedValueOnce({ uid, exp: Math.floor(Date.now() / 1000) + 3600 });
  verifyIdToken.mockResolvedValueOnce({ uid, exp: Math.floor(Date.now() / 1000) + 3600 });
  const A = new SahteSoket();
  const B = new SahteSoket();
  const istek = { url: `/?token=mock-${uid}`, headers: { 'user-agent': 'CryptoHighway/2001' } };
  await Promise.all([baglan(A, istek), baglan(B, istek)]);
  expect(A.gonderilen.map(g => g.kare?.type)).toContain('sessionReplaced');
  expect(A.readyState).toBe(3);
  expect(B.readyState).toBe(1);
  expect(B.gonderilen.map(g => g.kare?.type)).not.toContain('sessionReplaced');
  // canlı kare yalnız kayıtlı (ikinci) sokete gider
  okumaGecikmeMs = 0;
  A.gonderilen = [];
  B.gonderilen = [];
  isleyiciler.get('market:price_update')!(JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices: { BTC: 2 } } }));
  expect(B.fiyat()).toHaveLength(1);
  expect(A.fiyat()).toHaveLength(0);
});
