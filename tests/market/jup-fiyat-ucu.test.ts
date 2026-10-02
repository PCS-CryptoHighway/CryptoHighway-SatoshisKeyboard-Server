/**
 * JUP `/market/prices`te (web-6 bulgusu, 2026-10-02).
 *
 * Ölçülen: uç yalnız `SYMBOL_TO_COINGECKO` (BTC · ETH · SOL · PAXG) okuyordu;
 * `binance.service` JUP'u yazdığı hâlde yanıtta JUP hiç yoktu → oturumsuz
 * istemcide (web `priceFeed.ts`, saniyede bir yoklama) JUP kalıcı OFFLINE.
 *
 *   J1 taze JUP tiki → `GET /market/prices` yanıtında `data.JUP`
 *   J2 tik yok ya da eşikten eski → JUP anahtarı YOK (OFFLINE dürüst); bayat
 *      `proxy:price:jupiter` önbelleği fiyat diye dönmez (uydurma yok)
 *   J3 eski dört coin aynen `proxy:price:*`tan, JUP eklenince değişmedi
 *   J4 tazelik penceresi Kasa okuyucusununkiyle AYNI (`coinFiyatKaynagi`):
 *      ikinci bir sayı yok; coin başına eşik oradan gelir
 *   J5 tik kaynaklı küme = ilan edilen kapsam − önbellek haritası = [JUP]
 *
 * Canlı Redis'e YAZILMAZ: redis modülü bellekte sahte (sıralı küme dahil).
 */
import express from 'express';
import request from 'supertest';

const kv = new Map<string, string>();
const zset = new Map<string, Array<{ score: number; value: string }>>();
const zRangeCagrilari: Array<{ key: string; max: number; min: number }> = [];

type ZRangeSecenek = { BY?: string; REV?: boolean; LIMIT?: { offset: number; count: number } };

async function zRangeSahte(key: string, a: number, b: number, o?: ZRangeSecenek): Promise<string[]> {
  if (o?.BY !== 'SCORE' || !o.REV) throw new Error('bu sahte yalnız BY SCORE REV destekler');
  zRangeCagrilari.push({ key, max: a, min: b });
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
import { getPrices, TIK_KAYNAKLI_COINLER } from '../../src/features/market/market.service';
import { coinFiyatKaynagi } from '../../src/features/marketplace/coin-fiyati';
import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';

const app = express();
app.use('/market', marketRouter);

function tik(sym: string, at: number, price: number) {
  const k = `market:ticks:${sym}:1s`;
  zset.set(k, [...(zset.get(k) ?? []), { score: at, value: `${at}:${price}` }]);
}

beforeEach(() => {
  kv.clear();
  zset.clear();
  zRangeCagrilari.length = 0;
});

describe('JUP /market/prices', () => {
  it('J1 taze JUP tiki → yanıtta data.JUP', async () => {
    tik('JUP', Date.now() - 1_000, 0.5123);
    const res = await request(app).get('/market/prices');
    expect(res.status).toBe(200);
    expect(res.body.data.JUP).toBe(0.5123);
  });

  it('J1b birden çok tikte EN SON tik döner', async () => {
    const t = Date.now();
    tik('JUP', t - 3_000, 0.5);
    tik('JUP', t - 1_000, 0.52);
    const res = await request(app).get('/market/prices');
    expect(res.body.data.JUP).toBe(0.52);
  });

  it('J2 tik yoksa JUP YOK; bayat proxy:price:jupiter fiyat diye dönmez', async () => {
    kv.set('proxy:price:jupiter', '0.99');
    const res = await request(app).get('/market/prices');
    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty('JUP');
  });

  it('J2b eşikten eski tik (10 dk) → JUP YOK', async () => {
    tik('JUP', Date.now() - 10 * 60_000, 0.5);
    const res = await request(app).get('/market/prices');
    expect(res.body.data).not.toHaveProperty('JUP');
  });

  it('J2c gelecekten tik sayılmaz', async () => {
    const t = 1_800_000_000_000;
    tik('JUP', t + 1_000, 0.5);
    expect(await getPrices(coinFiyatKaynagi(), t)).toEqual({});
  });

  it('J3 eski dört coin aynen proxy:price:*tan; JUP onların yolunu değiştirmez', async () => {
    kv.set('proxy:price:bitcoin', '64000.5');
    kv.set('proxy:price:ethereum', '3100.2');
    kv.set('proxy:price:solana', '145.7');
    kv.set('proxy:price:pax-gold', '2651.25');
    tik('BTC', Date.now() - 1_000, 1); // BTC tiki yanıtı DEĞİŞTİRMEZ (önbellek yolu)
    tik('JUP', Date.now() - 1_000, 0.51);
    const res = await request(app).get('/market/prices');
    expect(res.body.data).toEqual({ BTC: 64000.5, ETH: 3100.2, SOL: 145.7, PAXG: 2651.25, JUP: 0.51 });
  });

  it('J4 tazelik penceresi Kasa okuyucusununkiyle aynı (tek sayı)', async () => {
    const t = 1_800_000_000_000;
    await getPrices(undefined, t);
    const uc = zRangeCagrilari.filter((c) => c.key === 'market:ticks:JUP:1s');
    expect(uc).toHaveLength(1);

    zRangeCagrilari.length = 0;
    await coinFiyatKaynagi().olc('JUP', t);
    const kasa = zRangeCagrilari.filter((c) => c.key === 'market:ticks:JUP:1s');
    expect(kasa).toHaveLength(1);

    expect(uc[0]).toEqual(kasa[0]);
    expect(uc[0].max).toBe(t);
  });

  it('J5 tik kaynaklı küme = ilan edilen kapsam − önbellek haritası = [JUP]', () => {
    expect([...TIK_KAYNAKLI_COINLER]).toEqual(['JUP']);
    for (const c of TIK_KAYNAKLI_COINLER) expect(ILAN_EDILEN_COINLER).toContain(c);
  });
});
