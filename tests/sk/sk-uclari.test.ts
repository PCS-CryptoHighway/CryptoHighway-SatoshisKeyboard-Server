/**
 * `/sk` UÇLARI — kapalı doğar, açılınca GERÇEK veri verir (M1-B1, 2026-09-21)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  Y1 — Bayrak YOKKEN (seed edilmemiş) iki uç da 404. "Kayıt yok" ile
 *       "kapalı" aynı davranmalı: belirsizlikte oynamaz.
 *  Y2 — Bayrak KAPALIYKEN iki uç da 404 — ve gövde 1.3'ün bilinmeyen bir
 *       yolundan AYIRT EDİLEMEZ. 403/503 2.0'ın varlığını ilan ederdi.
 *  Y3 — Bayrak AÇIKKEN `/sk/time` sunucunun kendi saatini verir (testin
 *       kendi saatine göre dar bir pencerede).
 *  Y4 — Bayrak AÇIKKEN `/sk/bootstrap` yalnız GERÇEK veri döner: saat,
 *       `SK_` önekli bayrakların global durumu, ve iOS `AppInfo` satırı —
 *       kayıt yoksa `null`, uydurulmaz.
 *  Y5 — VAKUM: kapı gerçekten kapı mı? Aynı koşuda bayrak açılıp kapanır ve
 *       cevabın 200 ↔ 404 arasında GİDİP GELDİĞİ görülür. Bu olmadan "404
 *       aldım" cümlesi, ucun hiç kaydedilmemiş olmasıyla aynı şekle sahip
 *       olurdu.
 *
 * ⚠ Uçlar kimlik ÖNCESİdir: hiçbir testte token kullanılmıyor. Bu kasıtlı —
 *   uyanış (M1-C) oturum açılmadan önce bu iki cevabı ister.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { resetDatabase } from '../utils/resetDatabase';

async function bayragiKur(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: SK_KAPI_BAYRAGI },
    update: { enabled },
    create: {
      key: SK_KAPI_BAYRAGI,
      enabled,
      rolloutPercent: 100,
      description: 'test',
    },
  });
}

async function bayragiSil() {
  await prisma.featureFlag.deleteMany({ where: { key: SK_KAPI_BAYRAGI } });
}

describe('/sk uçları', () => {
  // ⚠ TAVAN AÇIK YAZILIR (`kanca-tavani-nobeti`): sıfırlayan bir kanca
  //   jest'in genel 15 sn tavanına bırakılırsa, rekabet anında kendi teşhis
  //   cümlesini basamadan öldürülür ve "süit hiç koşmadı" ile "testler
  //   kırıldı" aynı kılığa girer. Taban 60 sn.
  beforeAll(async () => {
    await resetDatabase();
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('Y1 · bayrak KAYDI YOKKEN iki uç da 404', async () => {
    await bayragiSil();
    expect((await request(app).get('/sk/time')).status).toBe(404);
    expect((await request(app).get('/sk/bootstrap')).status).toBe(404);
  });

  it('Y2 · bayrak KAPALIYKEN iki uç da 404', async () => {
    await bayragiKur(false);
    const t = await request(app).get('/sk/time');
    const b = await request(app).get('/sk/bootstrap');
    expect(t.status).toBe(404);
    expect(b.status).toBe(404);
    // Gövde, var olmayan bir yolun gövdesinden ayırt edilmemeli.
    expect(JSON.stringify(t.body)).not.toContain('SK_');
    expect(JSON.stringify(b.body)).not.toContain('SK_');
  });

  it('Y3 · bayrak AÇIKKEN /sk/time sunucu saatini verir', async () => {
    await bayragiKur(true);
    const once = Date.now();
    const res = await request(app).get('/sk/time');
    const sonra = Date.now();

    expect(res.status).toBe(200);
    expect(typeof res.body.epochMs).toBe('number');
    expect(res.body.epochMs).toBeGreaterThanOrEqual(once - 1000);
    expect(res.body.epochMs).toBeLessThanOrEqual(sonra + 1000);
    // ISO ve epoch AYNI anı söylemeli (iki alan iki kaynak olmamalı).
    expect(new Date(res.body.iso).getTime()).toBe(res.body.epochMs);
    // #436 yol 1: ofset açıkça verilir; sunum kurulmamışken 0.
    expect(res.body.saatOfsetMs).toBe(0);
  });

  it('Y4 · bayrak AÇIKKEN /sk/bootstrap yalnız gerçek veriyi döner', async () => {
    await bayragiKur(true);
    const res = await request(app).get('/sk/bootstrap');

    expect(res.status).toBe(200);
    expect(typeof res.body.time.epochMs).toBe('number');

    // SK_ önekli bayrakların global durumu — kapının kendisi açık görünmeli.
    expect(res.body.globalFlags[SK_KAPI_BAYRAGI]).toBe(true);
    for (const key of Object.keys(res.body.globalFlags)) {
      expect(key.startsWith('SK_')).toBe(true);
    }

    // iOS sürümü: kayıt YOKSA null. Uydurma sürüm numarası YASAK.
    const kayit = await prisma.appInfo.findFirst({ where: { platform: 'IOS' } });
    if (kayit) {
      expect(res.body.ios).toEqual({
        minVersion: kayit.minVersion,
        currentVersion: kayit.currentVersion,
      });
    } else {
      expect(res.body.ios).toBeNull();
    }
  });

  it('Y5 · VAKUM — kapı gerçekten kapı: 200 ↔ 404 gidip geliyor', async () => {
    await bayragiKur(true);
    expect((await request(app).get('/sk/time')).status).toBe(200);
    await bayragiKur(false);
    expect((await request(app).get('/sk/time')).status).toBe(404);
    await bayragiKur(true);
    expect((await request(app).get('/sk/time')).status).toBe(200);
  });
});
