/**
 * TRAIN · 528-d1 — `/sk/train/sefer/:id/onizleme` uca özel hız sınırı (Binance klines selini keser).
 * Test ortamında sınırlar 10.000 (rate-limit.ts); davranış burada küçük tavanla, `tests/core/rate-limit.test.ts`
 * deseninde: kova oyuncunun kimliği (aynı IP, farklı uid → ayrı kova), 429 JSON + kod. Bağ: rota yığınında
 * önizleme ucunun ilk katmanı bu sınırdır (sökülürse kırmızı).
 */
import express from 'express';
import request from 'supertest';

import trainRouter, { ONIZLEME_DAKIKA_SINIRI, onizlemeSiniri, onizlemeSiniriKur } from '../../src/features/sk-train/train.route';

const buildApp = (mw: express.RequestHandler) => {
  const app = express();
  app.use((req, _res, next) => {
    (req as express.Request & { user?: { uid: string } }).user = { uid: String(req.query.uid) };
    next();
  });
  app.get('/probe', mw, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
};

describe('528-d1 · önizleme hız sınırı', () => {
  it('ürün tavanı dakikada 20 (oyuncu başına)', () => {
    expect(ONIZLEME_DAKIKA_SINIRI).toBe(20);
  });

  it('kova kimlik başına: tavan dolunca aynı oyuncu 429 (JSON, RATE_LIMITED_USER); aynı ağdaki başka oyuncu 200', async () => {
    const app = buildApp(onizlemeSiniriKur(2));
    const s = [];
    for (let i = 0; i < 3; i++) s.push((await request(app).get('/probe?uid=a')).status);
    expect(s).toEqual([200, 200, 429]);
    const r = await request(app).get('/probe?uid=a');
    expect(r.headers['content-type']).toMatch(/json/);
    expect(r.body).toMatchObject({ status: 'error', code: 'RATE_LIMITED_USER' });
    expect((await request(app).get('/probe?uid=b')).status).toBe(200);
  });

  it('rota bağı: GET /sefer/:id/onizleme yığınının ilk katmanı bu sınır; öteki uçlarda yok', () => {
    const yigin = (trainRouter as unknown as { stack: Array<{ route?: { path: string; stack: Array<{ handle: unknown }> } }> }).stack;
    const katman = (yol: string) => yigin.find((l) => l.route?.path === yol)!.route!.stack.map((x) => x.handle);
    expect(katman('/sefer/:id/onizleme')[0]).toBe(onizlemeSiniri);
    expect(katman('/sefer/:id/onizleme')).toHaveLength(2);
    for (const y of ['/sefer/:id', '/dersler', '/sefer/:id/tur']) expect(katman(y)).not.toContain(onizlemeSiniri);
  });
});
