/**
 * #173 — Google Pub/Sub İADE webhook kapısı (abonelik ucunun G-4 emsali).
 *
 * Kusur: iade ucu sırrı ÖNCE query'den okuyor ve `!==` ile karşılaştırıyordu;
 * iki red sebebi tek adla loglanıyordu. Artık: başlık önce, sabit-zamanlı,
 * `refund.webhook.secret_unset` (error) / `refund.webhook.token_mismatch` (warn),
 * fail-closed + 200 ACK; query desteği geriye uyum için durur.
 *
 * Kapıyı geçen istek boş gövdeyle `refund.webhook.no_data` dalına düşer — servis
 * çağrılmadan «kabul edildi» ölçülür. Servis mock'tur; DB gerekmez.
 */
jest.mock('../../src/features/refund/refund.service', () => ({
  processGoogleRefund: jest.fn(),
}));

import express from 'express';
import request from 'supertest';
import logger from '../../src/core/config/logger';
import { handleGoogleWebhook } from '../../src/features/refund/refund.controller';
import * as refundService from '../../src/features/refund/refund.service';

const SIR = 'dogru-sir-xyz';
const onceki = process.env.GOOGLE_PUBSUB_SECRET;

let warn: jest.SpyInstance;
let error: jest.SpyInstance;

function uygulama() {
  const app = express();
  app.use(express.json());
  app.post('/refund/webhook/google', handleGoogleWebhook);
  return app;
}
const olaylar = (spy: jest.SpyInstance) => spy.mock.calls.map((c) => c[0]);
const kabul = () => olaylar(warn).includes('refund.webhook.no_data');

beforeEach(() => {
  process.env.GOOGLE_PUBSUB_SECRET = SIR;
  warn = jest.spyOn(logger, 'warn');
  error = jest.spyOn(logger, 'error');
  (refundService.processGoogleRefund as jest.Mock).mockClear();
});
afterEach(() => {
  warn.mockRestore();
  error.mockRestore();
  if (onceki === undefined) delete process.env.GOOGLE_PUBSUB_SECRET;
  else process.env.GOOGLE_PUBSUB_SECRET = onceki;
});

describe('#173 iade webhook kapısı', () => {
  it('sır tanımlı değil → 200 + secret_unset (error), işlenmez', async () => {
    delete process.env.GOOGLE_PUBSUB_SECRET;
    const res = await request(uygulama()).post(`/refund/webhook/google?token=${SIR}`).send({});
    expect(res.status).toBe(200);
    expect(olaylar(error)).toContain('refund.webhook.secret_unset');
    expect(kabul()).toBe(false);
  });

  it('yanlış token → 200 + token_mismatch (warn), servis çağrılmaz, sır loglanmaz', async () => {
    const res = await request(uygulama())
      .post('/refund/webhook/google')
      .set('x-pubsub-token', 'yanlis-sir-abc')
      .send({ message: { data: Buffer.from('{}').toString('base64') } });
    expect(res.status).toBe(200);
    const cagri = warn.mock.calls.find((c) => c[0] === 'refund.webhook.token_mismatch');
    expect(cagri).toBeDefined();
    expect(cagri![1]).toEqual({ verilenUzunluk: 'yanlis-sir-abc'.length, kaynak: 'header' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(SIR);
    expect(refundService.processGoogleRefund).not.toHaveBeenCalled();
  });

  it('farklı uzunlukta token → patlamaz, 200, token_mismatch', async () => {
    const res = await request(uygulama()).post('/refund/webhook/google?token=x').send({});
    expect(res.status).toBe(200);
    expect(olaylar(warn)).toContain('refund.webhook.token_mismatch');
    expect(kabul()).toBe(false);
  });

  it('başlık doğru, query yanlış → kabul (önce başlık okunur)', async () => {
    const res = await request(uygulama())
      .post('/refund/webhook/google?token=yanlis-sir-abc')
      .set('x-pubsub-token', SIR)
      .send({});
    expect(res.status).toBe(200);
    expect(kabul()).toBe(true);
    expect(olaylar(warn)).not.toContain('refund.webhook.token_mismatch');
  });

  it('yalnız query doğru → kabul (geriye uyum: canlı push URL\'si kopmaz)', async () => {
    const res = await request(uygulama()).post(`/refund/webhook/google?token=${SIR}`).send({});
    expect(res.status).toBe(200);
    expect(kabul()).toBe(true);
  });
});

/* Sabit-zamanlılık davranışla ölçülemez (`!==` aynı sonucu verir) — kaynak nöbeti
 * (emsal `tests/subscription/google-webhook-kapisi.test.ts` «ASIL İDDİA»). */
import fs from 'fs';
import path from 'path';
import { sabitZamanliEsit } from '../../src/core/http/sabit-zamanli-esit';

const kodu = (rel: string) =>
  fs
    .readFileSync(path.join(__dirname, '../..', rel), 'utf-8')
    .split('\n')
    .filter((l) => {
      const t = l.trim();
      return !t.startsWith('*') && !t.startsWith('//') && !t.startsWith('/**');
    })
    .join('\n');

describe('#173 sabit-zamanlı karşılaştırma (kaynak nöbeti)', () => {
  it('iade ucu sabitZamanliEsit kullanır, `!==` geri gelmemiş', () => {
    const g = kodu('src/features/refund/refund.controller.ts');
    expect(g.length).toBeGreaterThan(500); // VAKUM
    expect(g).toMatch(/sabitZamanliEsit\(providedToken,\s*expectedToken\)/);
    expect(g).not.toMatch(/providedToken\s*!==\s*expectedToken/);
  });

  it('yardımcı timingSafeEqual kullanır; tek kopya (abonelik ucu da ithal eder)', () => {
    expect(kodu('src/core/http/sabit-zamanli-esit.ts')).toMatch(/timingSafeEqual/);
    const abonelik = kodu('src/features/subscription/subscription.controller.ts');
    expect(abonelik).toMatch(/from '..\/..\/core\/http\/sabit-zamanli-esit'/);
    expect(abonelik).not.toMatch(/const sabitZamanliEsit\s*=/);
  });

  it('yardımcı birim: eşit / farklı / farklı uzunluk', () => {
    expect(sabitZamanliEsit('abc', 'abc')).toBe(true);
    expect(sabitZamanliEsit('abc', 'abd')).toBe(false);
    expect(sabitZamanliEsit('abc', 'abcd')).toBe(false);
  });
});
