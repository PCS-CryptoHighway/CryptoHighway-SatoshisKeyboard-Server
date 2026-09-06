import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * TELEMETRİ TEKRAR GÖNDERİMİ — 20.34 (2026-09-06, HAT ㉗).
 *
 * ÖLÇÜLDÜ (prod, 21.660 funnel satırı): **84 satır** birebir özdeş bir ikizin
 * kopyasıydı (`auth_step` 42 · `lfa_session_end` 21 · `lfa_session_start` 8 ·
 * `perf_sample` 9 · diğer 4). Props'un `mem_free`/`mem_used` alanları bile
 * aynıydı ⇒ iki AYRI emit değil, AYNI gövdenin İKİ KEZ GÖNDERİLMESİ: istemci
 * kuyruğu `error != nil`/5xx gördüğünde satırı kuyrukta bırakıyor ama sunucu
 * onu ZATEN yazmış olabiliyor (at-least-once). Aralıklar: 48 tanesi 0 sn,
 * 30 tanesi ≤35 sn (30 sn geri çekilme), 6 tanesi çok sonra (kuyruk ertesi gün).
 *
 * ⚠ İLK ÖLÇÜMÜM YANILTTI: yalnız zarfa (install_id+sid+event+t) bakınca 1.598
 * "tekrar" çıktı; oysa 1.514'ü AYNI SANİYEDE olan FARKLI olaylardı. Ham sayı
 * sınıflandırılmadan okunamaz.
 *
 * ÇİVİLENEN: `eid` taşıyan aynı olay İKİNCİ KEZ YAZILAMAZ (kısmi UNIQUE index),
 * ve istemci 200 alır (kuyruktan düşer, sonsuz yeniden deneme olmaz).
 * `eid` taşımayan eski istemciler ETKİLENMEZ.
 *
 * MUTASYON: index kaldırılır ⇒ T2 kırmızı · P2002 yakalaması sökülür ⇒ T2
 * 500 döner ⇒ kırmızı · index KISMİ olmaktan çıkarılır (WHERE düşer) ⇒ T3 kırmızı.
 */

const EK = `tel${Date.now()}`;

const olay = (eid: string | null, ek: Record<string, string> = {}) => ({
  message: 'funnel lfa_session_end',
  meta: {
    event: 'lfa_session_end',
    platform: 'ios',
    install_id: `${EK}-i`,
    sid: `${EK}-s`,
    t: '42',
    sec: '141',
    taps: '155',
    ...(eid ? { eid } : {}),
    ...ek,
  },
});

const sayim = () =>
  prisma.uiErrorLog.count({ where: { message: 'funnel lfa_session_end' } });

beforeAll(async () => {
  await resetDatabase();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('20.34 — aynı olay iki kez yazılmaz (eid)', () => {
  it('🔴 T1 VAKUM: uç çalışıyor ve satır GERÇEKTEN yazılıyor', async () => {
    expect(await sayim()).toBe(0);
    const res = await request(app).post('/logs/error').send(olay(`${EK}-a`));
    expect(res.status).toBeLessThan(400);
    expect(await sayim()).toBe(1);
  }, 60000);

  it('🔴 T2 AYNI `eid` İKİNCİ KEZ: yeni satır YOK ve istemci 200 alır', async () => {
    // İstemci kuyruğu at-least-once: aynı gövde tekrar gönderilir.
    const res = await request(app).post('/logs/error').send(olay(`${EK}-a`));
    // 5xx olsaydı istemci satırı kuyrukta TUTAR ve sonsuza dek yeniden denerdi.
    expect(res.status).toBeLessThan(500);
    expect(await sayim()).toBe(1);
  }, 60000);

  it('🔴 T3 `eid` YOKSA eski istemci aynen çalışır (kısmi index)', async () => {
    await request(app).post('/logs/error').send(olay(null));
    await request(app).post('/logs/error').send(olay(null));
    // İki eid'siz satır da yazılır — index KISMİ olmasaydı ikincisi reddedilir
    // ve 20.34 düzeltmesi eski istemcileri SESSİZCE susturmuş olurdu.
    expect(await sayim()).toBe(3);
  }, 60000);

  it('🔴 T4 FARKLI `eid` = FARKLI olay: ikisi de yazılır', async () => {
    await request(app).post('/logs/error').send(olay(`${EK}-b`));
    expect(await sayim()).toBe(4);
  }, 60000);
});
