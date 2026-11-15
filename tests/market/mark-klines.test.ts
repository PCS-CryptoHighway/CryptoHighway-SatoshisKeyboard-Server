/**
 * `GET /market/mark-klines` — S-P08g · P08-PLAN §4 S3 (perp mark 1h mumu, 2026-11-02)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  M1 — SK şemsiyesi KAPALI → 404; kaynağa gidilmez.
 *  M2 — Geçerli sorgu → 200; kaynak `fapi/v1/markPriceKlines` (sunucu içi P08 hattıyla aynı uç)
 *       `BTCUSDT` + 1h + 60 (varsayılanlar) ile; gövde kaynağın sayıları, hacim 0, cevap şemasından geçer.
 *  M3 — Redis TTL = min(aralık / 2, 30 sn) (X268); anahtar spot uçtan ayrı; ikinci çağrı önbellekten.
 *  M3b — X268 tavanı: 1m kuralın kendisi (30) · uzun aralık 30'a iner · spot kural aynen ·
 *        süre dolunca yeniden gidiş bütçe sayacına ağırlığı kadar yazar.
 *  M4 — Zod: perp kapsamı dışı (spot kapsamındaki ETH dahil), aralık, limit, dizi → 400; kaynağa gidilmez.
 *  M5 — Ağırlık kademesi (Binance tablosu; ölçüm 2026-11-01 23:42Z ile uyumlu).
 *  M6 — Bütçe: IP sayacı + istek ağırlığı tavanı geçerse kaynağa gidilmez → 503 + Retry-After.
 *  M7 — Sayaç borsanın `x-mbx-used-weight-1m` başlığıyla düzelir (IP geneli).
 *  M8 — 429/418 → `Retry-After` (yoksa 60 sn) süresince kaynağa gidilmez; süre bitince gidilir.
 *  M9 — Kaynak hatası / boş / bozuk satır / şema dışı sayı → 503 MARK_KLINES_OFFLINE; önbelleğe yazılmaz.
 *  M10 — Redis okunamazsa uç yine çalışır (yumuşak bağımlılık).
 * Fikstür satırları gerçek kaynaktan (2026-11-01 23:42Z `markPriceKlines?symbol=BTCUSDT&interval=1h&limit=2`).
 */
import request from 'supertest';

