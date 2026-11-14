/**
 * X226 · X163-S1 — `/market/prices` yanıtına add-only `olcum` (coin başına tik fiyatı + anı + eşik).
 * Plan: kök `X163-OLCUM-PLAN-2026-11-13.md` §5 S1. Ölçülen: yanıtta coin başına zaman damgası yoktu (yalnız `data`);
 * iOS yedek kipi tazeliği bilemiyordu.
 *
 *   F1 taze tik → `olcum.<coin>` = { price: tik fiyatı, asOf: tikin anı (ms), tazeMs: COIN_TAZE_MS } — beş ilan edilen coinin hepsi
 *   F2 coin başına eşik: BTC/ETH/SOL 5 sn · PAXG 33 sn · JUP 39 sn — sınırda var, sınırın 1 ms ötesinde YOK
 *   F3 `proxy:price:*` dolu ama tik yok → `data`da var, `olcum`da YOK (yedek uydurulmaz); gelecekten tik sayılmaz
 *   F4 `data` biçimi ve değerleri aynen (web sözleşmesi): BTC tiki `data.BTC`yi değiştirmez; tik hiç yokken `olcum` boş nesne
 *   F5 istek başına tek okuma: her coin için tek `zRange`; `data.JUP` ile `olcum.JUP.price` aynı tikten
 *
 * Canlı Redis'e YAZILMAZ: redis modülü bellekte sahte (sıralı küme dahil).
 */
import express from 'express';
import request from 'supertest';

const kv = new Map<string, string>();
const zset = new Map<string, Array<{ score: number; value: string }>>();
const zRangeCagrilari: string[] = [];

type ZRangeSecenek = { BY?: string; REV?: boolean; LIMIT?: { offset: number; count: number } };

async function zRangeSahte(key: string, a: number, b: number, o?: ZRangeSecenek): Promise<string[]> {
  if (o?.BY !== 'SCORE' || !o.REV) throw new Error('bu sahte yalnız BY SCORE REV destekler');
  zRangeCagrilari.push(key);
  const uyan = (zset.get(key) ?? [])
    .filter((e) => e.score <= a && e.score >= b)
    .sort((x, y) => y.score - x.score)
    .map((e) => e.value);
  return o.LIMIT ? uyan.slice(o.LIMIT.offset, o.LIMIT.offset + o.LIMIT.count) : uyan;
}

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (k: string) => kv.get(k) ?? null),
    zRange: jest.fn((...a: Parameters<typeof zRangeSahte>) => zRangeSahte(...a)),
    isOpen: false,
  },
}));

import marketRouter from '../../src/features/market/market.route';
import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';
import { getOlculmusFiyatlar } from '../../src/features/market/market.service';
import { COIN_TAZE_MS, coinFiyatKaynagi } from '../../src/features/marketplace/coin-fiyati';

const app = express();
app.use('/market', marketRouter);

function tik(sym: string, at: number, price: number) {
  const k = `market:ticks:${sym}:1s`;
  zset.set(k, [...(zset.get(k) ?? []), { score: at, value: `${at}:${price}` }]);
}

const T = 1_800_000_000_000;

beforeEach(() => {
  kv.clear();
  zset.clear();
  zRangeCagrilari.length = 0;
});

