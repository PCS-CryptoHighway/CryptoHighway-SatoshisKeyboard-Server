/**
 * `GET /market/klines` — Zod sözleşmesi + Redis TTL (M6 · S-web-2, 2026-09-28)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1 — SK şemsiyesi KAPALI → 404; kaynağa gidilmez.
 *  K2 — Geçerli sorgu → 200; kaynak `BTCUSDT` + aralık + limit ile çağrılır;
 *       gövde kaynağın AYIRT EDİLEBİLİR sayılarını taşır (varsayılana düşme
 *       ya da uydurma seri 200 ile gizlenemez).
 *  K3 — Redis TTL = aralık / 2 (1m → 30 · 1h → 1800 · 1d → 43200 · 1w);
 *       ikinci çağrı önbellekten gelir, kaynağa gidilmez.
 *  K4 — Zod: kapsam dışı sembol, bilinmeyen/`1M`/`1s` aralık, sınır dışı ya da
 *       sayı olmayan limit, DİZİ sembol, eksik sembol → 400 (asla 500);
 *       hiçbirinde kaynağa gidilmez.
 *  K5 — Kaynak cevap vermez / boş / bozuk satır → 503 KLINES_OFFLINE; hata
 *       önbelleğe YAZILMAZ (uydurma yok).
 *  K6 — Redis okunamazsa uç yine çalışır (yumuşak bağımlılık).
 *  K7 — Kapsam tek kaynak: `ILAN_EDILEN_COINLER`in her üyesi kabul edilir.
 */
import request from 'supertest';

jest.mock('../../src/core/config/redis', () => {
  const mockDepo = new Map<string, string>();
  return {
    __esModule: true,
    mockDepo,
    default: {
      get: jest.fn(async (k: string) => mockDepo.get(k) ?? null),
      set: jest.fn().mockResolvedValue('OK'),
      setEx: jest.fn(async (k: string, _ttl: number, v: string) => {
        mockDepo.set(k, v);
        return 'OK';
      }),
      del: jest.fn().mockResolvedValue(1),
      zRangeWithScores: jest.fn().mockResolvedValue([]),
      isOpen: false,
    },
    publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
    subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
    redisOptions: { url: 'redis://localhost:6379' },
    initRedis: jest.fn().mockResolvedValue(undefined),
  };
});

jest.mock('axios', () => {
  const get = jest.fn();
  return { __esModule: true, default: { get, create: jest.fn(() => ({ get })) }, get };
});

jest.mock('../../src/features/sk/sk.service', () => ({
  ...jest.requireActual('../../src/features/sk/sk.service'),
  skAcikMi: jest.fn(async () => true),
}));

import axios from 'axios';
import app from '../../src/app';
import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';
import { KLINES_KAYNAK_URL } from '../../src/features/market/klines.service';
import * as redisModulu from '../../src/core/config/redis';
import * as skServisi from '../../src/features/sk/sk.service';

const redisMock = (redisModulu as unknown as { default: Record<string, jest.Mock> }).default;
const depo = (redisModulu as unknown as { mockDepo: Map<string, string> }).mockDepo;
const skAcikMi = skServisi.skAcikMi as jest.Mock;

const axiosGet = (axios as unknown as { get: jest.Mock }).get;

// Binance satırı: [openTime, open, high, low, close, volume, closeTime, ...]
const satir = (t: number, o: number) => [t, String(o), String(o + 2), String(o - 1), String(o + 1), '12.5', t + 59_999, '0', 10];
const KAYNAK = [satir(1_700_000_000_000, 111), satir(1_700_000_060_000, 222)];

beforeEach(() => {
  depo.clear();
  jest.clearAllMocks();
  skAcikMi.mockResolvedValue(true);
  axiosGet.mockResolvedValue({ data: KAYNAK });
});

const kline = (q: string) => request(app).get(`/market/klines${q}`);

