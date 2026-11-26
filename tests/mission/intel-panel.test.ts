/**
 * SİNYAL PANELİ — kapı, doğrulama ve TR yazımı (21.304 · 2026-09-21)
 *
 * ═══ NEDEN VAR ══════════════════════════════════════════════════════════
 * Sinyal içeriği bugüne kadar YALNIZ bir betikle yazıldı (canlıda bir kez,
 * 2026-09-11) ve elle değiştirmenin yolu curl'dü. Panel bu yolu açıyor; bu
 * süit panelin SÖZLEŞMESİNİ çiviler:
 *
 *   1. Kapı: anahtar yoksa/yanlışsa yazılmaz (401).
 *   2. Ekranın görünmez kuralları: `mediumTermProbability`/`longTermProbability`
 *      ekranda ÇİZİLMEZ ama iOS decode'u için zorunludur — panel boş geçirmez.
 *   3. Ölçek: `mtpi/ltpi/trend` [-1, +1] dışındaysa grafik ile yazı birbirini
 *      yalanlar (halka dolu, yazı "3.70") — panel reddeder.
 *   4. Yüzdeler: tam sayı ve toplam 100 (ekran `Double`ı ham basıyor).
 *   5. Para etiği: "guaranteed profit" gibi metin yazılamaz.
 *   6. TR metin GERÇEKTEN yazılır — bugün var olmayan tek yazma yolu buydu.
 *   7. Güncelleme sayaçları KORUR (yeni satır açmaz).
 *
 * ⚠ `ensureSignalCycleForSignal` sabitlenir: o yol canlı fiyat çeker ve bu
 * süitin ölçtüğü şey döngü değil, PANELDİR.
 */
import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import * as cycleService from '../../src/features/mission/mission.cycle.service';
import { updateCurrentSignal } from '../../src/features/mission/mission.service';
import { setSecureContext } from '../../src/core/config/context';

const ANAHTAR = 'panel-test-anahtari';

const govde = (fazla: Record<string, unknown> = {}) => ({
  truePositionLabel: 'LONG',
  currentMarket: 'BULLISH',
  marketTrend: 'UPTREND',
  trendValue: 0.42,
  mediumTermProbability: 'HIGH',
  mtpiValue: 0.31,
  longTermProbability: 'MEDIUM',
  ltpiValue: 0.12,
  description: 'Basket leans to majors.',
  executeAllowed: true,
  executeRules: [],
  assets: [
    { symbol: 'BTC', percentage: 60 },
    { symbol: 'ETH', percentage: 40 },
  ],
  ...fazla,
});

const panel = (yol: string, yontem: 'get' | 'post' | 'patch', anahtar: string | null = ANAHTAR) => {
  const r = request(app)[yontem](yol);
  return anahtar === null ? r : r.set('X-Admin-Secret', anahtar);
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  process.env.ADMIN_API_SECRET = ANAHTAR;
  // Döngü yolu canlı fiyat çeker — panelin ölçümü değil.
  jest.spyOn(cycleService, 'ensureSignalCycleForSignal').mockResolvedValue(undefined as never);
}, 90000);

afterAll(async () => {
  jest.restoreAllMocks();
  await prisma.$disconnect();
});

afterEach(async () => {
  await prisma.contentTranslation.deleteMany({ where: { entityType: 'MISSION' } });
  await prisma.mission.deleteMany({});
});

