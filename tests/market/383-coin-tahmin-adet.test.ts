/**
 * #383 — coin çiftinde `GET /marketplace/market/quote` adedi METİN olarak servise geçmeli.
 * Kontrolör `Number(quantity)` ile çevirirse coin ağı sayıyı 400 COIN_AMOUNT_INVALID ile reddeder
 * (ve 0.1 / 123456789.12345678 gibi adetler zaten kayan noktada bozulurdu). DB'siz: gerçek
 * yönlendirici + doğrulayıcı + hata katmanı, Prisma casusu.
 */
process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';

import express from 'express';
import request from 'supertest';
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import errorMiddleware from '../../src/core/middlewares/error';
import marketDeploymentRouter from '../../src/features/marketplace/deployment/market.deployment.route';

const UA_SK = 'CryptoHighway/2016 CFNetwork/3826.500.111 Darwin/25.0.0';
const COIN_AG = {
  id: 'ag-coin', status: 'ACTIVE', quoteAsset: 'P1X', minQuantity: 1, minQuantityE8: 100_000n,
  baseItem: { name: 'Solana', coinSymbol: 'SOL' },
};
const GENEL_AG = { ...COIN_AG, id: 'ag-genel', minQuantityE8: null, baseItem: { name: 'Demir', coinSymbol: null } };

const uygulama = express();
uygulama.use(express.json());
uygulama.use((req, _res, next) => {
  (req as unknown as { user: { uid: string } }).user = { uid: 't383' };
  next();
});
uygulama.use('/marketplace', marketDeploymentRouter);
uygulama.use(errorMiddleware);

const tahmin = (agId: string, adet: string) =>
  request(uygulama).get('/marketplace/market/quote').query({ techNetworkId: agId, side: 'BUY', quantity: adet }).set('User-Agent', UA_SK);

function txKur(ag: unknown) {
  const tx = {
    techNetwork: { findUnique: jest.fn().mockResolvedValue(ag) },
    marketDeployment: {
      findMany: jest.fn().mockResolvedValue([{ price: new Prisma.Decimal('100'), remainingQtyE8: 10n ** 20n }]),
    },
  };
  jest.spyOn(prisma, '$transaction').mockImplementation(((fn: (t: unknown) => unknown) => fn(tx)) as never);
}

afterEach(() => jest.restoreAllMocks());

describe('#383 coin tahmin adedi metin kalır', () => {
  it.each(['1', '0.5', '0.3', '0.301', '123456789.123', '99999999999999999.001'])(
    'coin ağı: "%s" → 200, adet birebir',
    async adet => {
      txKur(COIN_AG);
      const r = await tahmin('ag-coin', adet);
      expect(r.status).toBe(200);
      const beklenen = adet.includes('.') ? adet.replace(/0+$/, '').replace(/\.$/, '') : adet;
      expect(r.body.data.quantity).toBe(beklenen);
      expect(r.body.data.availableQuantity).toBe(beklenen);
    },
  );

  it('genel ağ: "3" → 200 tamsayı; "0.5" → 400 (değişmedi)', async () => {
    txKur(GENEL_AG);
    const ok = await tahmin('ag-genel', '3');
    expect(ok.status).toBe(200);
    expect(ok.body.data.quantity).toBe(3);
    expect((await tahmin('ag-genel', '0.5')).status).toBe(400);
  });
});
