/**
 * K163 (c) + (d) · `/market/tickers` EKLEME alanları `open24h` + `open24hAt` (DERSLER KARAR 163, 2026-11-16).
 * Kaynak: Binance spot `ticker/24hr` `openPrice` + `openTime`, Train'in ortak okuyucusu (`sk-train/hacim24.ts › ticker24Al`).
 *
 *   A1 alan dolu: Binance akışındaki her coin `open24h` = openPrice, `open24hAt` = openTime; var olan alanlar aynen
 *   A2 Binance'te olmayan coin (akış haritasında yok): alan YOK, Binance'e hiç gidilmez
 *   A3 Binance hatası (iki kaynak 5xx · ağ hatası · bozuk gövde · openPrice yok): alan YOK, cevabın geri kalanı aynen
 *   A4 zaman aşımı: okuyucu `beklemeMs` içinde dönmezse alan YOK, cevap beklemez; geç gelen cevap önbelleği doldurur
 *   A5 önbellek paylaşımı: market'in yazdığı kaydı Train okur (Binance'e gitmeden, eski dört alan aynen) ve tersi
 *   A6 hata arası + tek uçuş: hata sonrası 30 sn aynı pariteye gidilmez; eşzamanlı okumalar tek isteği paylaşır
 *   A7 CoinGecko boşsa `[]` (bugünkü gibi), Binance'e gidilmez
 *
 * Canlı Redis'e YAZILMAZ: redis modülü bellekte sahte (gerçek `market:ticker24:BTCUSDT` anahtarı canlı sunucunundur).
 */
jest.mock('axios', () => {
  const get = jest.fn();
  return { __esModule: true, default: { get }, get };
});

const kv = new Map<string, string>();
const pxOmur = new Map<string, number>();

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (k: string) => kv.get(k) ?? null),
    set: jest.fn(async (k: string, v: string, o?: { PX?: number }) => {
      kv.set(k, v);
      if (o?.PX) pxOmur.set(k, o.PX);
      return 'OK';
    }),
    setEx: jest.fn(async (k: string, _ttl: number, v: string) => (kv.set(k, v), 'OK')),
    isOpen: false,
  },
}));

import axios from 'axios';
import express from 'express';
import request from 'supertest';

import marketRouter from '../../src/features/market/market.route';
import { getTickers } from '../../src/features/market/market.service';
import { ACILIS24_HATA_ARASI_MS, ACILIS24_OMRU_MS, acilis24DurumunuSifirla } from '../../src/features/market/acilis24';
import { binanceSpotParitesi } from '../../src/features/market/binance.service';
import {
  HACIM24_AGIRLIGI,
  HACIM24_KAYNAKLARI,
  hacim24Al,
  hacim24HizDurumunuSifirla,
  hacim24OnbellekAnahtari,
  hacim24SpotRedisiniAyarla,
  ticker24Al,
} from '../../src/features/sk-train/hacim24';
import { sahteSpotRedis } from '../utils/sahte-spot-redis';

const get = axios.get as jest.Mock;
const app = express();
app.use('/market', marketRouter);

// Binance 2026-11-16 01:14 UTC gerçek cevabının biçimi (BTCUSDT · PAXGUSDT ölçüldü; sayılar o cevaptan).
const B24: Record<string, Record<string, unknown>> = {
  BTCUSDT: { symbol: 'BTCUSDT', priceChangePercent: '3.103', openPrice: '62936.86000000', quoteVolume: '1803259685.67964210', openTime: 1794705243006, closeTime: 1794791643006, lastPrice: '64890.01000000' },
  ETHUSDT: { symbol: 'ETHUSDT', priceChangePercent: '1.5', openPrice: '2400.10000000', quoteVolume: '900000000.0', openTime: 1794705243100, closeTime: 1794791643100, lastPrice: '2436.1' },
  SOLUSDT: { symbol: 'SOLUSDT', priceChangePercent: '-2.0', openPrice: '150.00000000', quoteVolume: '300000000.0', openTime: 1794705243200, closeTime: 1794791643200, lastPrice: '147' },
  PAXGUSDT: { symbol: 'PAXGUSDT', priceChangePercent: '1.824', openPrice: '3794.35000000', quoteVolume: '10164333.32706200', openTime: 1794705243982, closeTime: 1794791643982, lastPrice: '3863.57000000' },
};