describe('/admin/intel — kapı', () => {
  it('🔴 anahtarsız istek 401 — ve HİÇBİR satır doğmaz', async () => {
    const res = await panel('/admin/intel', 'post', null).send(govde());
    expect(res.status).toBe(401);
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);

  it('🔴 yanlış anahtar 401', async () => {
    const res = await panel('/admin/intel', 'post', 'yanlis').send(govde());
    expect(res.status).toBe(401);
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);

  // 2.0 (2026-09-24): panel sayfası anahtarı `Authorization: Bearer` ile
  // gönderir — kapısız sayfa iç yönetim başlığının adını göstermesin diye.
  // Sayfanın GERÇEK yolu bu; çalışmıyorsa panel kullanılamaz.
  it('🔴 sayfanın yolu: Bearer + doğru anahtar YAZAR', async () => {
    const res = await request(app).post('/admin/intel').set('Authorization', `Bearer ${ANAHTAR}`).send(govde());
    expect(res.status).toBe(201);
    expect(await prisma.mission.count()).toBe(1);
  }, 30000);

  it('🔴 Bearer + yanlış anahtar 401', async () => {
    const res = await request(app).post('/admin/intel').set('Authorization', 'Bearer yanlis').send(govde());
    expect(res.status).toBe(401);
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);
});

describe('/admin/intel — ekranın görünmez kuralları', () => {
  it('🔴 VAKUM KORUMASI: geçerli gövde GERÇEKTEN yazılır (kapı yanlış sebeple yeşil olmasın)', async () => {
    const res = await panel('/admin/intel', 'post').send(govde());
    expect(res.status).toBe(201);
    const satir = await prisma.mission.findFirstOrThrow({ include: { assets: true } });
    expect(satir.currentMarket).toBe('BULLISH');
    expect(satir.assets).toHaveLength(2);
  }, 30000);

  it('🔴 #479: boş Gerekçe/Uyarı null gelse de YAZILIR (eskiden 400 «reasoning: Expected string, received null»)', async () => {
    const res = await panel('/admin/intel', 'post').send(
      govde({ reasoning: null, warningLabel: null, tr: { description: null, reasoning: null } }),
    );
    expect(res.status).toBe(201);
    const satir = await prisma.mission.findFirstOrThrow({ include: { assets: true } });
    expect(satir.reasoning).toBeNull();
    expect(satir.truePositionLabel).toBe('LONG');
  }, 30000);

  it('🔴 #495: LONG · BTC %100 gövdesi DB\'ye LONG · BTC %100 düşer (çeviren katman yok)', async () => {
    const res = await panel('/admin/intel', 'post').send(govde({ assets: [{ symbol: 'BTC', percentage: 100 }] }));
    expect(res.status).toBe(201);
    const satir = await prisma.mission.findFirstOrThrow({ include: { assets: true } });
    expect(satir.truePositionLabel).toBe('LONG');
    expect(satir.assets.map(a => [a.symbol, a.percentage])).toEqual([['BTC', 100]]);
  }, 30000);

  it('🔴 #495: güncellemede boş Yön (null) yönü temizler — 400 değil', async () => {
    await panel('/admin/intel', 'post').send(govde());
    const res = await panel('/admin/intel/current', 'patch').send({ truePositionLabel: null });
    expect(res.status).toBe(200);
    const satir = await prisma.mission.findFirstOrThrow();
    expect(satir.truePositionLabel).toBeNull();
  }, 30000);

  it('🔴 ekranda GÖRÜNMEYEN zorunlu alan boşsa yazılmaz (iOS kartı "UNKNOWN"a düşerdi)', async () => {
    const eksik = govde();
    delete (eksik as Record<string, unknown>).mediumTermProbability;
    const res = await panel('/admin/intel', 'post').send(eksik);
    expect(res.status).toBe(400);
    // ⚠ Yalnız 400 sormak YETMEZ: zod şeması da bu alanı zorunlu tutuyor ve
    // panel kapısı SÖKÜLSE BİLE 400 dönerdi (mutasyon M4 bunu yakaladı).
    // Panelin KENDİ sebep listesi sorulur — kapı buradan konuşur.
    expect(res.body.code).toBe('PANEL_VALIDATION');
    expect((res.body.hatalar ?? []).join(' ')).toContain('mediumTermProbability');
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);

  it('🔴 ölçek dışı MTPI reddedilir (halka dolu ama yazı "3.70" derdi)', async () => {
    const res = await panel('/admin/intel', 'post').send(govde({ mtpiValue: 3.7 }));
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('mtpiValue');
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);

  it('🔴 toplam 100 değilse yazılmaz', async () => {
    const res = await panel('/admin/intel', 'post').send(
      govde({ assets: [{ symbol: 'BTC', percentage: 60 }, { symbol: 'ETH', percentage: 30 }] }),
    );
    expect(res.status).toBe(400);
    // Aynı gerekçe (M2): zod da toplam-100 istiyor; panelin kapısı ayrı sorulur.
    expect(res.body.code).toBe('PANEL_VALIDATION');
    expect((res.body.hatalar ?? []).join(' ')).toContain('toplam');
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);

  it('🔴 ondalık yüzde reddedilir (ekran "%22.5" basar, geçmiş kartı keser)', async () => {
    const res = await panel('/admin/intel', 'post').send(
      govde({ assets: [{ symbol: 'BTC', percentage: 60.5 }, { symbol: 'ETH', percentage: 39.5 }] }),
    );
    expect(res.status).toBe(400);
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);

  it('sembol BÜYÜK HARFE çevrilir (ekran ham basıyor: "Spot btc")', async () => {
    const res = await panel('/admin/intel', 'post').send(
      govde({ assets: [{ symbol: 'btc', percentage: 60 }, { symbol: 'eth', percentage: 40 }] }),
    );
    expect(res.status).toBe(201);
    const satir = await prisma.mission.findFirstOrThrow({ include: { assets: true } });
    expect(satir.assets.map(a => a.symbol).sort()).toEqual(['BTC', 'ETH']);
  }, 30000);
});

describe('/admin/intel — para etiği', () => {
  it('🔴 yasak dil yazılamaz (para vaadi)', async () => {
    const res = await panel('/admin/intel', 'post').send(
      govde({ description: 'Guaranteed profit this week.' }),
    );
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('YASAK DİL');
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);

  it('🔴 yasak dil TÜRKÇE alanda da yakalanır', async () => {
    const res = await panel('/admin/intel', 'post').send(
      govde({ tr: { description: 'Bu hafta risksiz kazanç.' } }),
    );
    expect(res.status).toBe(400);
    expect(await prisma.mission.count()).toBe(0);
  }, 30000);
});

describe('/admin/intel — TR metin ve okuma', () => {
  it('🔴 ASIL İDDİA: TR metin GERÇEKTEN yazılır ve okuma ucundan geri gelir', async () => {
    const yazim = await panel('/admin/intel', 'post').send(
      govde({ tr: { description: 'Sepet ağırlığı majörlerde.', reasoning: 'Haftalık yapı bozulmadı.' } }),
    );
    expect(yazim.status).toBe(201);

    const satir = await prisma.mission.findFirstOrThrow();
    const ceviriler = await prisma.contentTranslation.findMany({
      where: { entityType: 'MISSION', entityId: satir.id, locale: 'tr' },
    });
    expect(ceviriler.map(c => c.field).sort()).toEqual(['description', 'reasoning']);

    const okuma = await panel('/admin/intel/current', 'get');
    expect(okuma.status).toBe(200);
    expect(okuma.body.data.tr.description).toBe('Sepet ağırlığı majörlerde.');
    expect(okuma.body.data.assets).toHaveLength(2);
  }, 30000);
});

describe('/admin/intel/current — güncelleme', () => {
  it('🔴 güncelleme SAYAÇLARI KORUR ve yeni satır açmaz', async () => {
    await panel('/admin/intel', 'post').send(govde());
    const once = await prisma.mission.findFirstOrThrow();
    await prisma.mission.update({ where: { id: once.id }, data: { executeCount: 7, reactionCount: 3 } });

    const res = await panel('/admin/intel/current', 'patch').send({
      currentMarket: 'BEARISH',
      tr: { description: 'Güncellendi.' },
    });
    expect(res.status).toBe(200);

    const sonra = await prisma.mission.findFirstOrThrow();
    expect(sonra.id).toBe(once.id);
    expect(sonra.currentMarket).toBe('BEARISH');
    expect(sonra.executeCount).toBe(7);
    expect(sonra.reactionCount).toBe(3);
    expect(await prisma.mission.count()).toBe(1);

    const ceviri = await prisma.contentTranslation.findFirstOrThrow({
      where: { entityType: 'MISSION', entityId: once.id, field: 'description' },
    });
    expect(ceviri.value).toBe('Güncellendi.');
  }, 30000);

  it('🔴 #496: BOŞ formla «Güncelle» (assets [] · boş Piyasa/Trend/Açıklama) varlıkları ve metni SİLMEZ', async () => {
    await panel('/admin/intel', 'post').send(govde());
    // Bağlan'sız boş formun eski gövdesi (panel istemcisi artık bu alanları hiç yollamıyor).
    const res = await panel('/admin/intel/current', 'patch').send({
      currentMarket: '', marketTrend: '', description: '', executeAllowed: true, executeRules: [], assets: [], tr: {},
    });
    expect(res.status).toBe(200);
    const sonra = await prisma.mission.findFirstOrThrow({ include: { assets: { orderBy: { percentage: 'desc' } } } });
    expect(sonra.assets.map(a => [a.symbol, a.percentage])).toEqual([['BTC', 60], ['ETH', 40]]);
    expect(sonra.currentMarket).toBe('BULLISH');
    expect(sonra.marketTrend).toBe('UPTREND');
    expect(sonra.description).toBe('Basket leans to majors.');
  }, 30000);

  it('🔴 #496: servis kuralı — updateCurrentSignal({ assets: [] }) varlıklara DOKUNMAZ (genel admin ucu da aynı yoldan)', async () => {
    await panel('/admin/intel', 'post').send(govde());
    await setSecureContext(
      { userId: 'test-admin', roles: ['ADMIN'], permissions: ['signal/CREATE', 'signal/READ'] },
      () => updateCurrentSignal({ assets: [], warningLabel: 'Watch' }),
    );
    const sonra = await prisma.mission.findFirstOrThrow({ include: { assets: { orderBy: { percentage: 'desc' } } } });
    expect(sonra.assets.map(a => [a.symbol, a.percentage])).toEqual([['BTC', 60], ['ETH', 40]]);
    expect(sonra.warningLabel).toBe('Watch');
  }, 30000);

  // #505: sunucu sözleşmesi — güncelleme gövdesinde OLMAYAN alana dokunulmaz; boş TR TR satırını SİLMEZ.
  const durum = async () => {
    const m = await prisma.mission.findFirstOrThrow({ include: { assets: { orderBy: { percentage: 'desc' } } } });
    const tr = await prisma.contentTranslation.findMany({
      where: { entityType: 'MISSION', entityId: m.id, locale: 'tr' }, orderBy: { field: 'asc' },
    });
    const { updatedAt: _u, assets, ...alanlar } = m;
    return {
      alanlar,
      assets: assets.map(a => [a.symbol, a.percentage]),
      tr: tr.map(t => [t.field, t.value]),
    };
  };
  const trli = () => govde({
    mediumTermProbability: 'HIGH', longTermProbability: 'LOW', executeAllowed: false,
    tr: { description: 'Sepet ağırlığı majörlerde.', reasoning: 'Haftalık yapı bozulmadı.' },
  });

  it('🔴 #505 (a): boş güncelleme gövdesi ({}) 200 döner ve DB AYNEN kalır (olasılık/Execute/kural/TR dahil)', async () => {
    await panel('/admin/intel', 'post').send(trli());
    const once = await durum();
    const res = await panel('/admin/intel/current', 'patch').send({});
    expect(res.status).toBe(200);
    expect(await durum()).toEqual(once);
    expect(once.tr).toHaveLength(2);
  }, 30000);

  it('🔴 #505 (b): yalnız marketTrend gelen gövde YALNIZ trendi değiştirir', async () => {
    await panel('/admin/intel', 'post').send(trli());
    const once = await durum();
    const res = await panel('/admin/intel/current', 'patch').send({ marketTrend: 'DOWNTREND' });
    expect(res.status).toBe(200);
    const sonra = await durum();
    expect(sonra.alanlar.marketTrend).toBe('DOWNTREND');
    expect(sonra).toEqual({ ...once, alanlar: { ...once.alanlar, marketTrend: 'DOWNTREND' } });
  }, 30000);

  it('🔴 #505 (c): boş / null TR metni gelirse TR satırları SİLİNMEZ (boş = dokunma)', async () => {
    await panel('/admin/intel', 'post').send(trli());
    const res = await panel('/admin/intel/current', 'patch').send({
      warningLabel: 'Watch', tr: { description: '', reasoning: null },
    });
    expect(res.status).toBe(200);
    const sonra = await durum();
    expect(sonra.tr).toEqual([
      ['description', 'Sepet ağırlığı majörlerde.'],
      ['reasoning', 'Haftalık yapı bozulmadı.'],
    ]);
    expect(sonra.alanlar.warningLabel).toBe('Watch');
  }, 30000);

  it('KONTROL (#496): dolu varlık listesi güncellemede YİNE değiştirir', async () => {
    await panel('/admin/intel', 'post').send(govde());
    const res = await panel('/admin/intel/current', 'patch').send({ assets: [{ symbol: 'USDT', percentage: 100 }] });
    expect(res.status).toBe(200);
    const sonra = await prisma.mission.findFirstOrThrow({ include: { assets: true } });
    expect(sonra.assets.map(a => [a.symbol, a.percentage])).toEqual([['USDT', 100]]);
  }, 30000);

  it('KONTROL: yeni sinyal AYRI satır doğurur (iki düğme iki şey yapar)', async () => {
    await panel('/admin/intel', 'post').send(govde());
    await panel('/admin/intel', 'post').send(govde({ currentMarket: 'NEUTRAL' }));
    expect(await prisma.mission.count()).toBe(2);
    const okuma = await panel('/admin/intel/current', 'get');
    expect(okuma.body.data.currentMarket).toBe('NEUTRAL');
  }, 30000);
});
