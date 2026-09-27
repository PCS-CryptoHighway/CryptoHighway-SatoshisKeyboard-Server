/**
 * BEKLEYEN TESLİM — geçici doğrulama hatasında ödenmiş teslim KAYBOLMAZ
 * (DERSLER KARAR 19b, 2026-09-27; teşhis `wf_6217c4df-57c`)
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 *  1. Sağlayıcı SONUÇSUZ (`transient:true`) → **503** `PURCHASE_VALIDATION_UNAVAILABLE`
 *     (400 DEĞİL), `PurchaseIncident` `validation_transient` +1 (açık),
 *     `Purchase` satırı YOK, oyuncuya bildirim BİR kez.
 *  2. Aynı işlem yeniden gelirse TEK açık satır kalır, `denemeler` artar,
 *     bildirim TEKRARLANMAZ.
 *  3. Sağlayıcı düzelince aynı işlem 200 → `Purchase` yazılır, açık satır
 *     `resolvedAt` ile kapanır (ödenmiş teslim kaydı kaybolmadı, kapandı).
 *  4. KARŞI İDDİA: kalıcı geçersiz makbuz yine 400 ve deftere yazılmaz —
 *     her düşüşü "geçici" sayan kod burada kızarır.
 *  5. Bildirim şablonu seed listesinde EN + TR (sayı yok).
 *  6–11. `bekleyen-teslim.job`: bekleme merdiveni · vadesi gelmeyene dokunmaz ·
 *     Apple düzeldiyse TESLİM eder ve kapatır · yine geçiciyse denemeyi
 *     artırır (kaynak `is`) · tükenince `bitti:'tukendi'` ama satır AÇIK ·
 *     kalıcı hükümde `bitti:'kalici_hata'` ama satır AÇIK.
 *
 * Mock sağlayıcı sözleşmesi: `transient:<k>` → sonuçsuz, transactionId
 * `mock_tx:<k>`; `tx:<k>` → başarılı, AYNI transactionId (gerçekte olduğu gibi:
 * Apple'ın işlemi değişmez, erişimi değişir).
 */
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import storeProviderService from '../../src/features/store-provider';
import * as bildirim from '../../src/features/notification/notification.service';
import {
  BEKLEYEN_TESLIM_EN_COK_DENEME,
  BEKLEYEN_TESLIM_SABLONU,
  BEKLEYEN_TESLIM_STAGE,
  yukuOku,
} from '../../src/features/purchase/bekleyen-teslim';
import { beklemeMs, processBekleyenTeslimler } from '../../src/jobs/bekleyen-teslim.job';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';

let user: { idToken: string; localId: string };
let bildirimSpy: jest.SpyInstance;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

beforeEach(() => {
  bildirimSpy = jest.spyOn(bildirim, 'sendNotification').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

const satinAl = (receipt: string) =>
  request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ type: 'ITEM', caravanItemId: 'caravan-item-001', receipt, provider: 'APPLE' });

const kayitlar = (tx: string) =>
  prisma.purchaseIncident.findMany({
    where: { transactionId: tx, stage: BEKLEYEN_TESLIM_STAGE },
    orderBy: { createdAt: 'asc' },
  });

const geriTarihle = async (tx: string, dakika: number, ek: Record<string, unknown> = {}) => {
  const [k] = await kayitlar(tx);
  const yuk = yukuOku(k.payloadJson)!;
  await prisma.purchaseIncident.update({
    where: { id: k.id },
    data: {
      payloadJson: {
        ...yuk,
        ...ek,
        sonAt: new Date(Date.now() - dakika * 60_000).toISOString(),
      } as never,
    },
  });
};

describe('geçici doğrulama hatası → 503 + bekleyen teslim kaydı', () => {
  it('🔴 1) transient → 503 + kod, kayıt +1 (açık), Purchase YOK, bildirim 1 kez', async () => {
    const res = await satinAl('transient:g1');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('PURCHASE_VALIDATION_UNAVAILABLE');

    const k = await kayitlar('mock_tx:g1');
    expect(k).toHaveLength(1);
    expect(k[0].resolvedAt).toBeNull();
    expect(k[0].userId).toBe(user.localId);
    expect(k[0].provider).toBe('APPLE');
    expect(k[0].productRef).toBe('appleproductid-001');
    const yuk = yukuOku(k[0].payloadJson)!;
    expect(yuk.denemeler).toBe(1);
    expect(yuk.sonKaynak).toBe('istemci');
    expect(yuk.komut.kind).toBe('PURCHASE');
    expect((yuk.komut.body as Record<string, unknown>).receipt).toBe('transient:g1');
    expect((yuk.komut.body as Record<string, unknown>).userId).toBe(user.localId);

    expect(await prisma.purchase.count({ where: { transactionId: 'mock_tx:g1' } })).toBe(0);
    expect(bildirimSpy).toHaveBeenCalledTimes(1);
    expect(bildirimSpy.mock.calls[0][0]).toMatchObject({
      userId: user.localId,
      templateKey: BEKLEYEN_TESLIM_SABLONU,
    });
  });

  it('🔴 2) aynı işlem ikinci kez → TEK satır, denemeler 2, bildirim TEKRAR YOK', async () => {
    const res = await satinAl('transient:g1');
    expect(res.status).toBe(503);
    const k = await kayitlar('mock_tx:g1');
    expect(k).toHaveLength(1);
    expect(yukuOku(k[0].payloadJson)!.denemeler).toBe(2);
    expect(bildirimSpy).not.toHaveBeenCalled();
  });

  it('🔴 3) sağlayıcı düzeldi → 200, Purchase VAR, açık kayıt KAPANDI (delivered:)', async () => {
    const res = await satinAl('tx:g1');
    expect(res.status).toBe(200);
    const p = await prisma.purchase.findFirst({ where: { transactionId: 'mock_tx:g1' } });
    expect(p).not.toBeNull();
    const [k] = await kayitlar('mock_tx:g1');
    expect(k.resolvedAt).not.toBeNull();
    expect(k.resolutionNote).toBe(`delivered:${p!.id}`);
  });

  it('🔴 4) KARŞI İDDİA: kalıcı geçersiz makbuz → 400 PURCHASE_VALIDATION_ERROR, deftere YAZILMAZ', async () => {
    const once = await prisma.purchaseIncident.count({ where: { stage: BEKLEYEN_TESLIM_STAGE } });
    const res = await satinAl('invalid-kalici');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('PURCHASE_VALIDATION_ERROR');
    expect(await prisma.purchaseIncident.count({ where: { stage: BEKLEYEN_TESLIM_STAGE } })).toBe(once);
    expect(bildirimSpy).not.toHaveBeenCalled();
  });

  it('5) bildirim şablonu seed listesinde EN + TR var, sayı taşımaz', () => {
    const t = NOTIFICATION_TEMPLATES.find(x => x.key === BEKLEYEN_TESLIM_SABLONU);
    expect(t).toBeDefined();
    expect(t!.variants.map(v => v.locale).sort()).toEqual(['en-US', 'tr-TR']);
    for (const v of t!.variants) expect(`${v.title} ${v.body}`).not.toMatch(/\d/);
  });
});

