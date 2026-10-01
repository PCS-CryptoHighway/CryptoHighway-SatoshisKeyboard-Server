/**
 * `/sk/bootstrap` · `android` alanı — Android sürüm kapısı (S-A1 ikinci yarı, 2026-10-01)
 *
 * Kaynak: ANDROID-MIMARI-NOTU §4 — `android:{minVersion,currentVersion}`,
 * `/app-info/ANDROID` satırından (`Platform.ANDROID`); `ios` alanı AYNEN.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  A1 — Satır YOKKEN `android: null` (uydurma sürüm yok); alan yine de VAR
 *       (istemci "alan yok" ile "kayıt yok"u ayırt etmek zorunda kalmaz).
 *  A2 — Satır VARKEN değerler birebir; iOS satırı ayrı değerlerle durur ve
 *       `ios` alanı ona, `android` alanı kendine bakar (platformlar karışmaz).
 *  A3 — Aynı satır `/app-info/ANDROID` ile birebir (iki uç iki kaynak değil).
 *  A4 — Add-only: önceki alanlar (`time` · `globalFlags` · `ios`) yerinde,
 *       anahtar kümesi tam olarak dört.
 *  A5 — Kapalı doğar: SK kapısı kapalıyken 404 ve gövdede `android` yok.
 *  A6 — Sözleşme: `@openapi` bloğu `android`ı nullable nesne olarak ilan eder.
 */
import path from 'path';
import request from 'supertest';
import swaggerJsdoc from 'swagger-jsdoc';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { resetDatabase } from '../utils/resetDatabase';

async function kapi(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: SK_KAPI_BAYRAGI },
    update: { enabled, rolloutPercent: 100 },
    create: { key: SK_KAPI_BAYRAGI, enabled, rolloutPercent: 100, description: 'test' },
  });
}

describe('/sk/bootstrap · android sürüm kapısı', () => {
  beforeAll(async () => {
    await resetDatabase();
    await prisma.appInfo.deleteMany({ where: { platform: { in: ['IOS', 'ANDROID'] } } });
    await kapi(true);
  }, 60_000);

  afterAll(async () => {
    await prisma.appInfo.deleteMany({ where: { platform: { in: ['IOS', 'ANDROID'] } } });
    await prisma.$disconnect();
  });

  it('A1 · satır yokken android null, alan yine de var', async () => {
    const r = await request(app).get('/sk/bootstrap');
    expect(r.status).toBe(200);
    expect(Object.prototype.hasOwnProperty.call(r.body, 'android')).toBe(true);
    expect(r.body.android).toBeNull();
  });

  it('A2 · satır varken birebir; ios ve android karışmaz', async () => {
    await prisma.appInfo.create({ data: { platform: 'IOS', minVersion: '2.0.0', currentVersion: '2.0.3' } });
    await prisma.appInfo.create({ data: { platform: 'ANDROID', minVersion: '2.0.1', currentVersion: '2.0.7' } });
    const r = await request(app).get('/sk/bootstrap');
    expect(r.status).toBe(200);
    expect(r.body.android).toEqual({ minVersion: '2.0.1', currentVersion: '2.0.7' });
    expect(r.body.ios).toEqual({ minVersion: '2.0.0', currentVersion: '2.0.3' });
  });

  it('A3 · /app-info/ANDROID ile aynı satır', async () => {
    const [b, a] = await Promise.all([request(app).get('/sk/bootstrap'), request(app).get('/app-info/ANDROID')]);
    expect(a.status).toBe(200);
    expect(b.body.android).toEqual({
      minVersion: a.body.data.minVersion,
      currentVersion: a.body.data.currentVersion,
    });
  });

  it('A4 · add-only: dört alan, öncekiler yerinde', async () => {
    const r = await request(app).get('/sk/bootstrap');
    expect(Object.keys(r.body).sort()).toEqual(['android', 'globalFlags', 'ios', 'time']);
    expect(typeof r.body.time.epochMs).toBe('number');
    expect(r.body.globalFlags[SK_KAPI_BAYRAGI]).toBe(true);
  });

  it('A5 · kapı kapalıyken 404, gövdede android yok', async () => {
    await kapi(false);
    try {
      const r = await request(app).get('/sk/bootstrap');
      expect(r.status).toBe(404);
      expect(JSON.stringify(r.body)).not.toContain('android');
    } finally {
      await kapi(true);
    }
    expect((await request(app).get('/sk/bootstrap')).status).toBe(200); // VAKUM: 404 ↔ 200
  });

  it('A6 · @openapi android alanını nullable nesne olarak ilan eder', () => {
    const spec = swaggerJsdoc({
      definition: { openapi: '3.0.0', info: { title: 'sk', version: '0' } },
      apis: [path.resolve(__dirname, '../../src/features/sk/sk.route.ts')],
      failOnErrors: true,
    }) as {
      paths: Record<string, { get: { responses: Record<string, { content: Record<string, { schema: any }> }> } }>;
    };
    const ozellikler =
      spec.paths['/sk/bootstrap'].get.responses['200'].content['application/json'].schema.properties;
    expect(Object.keys(ozellikler).sort()).toEqual(['android', 'globalFlags', 'ios', 'time']);
    expect(ozellikler.android).toMatchObject({
      nullable: true,
      type: 'object',
      properties: { minVersion: { type: 'string' }, currentVersion: { type: 'string' } },
    });
  });
});