// CoinGecko `coins/markets` kaydı: dört coin + Binance akışında olmayan bir coin (tether → USDT).
const cg = (id: string, symbol: string, fiyat: number) => ({
  id, symbol, name: id, image: `https://img/${id}.png`, current_price: fiyat, high_24h: fiyat * 1.1, low_24h: fiyat * 0.9,
  price_change_24h: fiyat * 0.01, price_change_percentage_24h: 1, price_change_percentage_1h_in_currency: 0.1,
  price_change_percentage_7d_in_currency: 2, total_volume: 1000, market_cap: 1e9,
});
const CG = [cg('bitcoin', 'btc', 64800), cg('ethereum', 'eth', 2430), cg('solana', 'sol', 148), cg('pax-gold', 'paxg', 3860), cg('tether', 'usdt', 1)];
const ESKI_ALANLAR = ['symbol', 'name', 'image', 'currentPrice', 'high24h', 'low24h', 'priceChange24h', 'priceChangePercentage24h', 'priceChangePercentage1h', 'priceChangePercentage7d', 'totalVolume', 'marketCap'];

type Binance = (symbol: string, url: string) => unknown | Promise<unknown>;
const cevap = (status: number, data: unknown, headers: Record<string, string> = {}) => ({ status, data, headers });
let binance: Binance = (s) => cevap(200, B24[s]);
let coinGecko: unknown[] = CG;

const binanceCagrilari = () => get.mock.calls.filter((c) => HACIM24_KAYNAKLARI.includes(c[0])).map((c) => c[1].params.symbol as string);

beforeEach(() => {
  kv.clear();
  pxOmur.clear();
  get.mockReset();
  get.mockImplementation(async (url: string, o: { params: { symbol: string } }) => {
    if (url.includes('coingecko')) return { data: coinGecko };
    return binance(o.params.symbol, url);
  });
  binance = (s) => cevap(200, B24[s], { 'x-mbx-used-weight-1m': '2' });
  coinGecko = CG;
  acilis24DurumunuSifirla();
  hacim24HizDurumunuSifirla();
  hacim24SpotRedisiniAyarla(sahteSpotRedis().r);
});
afterAll(() => hacim24SpotRedisiniAyarla());

const tickers = async () => {
  const r = await request(app).get('/market/tickers');
  expect(r.status).toBe(200);
  return r.body.data as Array<Record<string, unknown>>;
};
const bySym = (d: Array<Record<string, unknown>>) => Object.fromEntries(d.map((t) => [t.symbol as string, t]));

/** Binance hiç yokken (bugünkü) cevap — var olan alanların referansı. */
async function bugunku(): Promise<Array<Record<string, unknown>>> {
  const eski = binance;
  binance = () => cevap(503, {});
  const d = await tickers();
  binance = eski;
  kv.clear();
  acilis24DurumunuSifirla();
  hacim24HizDurumunuSifirla();
  get.mockClear();
  return d;
}