describe('GET /market/klines', () => {
  it('K1 · SK şemsiyesi kapalı → 404, kaynağa gidilmez', async () => {
    skAcikMi.mockResolvedValue(false);
    const res = await kline('?symbol=BTC');
    expect(res.status).toBe(404);
    expect(axiosGet).not.toHaveBeenCalled();
  });

  it('K2 · geçerli sorgu → kaynak doğru parametrelerle; gövde kaynağın sayıları', async () => {
    const res = await kline('?symbol=btc&interval=1h&limit=2');
    expect(res.status).toBe(200);
    expect(axiosGet).toHaveBeenCalledTimes(1);
    const [url, ayar] = axiosGet.mock.calls[0];
    expect(url).toBe(KLINES_KAYNAK_URL);
    expect(ayar.params).toEqual({ symbol: 'BTCUSDT', interval: '1h', limit: 2 });

    expect(res.body.data.symbol).toBe('BTC');
    expect(res.body.data.interval).toBe('1h');
    expect(res.body.data.source).toBe('binance');
    expect(res.body.data.candles).toEqual([
      { openTime: 1_700_000_000_000, open: 111, high: 113, low: 110, close: 112, volume: 12.5, closeTime: 1_700_000_059_999 },
      { openTime: 1_700_000_060_000, open: 222, high: 224, low: 221, close: 223, volume: 12.5, closeTime: 1_700_000_119_999 },
    ]);
  });

  it('K2 · varsayılanlar: interval 1m, limit 500', async () => {
    const res = await kline('?symbol=ETH');
    expect(res.status).toBe(200);
    expect(axiosGet.mock.calls[0][1].params).toEqual({ symbol: 'ETHUSDT', interval: '1m', limit: 500 });
  });

  it.each([
    ['1m', 30],
    ['15m', 450],
    ['1h', 1800],
    ['1d', 43_200],
    ['1w', 302_400],
  ])('K3 · Redis TTL = aralık/2 (%s → %i sn)', async (interval, ttl) => {
    const res = await kline(`?symbol=SOL&interval=${interval}&limit=10`);
    expect(res.status).toBe(200);
    expect(redisMock.setEx).toHaveBeenCalledTimes(1);
    const [anahtar, sure] = redisMock.setEx.mock.calls[0];
    expect(anahtar).toBe(`market:klines:SOL:${interval}:10`);
    expect(sure).toBe(ttl);
  });

  it('K3 · ikinci çağrı önbellekten: kaynağa ikinci kez gidilmez, gövde aynı', async () => {
    const ilk = await kline('?symbol=BTC&interval=5m&limit=2');
    const ikinci = await kline('?symbol=BTC&interval=5m&limit=2');
    expect(ilk.status).toBe(200);
    expect(ikinci.status).toBe(200);
    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect(ikinci.body).toEqual(ilk.body);
  });

  it.each([
    ['kapsam dışı sembol', '?symbol=DOGE'],
    ['eksik sembol', ''],
    ['DİZİ sembol', '?symbol=BTC&symbol=ETH'],
    ['bilinmeyen aralık', '?symbol=BTC&interval=2m'],
    ['ay aralığı 1M (dışarıda)', '?symbol=BTC&interval=1M'],
    ['saniye aralığı 1s (dışarıda)', '?symbol=BTC&interval=1s'],
    ['limit 0', '?symbol=BTC&limit=0'],
    ['limit 1001', '?symbol=BTC&limit=1001'],
    ['limit sayı değil', '?symbol=BTC&limit=abc'],
    ['limit kesirli', '?symbol=BTC&limit=2.5'],
  ])('K4 · Zod: %s → 400, kaynağa gidilmez', async (_ad, q) => {
    const res = await kline(q);
    expect(res.status).toBe(400);
    expect(axiosGet).not.toHaveBeenCalled();
  });

  it.each([
    ['kaynak hata', () => axiosGet.mockRejectedValue(new Error('ECONNRESET'))],
    ['boş dizi', () => axiosGet.mockResolvedValue({ data: [] })],
    ['dizi olmayan gövde', () => axiosGet.mockResolvedValue({ data: { code: -1121 } })],
    ['bozuk satır', () => axiosGet.mockResolvedValue({ data: [satir(1, 1), ['x', 'y']] })],
    ['sayı olmayan alan', () => axiosGet.mockResolvedValue({ data: [[1, 'abc', '1', '1', '1', '1', 2]] })],
  ])('K5 · %s → 503 KLINES_OFFLINE, önbelleğe yazılmaz', async (_ad, kur) => {
    kur();
    const res = await kline('?symbol=BTC');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('KLINES_OFFLINE');
    expect(redisMock.setEx).not.toHaveBeenCalled();
  });

  it('K6 · Redis okunamazsa uç kaynaktan cevap verir', async () => {
    redisMock.get.mockRejectedValueOnce(new Error('redis down'));
    const res = await kline('?symbol=BTC');
    expect(res.status).toBe(200);
    expect(res.body.data.candles).toHaveLength(2);
  });

  it('K7 · kapsam tek kaynak: ilan edilen her coin kabul edilir', async () => {
    for (const coin of ILAN_EDILEN_COINLER) {
      const res = await kline(`?symbol=${coin}&limit=2`);
      expect({ coin, status: res.status }).toEqual({ coin, status: 200 });
    }
  });
});