describe('X226 · /market/prices olcum', () => {
  it('F1 taze tik → olcum { price, asOf = tikin anı, tazeMs = coin eşiği } (beş coin)', async () => {
    const fiyat: Record<string, number> = { BTC: 64001.2, ETH: 3101.5, SOL: 145.9, JUP: 0.5123, PAXG: 2650.4 };
    for (const c of ILAN_EDILEN_COINLER) tik(c, T - 1_234, fiyat[c]!);
    const olcum = await getOlculmusFiyatlar(coinFiyatKaynagi(), T);
    expect(Object.keys(olcum).sort()).toEqual([...ILAN_EDILEN_COINLER].sort());
    for (const c of ILAN_EDILEN_COINLER) expect(olcum[c]).toEqual({ price: fiyat[c], asOf: T - 1_234, tazeMs: COIN_TAZE_MS[c] });
    // HTTP yolunda da (Date.now saatiyle).
    const simdi = Date.now();
    tik('BTC', simdi - 500, 64010);
    const res = await request(app).get('/market/prices');
    expect(res.status).toBe(200);
    expect(res.body.olcum.BTC).toEqual({ price: 64010, asOf: simdi - 500, tazeMs: 5_000 });
  });

  it('F2 coin başına eşik: sınırda var, 1 ms ötesinde yok', async () => {
    expect(COIN_TAZE_MS).toEqual({ BTC: 5_000, ETH: 5_000, SOL: 5_000, JUP: 39_000, PAXG: 33_000 });
    for (const c of ILAN_EDILEN_COINLER) {
      zset.clear();
      tik(c, T - COIN_TAZE_MS[c], 1);
      expect((await getOlculmusFiyatlar(coinFiyatKaynagi(), T))[c]).toMatchObject({ asOf: T - COIN_TAZE_MS[c] });
      zset.clear();
      tik(c, T - COIN_TAZE_MS[c] - 1, 1);
      expect(await getOlculmusFiyatlar(coinFiyatKaynagi(), T)).not.toHaveProperty(c);
    }
    // PAXG 30 sn eski tik var (5 sn kuralı onu düşürürdü), JUP 38 sn eski var.
    zset.clear();
    tik('PAXG', T - 30_000, 2650);
    tik('JUP', T - 38_000, 0.5);
    tik('BTC', T - 6_000, 64000);
    expect(Object.keys(await getOlculmusFiyatlar(coinFiyatKaynagi(), T)).sort()).toEqual(['JUP', 'PAXG']);
  });

  it('F3 proxy:price dolu ama tik yok → data\'da var, olcum\'da yok; gelecekten tik sayılmaz', async () => {
    kv.set('proxy:price:bitcoin', '64000.5');
    kv.set('proxy:price:pax-gold', '2651.25');
    const res = await request(app).get('/market/prices');
    expect(res.body.data).toEqual({ BTC: 64000.5, PAXG: 2651.25 });
    expect(res.body.olcum).toEqual({});
    tik('BTC', T + 1_000, 1);
    expect(await getOlculmusFiyatlar(coinFiyatKaynagi(), T)).toEqual({});
  });

  it('F4 data biçimi ve değerleri aynen (web sözleşmesi); yanıtın üst anahtarları data + olcum', async () => {
    kv.set('proxy:price:bitcoin', '64000.5');
    kv.set('proxy:price:ethereum', '3100.2');
    kv.set('proxy:price:solana', '145.7');
    kv.set('proxy:price:pax-gold', '2651.25');
    const simdi = Date.now();
    tik('BTC', simdi - 1_000, 1); // BTC tiki data.BTC'yi DEĞİŞTİRMEZ (önbellek yolu)
    tik('JUP', simdi - 1_000, 0.51);
    const res = await request(app).get('/market/prices');
    expect(Object.keys(res.body).sort()).toEqual(['data', 'olcum']);
    expect(res.body.data).toEqual({ BTC: 64000.5, ETH: 3100.2, SOL: 145.7, PAXG: 2651.25, JUP: 0.51 });
    expect(res.body.olcum.BTC.price).toBe(1);
    expect(Object.keys(res.body.olcum).sort()).toEqual(['BTC', 'JUP']);
  });

  it('F5 istek başına tek okuma; data.JUP ile olcum.JUP aynı tikten', async () => {
    const simdi = Date.now();
    tik('JUP', simdi - 2_000, 0.5);
    tik('JUP', simdi - 1_000, 0.52);
    const res = await request(app).get('/market/prices');
    expect(res.body.data.JUP).toBe(0.52);
    expect(res.body.olcum.JUP).toMatchObject({ price: 0.52, asOf: simdi - 1_000 });
    const sayi = (k: string) => zRangeCagrilari.filter((x) => x === `market:ticks:${k}:1s`).length;
    for (const c of ILAN_EDILEN_COINLER) expect(sayi(c)).toBe(1);
    expect(zRangeCagrilari).toHaveLength(ILAN_EDILEN_COINLER.length);
  });
});
