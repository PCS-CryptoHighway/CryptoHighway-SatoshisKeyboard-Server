/**
 * #177 — OHLC ucunda `limit` sınırlı, `findMany` `take` tavanlı (DB yok:
 * `prisma.marketExchange.findMany` spy'ı).
 *
 * Kusur: `market.trade.controller.ts:55` `Number(req.query.limit ?? 100)` +
 * `market.trade.service.ts` `since = now - ms*limit`, `take` YOK → `?limit=1e9`
 * bir pazarın bütün işlem geçmişini belleğe çekiyordu; `?limit=abc` → NaN →
 * Invalid Date → 500.
 */
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { getOHLCDataHandler } from '../../src/features/marketplace/trade/market.trade.controller';
import {
  OHLC_EN_COK_ARALIK,
  OHLC_EN_COK_ISLEM,
  getOHLCData,
} from '../../src/features/marketplace/trade/market.trade.service';
import { HttpError } from '../../src/core/types/error';

const SAAT = 60 * 60 * 1000;
let findMany: jest.SpyInstance;

beforeEach(() => {
  findMany = jest.spyOn(prisma.marketExchange, 'findMany').mockResolvedValue([] as never);
});
afterEach(() => findMany.mockRestore());

async function cagir(query: Record<string, unknown>) {
  const req = { params: { id: 'net-1' }, query } as never;
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  await getOHLCDataHandler(req, res as never, next);
  return { res, next };
}

describe('#177 OHLC limit', () => {
  it('limit=abc → 400 (HttpError), DB\'ye gidilmez', async () => {
    const { next, res } = await cagir({ limit: 'abc' });
    expect(next).toHaveBeenCalledTimes(1);
    const hata = next.mock.calls[0][0];
    expect(hata).toBeInstanceOf(HttpError);
    expect(hata.statusCode).toBe(400);
    expect(res.status).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it('limit=1e9 → 200, pencere en çok 500 aralık, take tavanlı, en yeniler önce', async () => {
    const once = Date.now();
    const { res, next } = await cagir({ limit: '1e9', interval: '1h' });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    const arg = findMany.mock.calls[0][0];
    const pencere = once - arg.where.executedAt.gte.getTime();
    expect(OHLC_EN_COK_ARALIK).toBe(500);
    expect(pencere).toBeLessThanOrEqual(500 * SAAT + 5_000);
    expect(pencere).toBeGreaterThanOrEqual(500 * SAAT - 5_000);
    expect(arg.take).toBe(OHLC_EN_COK_ISLEM);
    expect(arg.orderBy).toEqual({ executedAt: 'desc' });
  });

  it('meşru limit (100) → pencere 100 aralık (davranış aynı)', async () => {
    const once = Date.now();
    await cagir({ limit: '100', interval: '1h' });
    const pencere = once - findMany.mock.calls[0][0].where.executedAt.gte.getTime();
    expect(Math.round(pencere / SAAT)).toBe(100);
  });

  it('servis savunması: getOHLCData(1e9) doğrudan çağrılsa da pencere 500 aralık; NaN → 100', async () => {
    const once = Date.now();
    await getOHLCData('net-1', '1h', 1e9);
    const p1 = once - findMany.mock.calls[0][0].where.executedAt.gte.getTime();
    expect(Math.round(p1 / SAAT)).toBe(500);
    await getOHLCData('net-1', '1h', Number.NaN);
    const p2 = Date.now() - findMany.mock.calls[1][0].where.executedAt.gte.getTime();
    expect(Math.round(p2 / SAAT)).toBe(100);
  });

  it('desc + reverse: mumlar eski artan sırayla, open/close doğru', async () => {
    const t0 = Math.floor(Date.now() / SAAT) * SAAT - 2 * SAAT;
    const satir = (ms: number, p: string) => ({ price: new Prisma.Decimal(p), quantity: 1, quantityE8: null, executedAt: new Date(ms) });
    // DB `desc` döner: en yeni önce.
    findMany.mockResolvedValue([satir(t0 + SAAT + 10, '30'), satir(t0 + 20, '20'), satir(t0 + 10, '10')] as never);
    const { data } = await getOHLCData('net-1', '1h', 100);
    expect(data.map((m) => m.time)).toEqual([t0, t0 + SAAT]);
    expect(data[0]).toMatchObject({ open: '10', close: '20', high: '20', low: '10', volume: 2 });
    expect(data[1]).toMatchObject({ open: '30', close: '30' });
  });
});