jest.mock('../../src/core/config/redis', () => {
  const mockDepo = new Map<string, string>();
  return {
    __esModule: true,
    mockDepo,
    default: {
      get: jest.fn(async (k: string) => mockDepo.get(k) ?? null),
      set: jest.fn(async (k: string, v: string) => {
        mockDepo.set(k, v);
        return 'OK';
      }),
      // X26: ortak atomik sayaç (`fapi.butce.ts`) INCRBY / DECRBY / PEXPIRE
      incrBy: jest.fn(async (k: string, n: number) => {
        const v = Number(mockDepo.get(k) ?? 0) + n;
        mockDepo.set(k, String(v));
        return v;
      }),
      decrBy: jest.fn(async (k: string, n: number) => {
        const v = Number(mockDepo.get(k) ?? 0) - n;
        mockDepo.set(k, String(v));
        return v;
      }),
      pExpire: jest.fn().mockResolvedValue(true),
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
import { klinesOnbellekAnahtari, klinesTtlSaniye } from '../../src/features/market/klines.service';
import { markKlinesCevapSemasi, markKlinesSorguSemasi } from '../../src/features/market/mark-klines.schema';
import {
  FAPI_AGIRLIK_TAVANI,
  FAPI_BEKLE_ANAHTARI,
  MARK_KLINES_KAYNAK_URL,
  MARK_KLINES_TTL_TAVANI_SN,
  fapiAgirlikAnahtari,
  getMarkKlines,
  markKlinesAgirligi,
  markKlinesOnbellekAnahtari,
} from '../../src/features/market/mark-klines.service';
import { PERP_REST } from '../../src/features/sk-train/perp.kaynak';
import * as redisModulu from '../../src/core/config/redis';
import * as skServisi from '../../src/features/sk/sk.service';

const redisMock = (redisModulu as unknown as { default: Record<string, jest.Mock> }).default;
const depo = (redisModulu as unknown as { mockDepo: Map<string, string> }).mockDepo;
const skAcikMi = skServisi.skAcikMi as jest.Mock;
const axiosGet = (axios as unknown as { get: jest.Mock }).get;

// Gerçek kaynak satırları (12 alan; [5] hacim yerine "0").
const KAYNAK = [
  [1793570400000, '77855.50000000', '77879.90650725', '77603.50000000', '77791.30000000', '0', 1793573999999, '0', 3600, '0', '0', '0'],
  [1793574000000, '77791.40000000', '78385.30000000', '77791.14303623', '78264.60000000', '0', 1793577599999, '0', 2532, '0', '0', '0'],
];
const tamam = (agirlik?: number) => ({ data: KAYNAK, headers: agirlik === undefined ? {} : { 'x-mbx-used-weight-1m': String(agirlik) } });
const sinir = (durum: number, retryAfter?: string) =>
  Object.assign(new Error(`Request failed with status code ${durum}`), { response: { status: durum, headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter } } });
/** Geçmiş sabit an (sk-saat-test S6: ileri tarih yok) — dakikanın 15. saniyesi. */
const AN = 1_793_574_015_000;
const q = (ek: Record<string, unknown> = {}) => markKlinesSorguSemasi.parse({ symbol: 'BTC', ...ek });

beforeEach(() => {
  depo.clear();
  jest.clearAllMocks();
  skAcikMi.mockResolvedValue(true);
  axiosGet.mockResolvedValue(tamam(7));
});

const mark = (s: string) => request(app).get(`/market/mark-klines${s}`);

describe('GET /market/mark-klines', () => {
  it('M1 · SK şemsiyesi kapalı → 404, kaynağa gidilmez', async () => {
    skAcikMi.mockResolvedValue(false);
    const res = await mark('?symbol=BTC');
    expect(res.status).toBe(404);
    expect(axiosGet).not.toHaveBeenCalled();
  });

  it('M2 · varsayılan 1h × 60, kaynak perp mark ucu; gövde kaynağın sayıları, hacim 0, cevap şemasından geçer', async () => {
    const res = await mark('?symbol=btc');
    expect(res.status).toBe(200);
    expect(axiosGet).toHaveBeenCalledTimes(1);
    const [url, ayar] = axiosGet.mock.calls[0];
    expect(url).toBe(MARK_KLINES_KAYNAK_URL);
    expect(MARK_KLINES_KAYNAK_URL).toBe(`${PERP_REST}/markPriceKlines`); // sunucu içi P08 hattıyla tek kaynak
    expect(ayar.params).toEqual({ symbol: 'BTCUSDT', interval: '1h', limit: 60 });
    expect(res.body.data).toEqual({
      symbol: 'BTC',
      interval: '1h',
      source: 'binance-usdm-mark',
      candles: [
        { openTime: 1793570400000, open: 77855.5, high: 77879.90650725, low: 77603.5, close: 77791.3, volume: 0, closeTime: 1793573999999 },
        { openTime: 1793574000000, open: 77791.4, high: 78385.3, low: 77791.14303623, close: 78264.6, volume: 0, closeTime: 1793577599999 },
      ],
    });
    expect(markKlinesCevapSemasi.safeParse(res.body.data).success).toBe(true);
  });

  it('M2 · kaynağın [5] alanı sıfır değilse de hacim 0 (mark mumunda hacim yok; alan "ignore")', async () => {
    axiosGet.mockResolvedValueOnce({ data: [[1793570400000, '77855.5', '77879.9', '77603.5', '77791.3', '5', 1793573999999]], headers: {} });
    const res = await mark('?symbol=BTC&limit=1');
    expect(res.status).toBe(200);
    expect(res.body.data.candles.map((m: { volume: number }) => m.volume)).toEqual([0]);
  });

  it('M3 · TTL = min(aralık/2, 30 sn), anahtar spot uçtan ayrı, ikinci çağrı önbellekten', async () => {
    const ilk = await mark('?symbol=BTC&interval=1h&limit=60');
    const ikinci = await mark('?symbol=BTC&interval=1h&limit=60');
    expect([ilk.status, ikinci.status]).toEqual([200, 200]);
    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect(ikinci.body).toEqual(ilk.body);
    const yazim = redisMock.setEx.mock.calls.find(([k]) => k === 'market:mark-klines:BTC:1h:60');
    // X268: mark mumu en çok 30 sn eski; ekrandaki soluk etiket KARAR 97 Ek 1 (önce 1800 = aralık/2).
    expect(yazim?.[1]).toBe(30);
    expect(markKlinesOnbellekAnahtari(q())).not.toBe(klinesOnbellekAnahtari({ symbol: 'BTC', interval: '1h', limit: 60 }));
    await mark('?symbol=BTC&interval=15m&limit=96');
    // X268: 15m da 30 sn'ye iner (önce 450 = aralık/2).
    expect(redisMock.setEx.mock.calls.find(([k]) => k === 'market:mark-klines:BTC:15m:96')?.[1]).toBe(30);
  });

  it.each([
    ['1m', 30, 30], // kısa aralık: kuralın kendisi (aralık/2 = 30) — değişmez
    ['3m', 90, 30],
    ['1h', 1800, 30],
    ['1d', 43_200, 30],
  ] as const)('M3b · %s: spot kural %d sn aynen, mark %d sn', async (aralik, spot, mark_) => {
    expect(MARK_KLINES_TTL_TAVANI_SN).toBe(30);
    expect(klinesTtlSaniye(aralik)).toBe(spot); // spot ucun ortak kuralı dokunulmadı
    expect((await getMarkKlines(q({ interval: aralik }), AN)).cevap).not.toBeNull();
    expect(redisMock.setEx.mock.calls.find(([k]) => k === `market:mark-klines:BTC:${aralik}:60`)?.[1]).toBe(mark_);
  });

  it('M3b · süre dolunca yeniden gidiş: sayaç ağırlık kadar artar, tavan aynen', async () => {
    const anahtar = 'market:mark-klines:BTC:1h:60';
    axiosGet.mockResolvedValue(tamam()); // başlıksız: sayaç yalnız kendi ağırlığıyla yürür (M7 kuralı)
    expect((await getMarkKlines(q(), AN)).cevap).not.toBeNull();
    expect((await getMarkKlines(q(), AN + 1_000)).cevap).not.toBeNull(); // önbellekten
    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect(Number(depo.get(fapiAgirlikAnahtari(AN)))).toBe(markKlinesAgirligi(60));
    depo.delete(anahtar); // 30 sn doldu (Redis süresi)
    expect((await getMarkKlines(q(), AN + 31_000)).cevap).not.toBeNull();
    expect(axiosGet).toHaveBeenCalledTimes(2);
    expect(Number(depo.get(fapiAgirlikAnahtari(AN)))).toBe(2 * markKlinesAgirligi(60));
    expect(FAPI_AGIRLIK_TAVANI).toBe(1200);
  });

  it.each([
    ['spot kapsamında ama perp kapsamı dışı', '?symbol=ETH'],
    ['kapsam dışı', '?symbol=DOGE'],
    ['eksik sembol', ''],
    ['DİZİ sembol', '?symbol=BTC&symbol=BTC'],
    ['bilinmeyen aralık', '?symbol=BTC&interval=2m'],
    ['ay aralığı 1M', '?symbol=BTC&interval=1M'],
    ['limit 0', '?symbol=BTC&limit=0'],
    ['limit 1001', '?symbol=BTC&limit=1001'],
    ['limit sayı değil', '?symbol=BTC&limit=abc'],
  ])('M4 · %s → 400, kaynağa gidilmez', async (_ad, s) => {
    const res = await mark(s);
    expect(res.status).toBe(400);
    expect(axiosGet).not.toHaveBeenCalled();
  });

  it('M5 · ağırlık kademesi', () => {
    expect([1, 99, 100, 499, 500, 1000, 1001].map(markKlinesAgirligi)).toEqual([1, 1, 2, 2, 5, 5, 10]);
  });

  it('M6 · bütçe: sayaç + ağırlık tavanı geçerse kaynağa gidilmez; tavanın tam üstünde değil, sınırda gidilir', async () => {
    depo.set(fapiAgirlikAnahtari(AN), String(FAPI_AGIRLIK_TAVANI - 1));
    expect((await getMarkKlines(q(), AN)).cevap).not.toBeNull(); // 1199 + 1 = 1200: sınırda
    expect(axiosGet).toHaveBeenCalledTimes(1);
    depo.clear();
    depo.set(fapiAgirlikAnahtari(AN), String(FAPI_AGIRLIK_TAVANI - 4));
    expect(await getMarkKlines(q({ limit: 500 }), AN)).toEqual({ cevap: null, bekleSn: 45 }); // 1196 + 5 > 1200; dakika sonuna 45 sn
    expect(axiosGet).toHaveBeenCalledTimes(1);
    // önceki dakikanın sayacı bu dakikayı kapatmaz
    expect((await getMarkKlines(q({ limit: 500 }), AN + 60_000)).cevap).not.toBeNull();
  });

  it('M6 · uç: bütçe dolu → 503 MARK_KLINES_OFFLINE + Retry-After', async () => {
    const simdi = Date.now();
    for (const t of [simdi, simdi + 60_000]) depo.set(fapiAgirlikAnahtari(t), String(FAPI_AGIRLIK_TAVANI));
    const res = await mark('?symbol=BTC');
    expect([res.status, res.body.code]).toEqual([503, 'MARK_KLINES_OFFLINE']);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(axiosGet).not.toHaveBeenCalled();
  });

  it('M7 · sayaç borsanın başlığıyla düzelir (IP geneli); başlık yoksa kendi ağırlığı eklenir', async () => {
    axiosGet.mockResolvedValueOnce(tamam(37));
    await getMarkKlines(q(), AN);
    expect(depo.get(fapiAgirlikAnahtari(AN))).toBe('37');
    depo.delete('market:mark-klines:BTC:1h:60');
    axiosGet.mockResolvedValueOnce(tamam());
    await getMarkKlines(q({ limit: 100 }), AN);
    expect(depo.get(fapiAgirlikAnahtari(AN))).toBe('39'); // 37 + 2
    // X26: sayaç `set` ile ezilmez (atomik INCRBY); ömür 61 sn
    expect(redisMock.setEx.mock.calls.filter(([k]) => k === fapiAgirlikAnahtari(AN))).toEqual([]);
    expect(redisMock.pExpire.mock.calls.filter(([k]) => k === fapiAgirlikAnahtari(AN)).every(([, ms]) => ms === 61_000)).toBe(true);
  });

  it('M8 · 429 Retry-After 30 → 30 sn kaynağa gidilmez, süre bitince gidilir', async () => {
    axiosGet.mockRejectedValueOnce(sinir(429, '30'));
    expect(await getMarkKlines(q(), AN)).toEqual({ cevap: null, bekleSn: 30 });
    expect(depo.get(FAPI_BEKLE_ANAHTARI)).toBe(String(AN + 30_000));
    expect(await getMarkKlines(q(), AN + 10_000)).toEqual({ cevap: null, bekleSn: 20 });
    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect((await getMarkKlines(q(), AN + 30_000)).cevap).not.toBeNull();
    expect(axiosGet).toHaveBeenCalledTimes(2);
  });

  it('M8 · 418 Retry-After yok → 60 sn', async () => {
    axiosGet.mockRejectedValueOnce(sinir(418));
    expect(await getMarkKlines(q(), AN)).toEqual({ cevap: null, bekleSn: 60 });
    expect(redisMock.set).toHaveBeenCalledWith(FAPI_BEKLE_ANAHTARI, String(AN + 60_000), { PX: 60_000 });
  });

  it.each([
    ['ağ hatası', () => axiosGet.mockRejectedValueOnce(new Error('ECONNRESET'))],
    ['5xx', () => axiosGet.mockRejectedValueOnce(sinir(502))],
    ['boş dizi', () => axiosGet.mockResolvedValueOnce({ data: [], headers: {} })],
    ['dizi değil', () => axiosGet.mockResolvedValueOnce({ data: { code: -1121 }, headers: {} })],
    ['bozuk satır', () => axiosGet.mockResolvedValueOnce({ data: [KAYNAK[0], [1, 'x']], headers: {} })],
    ['şema dışı sayı (fiyat 0)', () => axiosGet.mockResolvedValueOnce({ data: [[1793570400000, '0', '1', '0', '1', '0', 1793573999999]], headers: {} })],
  ])('M9 · %s → 503 MARK_KLINES_OFFLINE, önbelleğe yazılmaz', async (_ad, kur) => {
    kur();
    const res = await mark('?symbol=BTC');
    expect([res.status, res.body.code]).toEqual([503, 'MARK_KLINES_OFFLINE']);
    expect(res.headers['retry-after']).toBeUndefined();
    expect(depo.has('market:mark-klines:BTC:1h:60')).toBe(false);
  });

  it('M10 · Redis okunamazsa uç yine çalışır', async () => {
    redisMock.get.mockRejectedValue(new Error('redis down'));
    try {
      const res = await mark('?symbol=BTC');
      expect(res.status).toBe(200);
      expect(res.body.data.candles).toHaveLength(2);
    } finally {
      redisMock.get.mockImplementation(async (k: string) => depo.get(k) ?? null);
    }
  });
});
