/**
 * #173 — query sırrı (Pub/Sub `?token=`) log satırına düz metin düşmez.
 *
 * Kök: `middlewares/logger.ts` her isteği `${method} ${originalUrl}` yazıyordu;
 * sır STRING içine gömülü olduğu için transport redaksiyonu onu göremez.
 * `middlewares/error.ts` 500 ve 4xx dallarında `url: req.originalUrl` yazıyordu;
 * `url` anahtarı SENSITIVE_KEY_PATTERN'e takılmaz.
 *
 * Gerçek winston + gerçek transport formatı (`makeTransportFormat`) ile ölçülür
 * (emsal `tests/core/logger-redaction.test.ts`). DB gerekmez.
 */
import express from 'express';
import request from 'supertest';
import TransportStream from 'winston-transport';
import logger, { makeTransportFormat } from '../../src/core/config/logger';
import loggerMiddleware from '../../src/core/middlewares/logger';
import errorMiddleware from '../../src/core/middlewares/error';
import { HttpError } from '../../src/core/types/error';
import { guvenliUrl, urlMaskele } from '../../src/core/http/guvenli-url';

const SIR = 'SENTETIK123';

class MemoryTransport extends TransportStream {
  public lines: string[] = [];
  log(info: any, next: () => void) {
    this.lines.push(String(info[Symbol.for('message') as any] ?? info.message));
    next();
  }
}
const memory = new MemoryTransport({ format: makeTransportFormat(false) });

beforeAll(() => {
  logger.add(memory as any);
});
afterAll(() => {
  logger.remove(memory as any);
});
beforeEach(() => {
  memory.lines = [];
});

/** VAKUM: satır üretilmediyse `not.toContain` boşa yeşil yanar. */
const satir = (parca: string): string => {
  const bulunan = memory.lines.filter((l) => l.includes(parca));
  expect(bulunan.length).toBeGreaterThanOrEqual(1);
  return bulunan.join('\n');
};

function uygulama() {
  const app = express();
  app.use(loggerMiddleware);
  app.post('/refund/webhook/google', (_req, res) => res.status(200).send('OK'));
  app.get('/liste', (_req, res) => res.status(200).send('OK'));
  app.get('/patla', () => {
    throw new Error('boom');
  });
  app.get('/yasak', (_req, _res, next) => next(new HttpError(403, 'yasak')));
  app.use(errorMiddleware);
  return app;
}

/** `finish` dinleyicisi yanıt gönderildikten sonra çalışır — bir tur bekle. */
const tur = () => new Promise((r) => setImmediate(r));

describe('kalibrasyon — dedektör eski davranışta ATEŞLER', () => {
  it('ham originalUrl mesaja gömülürse transport sırrı GÖRMEZ (eski kusur)', () => {
    logger.info(`POST /refund/webhook/google?token=${SIR} 200`);
    expect(satir('/refund/webhook/google')).toContain(SIR);
  });
});

describe('(a) loggerMiddleware — istek satırında sır yok, yol kalır', () => {
  it('POST /refund/webhook/google?token=… → satırda SENTETIK123 yok', async () => {
    await request(uygulama()).post(`/refund/webhook/google?token=${SIR}`).send({});
    await tur();
    const s = satir('POST /refund/webhook/google');
    expect(s).not.toContain(SIR);
    expect(s).toContain('token=[REDACTED]');
  });
});

describe('(b) errorMiddleware — 500 ve 4xx dallarında url alanında sır yok', () => {
  it('500 dalı', async () => {
    await request(uygulama()).get(`/patla?token=${SIR}&page=2`);
    await tur();
    const s = satir('boom');
    expect(s).not.toContain(SIR);
    expect(s).toContain('/patla');
  });

  it('4xx dalı', async () => {
    await request(uygulama()).get(`/yasak?secret=${SIR}`);
    await tur();
    const s = satir('yasak');
    expect(s).not.toContain(SIR);
    expect(s).toContain('/yasak');
  });
});

describe('(c) negatif — masum query bozulmaz', () => {
  it('?page=2 aynen kalır', async () => {
    await request(uygulama()).get('/liste?page=2&sort=asc');
    await tur();
    expect(satir('GET /liste')).toContain('/liste?page=2&sort=asc');
  });

  it('urlMaskele birim: yalnız sır adlı parametrenin değeri maskelenir', () => {
    expect(urlMaskele('/a')).toBe('/a');
    expect(urlMaskele('/a?page=2')).toBe('/a?page=2');
    expect(urlMaskele(`/a?page=2&token=${SIR}&x=1`)).toBe('/a?page=2&token=[REDACTED]&x=1');
    expect(urlMaskele(`/a?apiKey=${SIR}&password=p&signature=s`)).toBe('/a?apiKey=[REDACTED]&password=[REDACTED]&signature=[REDACTED]');
    expect(urlMaskele(`/a?%74oken=${SIR}`)).not.toContain(SIR); // kodlanmış ad
    expect(guvenliUrl({ originalUrl: `/b?token=${SIR}` })).toBe('/b?token=[REDACTED]');
  });
});