describe('bekleyen-teslim.job — Apple\'a yeniden sorar, teslim eder', () => {
  it('6) bekleme merdiveni: 5 dk · 2^(n-1), tavan 6 saat', () => {
    expect(beklemeMs(1)).toBe(5 * 60_000);
    expect(beklemeMs(2)).toBe(10 * 60_000);
    expect(beklemeMs(4)).toBe(40 * 60_000);
    expect(beklemeMs(20)).toBe(6 * 60 * 60_000);
  });

  it('7) vadesi gelmemiş satıra dokunmaz', async () => {
    expect((await satinAl('transient:g2')).status).toBe(503);
    const r = await processBekleyenTeslimler();
    expect(r.vadesiGelmeyen).toBeGreaterThanOrEqual(1);
    const [k] = await kayitlar('mock_tx:g2');
    expect(k.resolvedAt).toBeNull();
    expect(yukuOku(k.payloadJson)!.denemeler).toBe(1);
  });

  it('🔴 8) vadesi gelen satır: Apple düzeldiyse TESLİM eder, Purchase yazar, kaydı kapatır', async () => {
    await geriTarihle('mock_tx:g2', 30);
    jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce({
      success: true,
      isValid: true,
      transactionId: 'mock_tx:g2',
      productId: 'appleproductid-001',
      isTest: true,
    });
    const r = await processBekleyenTeslimler();
    expect(r.teslim).toBe(1);
    const p = await prisma.purchase.findFirst({ where: { transactionId: 'mock_tx:g2' } });
    expect(p).not.toBeNull();
    expect(p!.userId).toBe(user.localId);
    const [k] = await kayitlar('mock_tx:g2');
    expect(k.resolvedAt).not.toBeNull();
  });

  it('9) yine geçici → denemeler +1, kaynak `is`, satır AÇIK', async () => {
    expect((await satinAl('transient:g3')).status).toBe(503);
    await geriTarihle('mock_tx:g3', 30);
    const r = await processBekleyenTeslimler();
    expect(r.yineGecici).toBe(1);
    const [k] = await kayitlar('mock_tx:g3');
    expect(k.resolvedAt).toBeNull();
    const yuk = yukuOku(k.payloadJson)!;
    expect(yuk.denemeler).toBe(2);
    expect(yuk.sonKaynak).toBe('is');
  });

  it('🔴 10) deneme tükendi → bitti:tukendi, satır AÇIK kalır (borç silinmez)', async () => {
    await geriTarihle('mock_tx:g3', 24 * 60, { denemeler: BEKLEYEN_TESLIM_EN_COK_DENEME });
    const r = await processBekleyenTeslimler();
    expect(r.tukenen).toBe(1);
    const [k] = await kayitlar('mock_tx:g3');
    expect(k.resolvedAt).toBeNull();
    expect(yukuOku(k.payloadJson)!.bitti).toBe('tukendi');
    // bir daha bakılmaz
    const r2 = await processBekleyenTeslimler();
    expect(r2.tukenen).toBe(0);
  });

  it('🔴 11) Apple KALICI hüküm verdi → bitti:kalici_hata, satır AÇIK, Purchase YOK', async () => {
    expect((await satinAl('transient:g4')).status).toBe(503);
    await geriTarihle('mock_tx:g4', 30);
    jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce({
      success: false,
      isValid: false,
      transient: false,
      transactionId: 'mock_tx:g4',
      productId: '',
      error: 'Transaction not found. (404)',
    });
    const r = await processBekleyenTeslimler();
    expect(r.kalici).toBe(1);
    const [k] = await kayitlar('mock_tx:g4');
    expect(k.resolvedAt).toBeNull();
    expect(yukuOku(k.payloadJson)!.bitti).toBe('kalici_hata');
    expect(await prisma.purchase.count({ where: { transactionId: 'mock_tx:g4' } })).toBe(0);
  });
});