describe('K163 · /market/tickers open24h + open24hAt', () => {
  it('A1 alan dolu (Binance openPrice + openTime); var olan alanlar aynen; ağırlık tek sembol 2', async () => {
    const referans = await bugunku();
    const d = await tickers();
    const t = bySym(d);
    expect(t.BTC).toMatchObject({ open24h: 62936.86, open24hAt: 1794705243006 });
    expect(t.ETH).toMatchObject({ open24h: 2400.1, open24hAt: 1794705243100 });
    expect(t.SOL).toMatchObject({ open24h: 150, open24hAt: 1794705243200 });
    expect(t.PAXG).toMatchObject({ open24h: 3794.35, open24hAt: 1794705243982 });
    // Var olan alanlar: anlamı da değeri de aynı (eski istemci bozulmaz).
    d.forEach((x, i) => {
      for (const a of ESKI_ALANLAR) expect([a, x[a]]).toEqual([a, referans[i]![a]]);
    });
    expect(Object.keys(t.BTC!).sort()).toEqual([...ESKI_ALANLAR, 'open24h', 'open24hAt'].sort());
    expect(HACIM24_AGIRLIGI).toBe(2);
    expect(binanceCagrilari().sort()).toEqual(['BTCUSDT', 'ETHUSDT', 'PAXGUSDT', 'SOLUSDT']);
    expect(pxOmur.get(hacim24OnbellekAnahtari('BTCUSDT'))).toBe(ACILIS24_OMRU_MS);
    // İkinci okuma ortak önbellekten: Binance'e gidilmez.
    get.mockClear();
    expect(bySym(await tickers()).BTC).toMatchObject({ open24h: 62936.86, open24hAt: 1794705243006 });
    expect(binanceCagrilari()).toEqual([]);
  });

  it("A2 Binance'te olmayan coin: alan YOK, Binance'e gidilmez (akışın kendi haritası)", async () => {
    expect(binanceSpotParitesi('USDT')).toBeUndefined();
    expect(binanceSpotParitesi('BTC')).toBe('BTCUSDT');
    const t = bySym(await tickers());
    expect(t.USDT).toBeDefined();
    expect('open24h' in t.USDT!).toBe(false);
    expect('open24hAt' in t.USDT!).toBe(false);
    expect(binanceCagrilari()).not.toContain('USDTUSDT');
  });

  it.each([
    ['iki kaynak 5xx', () => cevap(503, {})],
    ['ağ hatası', () => Promise.reject(new Error('ECONNRESET'))],
    ['429', () => cevap(429, {}, { 'retry-after': '30' })],
    ['bozuk gövde', (s: string) => cevap(200, { symbol: s })],
    ['openPrice yok', (s: string) => cevap(200, { ...B24[s], openPrice: undefined })],
    ['openPrice sayı değil', (s: string) => cevap(200, { ...B24[s], openPrice: 'x' })],
    ['openTime yok', (s: string) => cevap(200, { ...B24[s], openTime: undefined })],
  ] as Array<[string, Binance]>)('A3 Binance %s → alan YOK, geri kalanı aynen', async (_ad, b) => {
    const referans = await bugunku();
    binance = b;
    const d = await tickers();
    expect(d).toEqual(referans);
    for (const x of d) expect(['open24h' in x, 'open24hAt' in x]).toEqual([false, false]);
  });

  it('A4 zaman aşımı: okuyucu geç kalırsa alan YOK ve cevap beklemez; geç cevap ortak önbelleği doldurur', async () => {
    let birak!: () => void;
    const kapi = new Promise<void>((r) => (birak = r));
    binance = async (s) => (await kapi, cevap(200, B24[s]));
    const t0 = Date.now();
    const d = await getTickers({ beklemeMs: 50 });
    expect(Date.now() - t0).toBeLessThan(1_000);
    for (const x of d) expect('open24h' in x).toBe(false);
    birak();
    await new Promise((r) => setTimeout(r, 20));
    expect(JSON.parse(kv.get(hacim24OnbellekAnahtari('BTCUSDT'))!)).toMatchObject({ acilis: 62936.86, acilisMs: 1794705243006 });
    expect(bySym(await getTickers({ beklemeMs: 50 })).BTC).toMatchObject({ open24h: 62936.86 });
  });

  it('A5 önbellek paylaşımı: market yazar → Train okur (Binance yok, eski dört alan); Train yazar → market okur', async () => {
    await tickers();
    get.mockClear();
    const train = await hacim24Al('BTCUSDT', 60_000);
    expect(train.durum).toBe('VAR');
    expect(train.durum === 'VAR' && Object.keys(train.hacim).sort()).toEqual(['alindiMs', 'degisimYuzde', 'hacimUsd', 'sembol']);
    expect(train).toMatchObject({ hacim: { sembol: 'BTCUSDT', hacimUsd: 1803259685.6796421, degisimYuzde: 3.103 } });
    expect(binanceCagrilari()).toEqual([]);

    kv.clear();
    acilis24DurumunuSifirla();
    get.mockClear();
    expect((await hacim24Al('ETHUSDT', 60_000)).durum).toBe('VAR'); // Train önce okur (P07 ömrü)
    expect(binanceCagrilari()).toEqual(['ETHUSDT']);
    get.mockClear();
    const t = bySym(await tickers());
    expect(t.ETH).toMatchObject({ open24h: 2400.1, open24hAt: 1794705243100 });
    expect(binanceCagrilari()).not.toContain('ETHUSDT');
  });

  it('A5b Train davranışı aynen: openPrice olmayan gövdede de VAR; eski önbellek kaydı (açılışsız) Train için VAR, market için alan yok', async () => {
    binance = (s) => cevap(200, { symbol: s, priceChangePercent: '-3.036', quoteVolume: '1801439.65670000' });
    expect(await hacim24Al('ATOMUSDT', 60_000, { saat: () => 1_000 })).toEqual({ durum: 'VAR', hacim: { sembol: 'ATOMUSDT', hacimUsd: 1801439.6567, degisimYuzde: -3.036, alindiMs: 1_000 } });
    expect(await ticker24Al('ATOMUSDT', 60_000)).toEqual({ durum: 'VAR', ozet: { sembol: 'ATOMUSDT', hacimUsd: 1801439.6567, degisimYuzde: -3.036, alindiMs: 1_000 } });
    kv.set(hacim24OnbellekAnahtari('BTCUSDT'), JSON.stringify({ sembol: 'BTCUSDT', hacimUsd: 5, degisimYuzde: 1, alindiMs: 7 }));
    expect(await hacim24Al('BTCUSDT', 60_000)).toEqual({ durum: 'VAR', hacim: { sembol: 'BTCUSDT', hacimUsd: 5, degisimYuzde: 1, alindiMs: 7 } });
    get.mockClear();
    const t = bySym(await tickers());
    expect('open24h' in t.BTC!).toBe(false);
    expect(binanceCagrilari()).not.toContain('BTCUSDT');
  });

  it('A6 hata arası (30 sn) + tek uçuş', async () => {
    let saat = 1_000_000;
    binance = () => cevap(503, {});
    await getTickers({ saat: () => saat });
    const ilk = binanceCagrilari().length;
    expect(ilk).toBe(8); // 4 parite × 2 kaynak
    get.mockClear();
    binance = (s) => cevap(200, B24[s]);
    saat += ACILIS24_HATA_ARASI_MS - 1;
    for (const x of await getTickers({ saat: () => saat })) expect('open24h' in x).toBe(false);
    expect(binanceCagrilari()).toEqual([]);
    saat += 1;
    expect(bySym(await getTickers({ saat: () => saat })).BTC).toMatchObject({ open24h: 62936.86 });

    kv.clear();
    acilis24DurumunuSifirla();
    get.mockClear();
    await Promise.all([getTickers(), getTickers(), getTickers()]);
    expect(binanceCagrilari().sort()).toEqual(['BTCUSDT', 'ETHUSDT', 'PAXGUSDT', 'SOLUSDT']);
  });

  it("A7 CoinGecko boş → [] (bugünkü gibi), Binance'e gidilmez", async () => {
    coinGecko = [];
    expect(await tickers()).toEqual([]);
    expect(binanceCagrilari()).toEqual([]);
  });
});
