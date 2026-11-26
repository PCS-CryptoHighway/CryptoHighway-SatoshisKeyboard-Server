/**
 * SİNYAL PANELİ — ret yolu günlüğe yazar (#496 · denetçi mutantı M7, #495 denetimi)
 *
 * #495 öncesi panel reddi (400 PANEL_VALIDATION) günlüğe HİÇ düşmüyordu: 2026-11-23'te 7 ret
 * yalnız «POST /admin/intel 400» satırı bıraktı, sebep okunamadı. `reddiGunluge` bunu kapattı
 * ama hiçbir test satırı çivilemiyordu (M7 «ret günlüğe yazılmaz» yeşil kaldı). Bu süit DB'siz:
 * ret doğrulamada döner, prisma'ya inilmez. Yalnız panel router'ı küçük bir express'e takılır.
 */
import express from 'express';
import request from 'supertest';
import logger from '../../src/core/config/logger';
import intelPanelRouter from '../../src/features/mission/intel-panel.route';
import errorMiddleware from '../../src/core/middlewares/error';

const ANAHTAR = 'panel-ret-test-anahtari';
const app = express();
app.use(express.json());
app.use('/admin', intelPanelRouter);
app.use(errorMiddleware);

let onceki: string | undefined;
beforeAll(() => {
  onceki = process.env.ADMIN_API_SECRET;
  process.env.ADMIN_API_SECRET = ANAHTAR;
});
afterAll(() => {
  if (onceki === undefined) delete process.env.ADMIN_API_SECRET;
  else process.env.ADMIN_API_SECRET = onceki;
  jest.restoreAllMocks();
});

const retSatirlari = (casus: jest.SpyInstance) => casus.mock.calls.filter(c => c[0] === 'intel.panel.rejected');

describe('/admin/intel — ret günlüğü', () => {
  it('🔴 yeni sinyal reddi günlüğe `intel.panel.rejected` yazar: kip + sebepler + yön/varlık özeti', async () => {
    const casus = jest.spyOn(logger, 'warn');
    const res = await request(app).post('/admin/intel').set('X-Admin-Secret', ANAHTAR)
      .send({ truePositionLabel: null, warningLabel: 'LONG', assets: [{ symbol: 'btc', percentage: 60 }] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('PANEL_VALIDATION');
    const satirlar = retSatirlari(casus);
    expect(satirlar).toHaveLength(1);
    const ek = satirlar[0][1] as Record<string, unknown>;
    expect(ek.kip).toBe('yeni');
    expect(ek.hatalar).toEqual(res.body.hatalar); // günlük ile yanıt AYNI sebepleri taşır
    expect(ek.truePositionLabel).toBeNull();
    expect(ek.warningLabel).toBe('LONG');
    expect(ek.assets).toEqual(['btc:60']);
  });

  it('🔴 güncelleme reddi de yazar (kip guncelle)', async () => {
    const casus = jest.spyOn(logger, 'warn');
    const res = await request(app).patch('/admin/intel/current').set('X-Admin-Secret', ANAHTAR)
      .send({ mtpiValue: 3.7 });
    expect(res.status).toBe(400);
    const satirlar = retSatirlari(casus);
    expect(satirlar).toHaveLength(1);
    expect((satirlar[0][1] as Record<string, unknown>).kip).toBe('guncelle');
    expect(String((satirlar[0][1] as { hatalar: string[] }).hatalar)).toContain('mtpiValue');
  });

  it('🔴 günlük satırı gizli değer taşımaz (anahtar başlıkta; satırda yok)', async () => {
    const casus = jest.spyOn(logger, 'warn');
    await request(app).post('/admin/intel').set('Authorization', `Bearer ${ANAHTAR}`).send({ mtpiValue: 9 });
    const satirlar = retSatirlari(casus);
    expect(satirlar).toHaveLength(1);
    expect(JSON.stringify(satirlar[0])).not.toContain(ANAHTAR);
  });

  it('KONTROL: kapıdan dönen istek (401) ret satırı YAZMAZ', async () => {
    const casus = jest.spyOn(logger, 'warn');
    const res = await request(app).post('/admin/intel').set('X-Admin-Secret', 'yanlis').send({});
    expect(res.status).toBe(401);
    expect(retSatirlari(casus)).toHaveLength(0);
  });
});
