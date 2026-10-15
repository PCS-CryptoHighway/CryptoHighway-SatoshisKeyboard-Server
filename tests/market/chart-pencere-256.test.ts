/**
 * `/market/chart` TİK PENCERESİ · Blok 256 (2026-10-15; DERSLER KARAR 97, Denetim 254 §B/§L)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kusur (ölçüldü, 10-15 01:54 UTC): `getTickHistory` `market:ticks:<SYM>:<iv>`
 * kümesinin TAMAMINI dönüyordu. Eski noktalar yalnız YENİ tik yazılırken
 * siliniyor (`binance.service` `zRemRangeByScore(now − TICK_RETENTION)`);
 * Binance akışı durunca küme donuyor ve uç 31,6 saatlik eğriyi "son 2 saat"
 * diye veriyordu. Depodaki öteki her fiyat okuyucusu tazelik penceresi kullanır.
 *
 *   W1 Binance durmuş + yalnız eski küme → uç eskiyi VERMEZ: boş dizi
 *      (istemci "OFFLINE · canlı fiyat yok" dalına düşer).
 *   W2 karışık küme → yalnız pencere içindekiler döner, sıra ve biçim aynı
 *      (`[[ts, fiyat], …]`).
 *   W3 pencere sınırı sunucunun TEK saklama tablosundan (`TICK_RETENTION`)
 *      gelir — üç aralığın üçü de: sınırın hemen içi döner, hemen dışı dönmez.
 *   W4 boş küme → boş dizi.
 *
 * Gerçek Redis (kendi test örneği) — sahte istemci skor süzgecini ölçemez.
 */
import redisClient from '../../src/core/config/redis';
import { getChart } from '../../src/features/market/market.service';
import { TICK_RETENTION } from '../../src/features/market/binance.service';

const SEMBOL = 'BTC';
const anahtar = (iv: string) => `market:ticks:${SEMBOL}:${iv}`;
const ARALIKLAR = ['1s', '1m', '1h'] as const;

async function yaz(iv: string, noktalar: Array<[number, number]>) {
  for (const [ts, fiyat] of noktalar) await redisClient.zAdd(anahtar(iv), { score: ts, value: `${ts}:${fiyat}` });
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
});

beforeEach(async () => {
  for (const iv of ARALIKLAR) await redisClient.del(anahtar(iv));
});

afterAll(async () => {
  // Ortak teardown istemciyi bizden önce kapatabilir; açıksa kendi anahtarlarımızı temizle.
  if (redisClient.isOpen) for (const iv of ARALIKLAR) await redisClient.del(anahtar(iv));
});

describe('Blok 256 · /market/chart yalnız saklama penceresindeki tiki verir', () => {
  it('W1 akış durmuş, küme 31,6 sa eski → boş dizi (eski eğri "canlı" diye dönmez)', async () => {
    const simdi = Date.now();
    const bas = simdi - 31.6 * 3_600_000;
    const eski: Array<[number, number]> = [];
    for (let i = 0; i < 121; i++) eski.push([bas + i * 60_000, 83_526.36 - i]);
    await yaz('1m', eski);
    expect(await redisClient.zCard(anahtar('1m'))).toBe(121); // vakum: küme gerçekten dolu
    expect(await getChart(SEMBOL, '1m')).toEqual([]);
  });

  it('W2 karışık küme → yalnız pencere içi, sıra ve [ts, fiyat] biçimi aynı', async () => {
    const simdi = Date.now();
    const taze1 = simdi - 90_000;
    const taze2 = simdi - 30_000;
    await yaz('1m', [
      [simdi - 3 * 3_600_000, 1],
      [taze1, 83_100.5],
      [taze2, 83_160],
    ]);
    expect(await getChart(SEMBOL, '1m')).toEqual([
      [taze1, 83_100.5],
      [taze2, 83_160],
    ]);
  });

  it.each(ARALIKLAR)('W3 %s: sınırın içi döner, dışı dönmez (TICK_RETENTION tek kaynak)', async (iv) => {
    const simdi = Date.now();
    const pencereMs = TICK_RETENTION[iv] * 1000;
    const ic = simdi - pencereMs + 60_000;
    const dis = simdi - pencereMs - 60_000;
    await yaz(iv, [
      [dis, 10],
      [ic, 20],
    ]);
    expect(await getChart(SEMBOL, iv)).toEqual([[ic, 20]]);
  });

  it('W4 boş küme → boş dizi', async () => {
    expect(await getChart(SEMBOL, '1m')).toEqual([]);
  });
});
