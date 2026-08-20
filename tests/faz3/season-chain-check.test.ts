/**
 * SEZON ZİNCİRİ NÖBETİ — beş halkanın her biri AYRI AYRI kırılıyor (2026-08-19).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Nöbet prod'da `exit 0` verdi. Ama **hep "OK" diyen bir kapı hiçbir şey
 * kanıtlamaz** — bu deponun kayıtlı en pahalı hata sınıfı: iddiasını
 * doğrulamayan kapı. Bu süit, kapının GERÇEKTEN gördüğünü çiviler: her
 * halkayı tek tek koparıp bulgunun çıktığını ölçer.
 *
 * Zincir (biri kopuksa Highway Pass — kataloğun TEK tekrarlanan gelir hattı —
 * kararır; Sezon 1 tam olarak böyle 0 premium satışla kapandı):
 *   1. ACTIVE sezon var mı
 *   2. Ardıl SCHEDULED var mı ve BOŞLUK bırakmıyor mu
 *   3. premiumPackKey bir PackDefinition'a çözülüyor mu
 *   4. O pack `active` mi
 *   5. Apple ürünü var · ACTIVE · NON_CONSUMABLE mı
 */
import prisma from '../../src/core/config/db';
import { seasonChainFindings } from '../../src/features/season/season-chain.service';
import { resetDatabase } from '../utils/resetDatabase';

const SIMDI = new Date('2026-08-19T00:00:00Z');
const AKTIF_BITIS = new Date('2026-08-19T21:13:00Z');
const ARDIL_BITIS = new Date('2026-09-18T21:13:00Z');

const APPLE_1 = 'test.pack.hpremium.s1';
const APPLE_2 = 'test.pack.hpremium.s2';

/** Sağlam bir zincir kurar; testler bunun tek bir halkasını koparır. */
async function saglamZincirKur() {
  await prisma.seasonDefinition.deleteMany({});
  await prisma.packDefinition.deleteMany({ where: { key: { contains: 'test_season' } } });
  await prisma.storeProduct.deleteMany({ where: { appleProductId: { startsWith: 'test.pack.hpremium' } } });

  // ⚠ Zorunlu alanlar ŞEMADAN okundu — ve ilk iki denemem YANLIŞTI:
  //   1. eksik alanlar (googleProductId, priceTier) → 11 test birden düştü
  //   2. OLMAYAN alan (`name`) → StoreProduct'ta öyle bir kolon yok
  // İkinci hatanın sebebi ölçüm aracıydı: `sed +26p` penceresi bir SONRAKİ
  // modele (TopUp) taştı ve onun alanlarını StoreProduct'ınmış gibi okudum.
  // Model sınırına kadar okumak (awk /^}/ exit) sorunu bitirdi.
  for (const apple of [APPLE_1, APPLE_2]) {
    await prisma.storeProduct.create({
      data: {
        appleProductId: apple,
        googleProductId: `g.${apple}`,
        priceTier: '5',
        status: 'ACTIVE',
        productType: 'NON_CONSUMABLE',
        managementName: apple,
      } as any,
    });
  }
  for (const [key, apple] of [
    ['test_season_1__premium_pass', APPLE_1],
    ['test_season_2__premium_pass', APPLE_2],
  ] as const) {
    await prisma.packDefinition.create({
      data: {
        key,
        name: key,
        active: true,
        appleProductId: apple,
        googleProductId: `g.${apple}`,
        priceUsd: 4.99,
      } as any,
    });
  }
  await prisma.seasonDefinition.create({
    data: {
      code: 'test_season_1',
      title: 'T1',
      status: 'ACTIVE',
      active: true,
      startsAt: new Date('2026-07-20T21:13:00Z'),
      endsAt: AKTIF_BITIS,
      premiumPackKey: 'test_season_1__premium_pass',
    } as any,
  });
  await prisma.seasonDefinition.create({
    data: {
      code: 'test_season_2',
      title: 'T2',
      status: 'SCHEDULED',
      active: true,
      startsAt: AKTIF_BITIS, // BOŞLUK YOK — birincinin bitişiyle aynı an
      endsAt: ARDIL_BITIS,
      premiumPackKey: 'test_season_2__premium_pass',
    } as any,
  });
}

const denetle = () => seasonChainFindings(SIMDI, true);
const basliklar = (b: Awaited<ReturnType<typeof denetle>>) => b.map(x => x.baslik).join(' | ');

beforeAll(async () => {
  await resetDatabase();
}, 60000);

beforeEach(async () => {
  await saglamZincirKur();
});

describe('sezon zinciri nöbeti', () => {
  it('SAĞLAM zincirde bulgu YOK — kapı yanlış alarm vermiyor', async () => {
    // Yanlış alarm veren kapı öldürülür; bu satır onu engelliyor.
    expect(await denetle()).toEqual([]);
  });

  it('🔴 HALKA 1 — ACTIVE sezon yoksa yakalar', async () => {
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_1' },
      data: { status: 'ENDED' },
    });
    const b = await denetle();
    expect(b.length).toBeGreaterThan(0);
    expect(basliklar(b)).toMatch(/AKTİF SEZON YOK/);
  });

  it('🔴 HALKA 1b — aktif sezonun süresi dolmuşsa (devir koşmamışsa) yakalar', async () => {
    // Devir gecesinden SONRAKİ bir an: sezon hâlâ ACTIVE ise cron çalışmamış.
    const b = await seasonChainFindings(new Date('2026-08-20T00:00:00Z'), true);
    expect(basliklar(b)).toMatch(/SÜRESİ DOLMUŞ AMA HÂLÂ ACTIVE/);
  });

  it('🔴 HALKA 2 — ardıl sezon yoksa yakalar (Sezon 1 sessizliğinin sınıfı)', async () => {
    await prisma.seasonDefinition.deleteMany({ where: { code: 'test_season_2' } });
    expect(basliklar(await denetle())).toMatch(/ARDIL SEZON YOK/);
  });

  /**
   * ═══ ŞİDDET UFKA BAĞLI — ama BULGU ASLA KAYBOLMAZ (2026-08-20) ═════════
   * Bu alarm koşulsuz `agir`di ve `/health`i devre 29 gün varken bile bir AY
   * boyunca `degraded` tutacaktı. Kalıcı degraded bir sinyali gürültüye
   * çevirir. Aşağıdaki İKİ test birlikte okunur: biri alarmın hâlâ ATEŞ
   * ETTİĞİNİ, diğeri ufuk dışında GÖRÜNÜR KALDIĞINI çiviler. İkisi olmadan
   * bu değişiklik bir zayıflatma olurdu.
   */
  it('🔴 UFUK İÇİNDE (7 günden az) — alarm AĞIR, zayıflamadı', async () => {
    await prisma.seasonDefinition.deleteMany({ where: { code: 'test_season_2' } });
    // Devre 21 saat var → ufuk içinde.
    const b = await seasonChainFindings(SIMDI, true);
    const ardil = b.find(x => /ARDIL SEZON YOK/.test(x.baslik))!;
    expect(ardil).toBeDefined();
    expect(ardil.agir).toBe(true);
    expect(ardil.baslik).not.toMatch(/planlama/);
  });

  it('UFUK DIŞINDA (7 günden fazla) — bulgu GÖRÜNÜR ama ağır DEĞİL', async () => {
    await prisma.seasonDefinition.deleteMany({ where: { code: 'test_season_2' } });
    // Aktif sezonun bitişini 30 gün ileri al → devre çok var.
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_1' },
      data: { endsAt: new Date(+SIMDI + 30 * 24 * 3_600_000) },
    });
    const b = await seasonChainFindings(SIMDI, true);
    const ardil = b.find(x => /ARDIL SEZON YOK/.test(x.baslik))!;
    // 🔴 EN ÖNEMLİ SATIR: bulgu HÂLÂ VAR. Gizlemek ile önceliklendirmek
    // farklı şeylerdir; bu değişiklik yalnız ikincisini yapar.
    expect(ardil).toBeDefined();
    expect(ardil.agir).toBe(false);
    expect(ardil.baslik).toMatch(/planlama/);
    // Ve kanıt satırı hangi sezonun ne zaman bittiğini SÖYLEMEYE devam eder.
    expect(ardil.kanit).toMatch(/test_season_1/);
  });

  it('🔴 HALKA 2b — zincirde BOŞLUK varsa yakalar', async () => {
    // Ardıl, aktif bittikten 3 saat SONRA başlıyor → 3 saat sezonsuz.
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_2' },
      data: { startsAt: new Date(+AKTIF_BITIS + 3 * 3_600_000) },
    });
    expect(basliklar(await denetle())).toMatch(/BOŞLUK/);
  });

  it('🔴 HALKA 2c — ardıl active=false ise yakalar (devir olur ama görünmez)', async () => {
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_2' },
      data: { active: false },
    });
    expect(basliklar(await denetle())).toMatch(/active=false/);
  });

  it('🔴 HALKA 3 — premiumPackKey çözülmüyorsa yakalar', async () => {
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_2' },
      data: { premiumPackKey: 'olmayan_pack' },
    });
    expect(basliklar(await denetle())).toMatch(/ÇÖZÜLMÜYOR/);
  });

  it('🔴 HALKA 4 — pack active=false ise yakalar (ÖLÜ BUTON)', async () => {
    await prisma.packDefinition.updateMany({
      where: { key: 'test_season_2__premium_pass' },
      data: { active: false },
    });
    expect(basliklar(await denetle())).toMatch(/ÖLÜ BUTON/);
  });

  it('🔴 HALKA 5 — Apple ürünü ACTIVE değilse yakalar', async () => {
    await prisma.storeProduct.updateMany({
      where: { appleProductId: APPLE_2 },
      data: { status: 'INACTIVE' },
    });
    expect(basliklar(await denetle())).toMatch(/ACTIVE değil/);
  });

  it('🔴 HALKA 5b — Apple ürünü CONSUMABLE ise yakalar (oyuncu İKİ KEZ öder)', async () => {
    // Kayıtlı ders: grant idempotent olduğu için Consumable pass'te oyuncu
    // ikinci kez öder ve HİÇBİR ŞEY ALMAZ; Product ID kalıcı yanar.
    await prisma.storeProduct.updateMany({
      where: { appleProductId: APPLE_2 },
      data: { productType: 'CONSUMABLE' },
    });
    expect(basliklar(await denetle())).toMatch(/NON_CONSUMABLE OLMALI/);
  });

  it('BİTMİŞ sezonun zinciri denetlenmez — geçmişe yanlış alarm verilmez', async () => {
    // Sezon 1 bittikten sonra onun pack'i kapatılırsa bu bir kusur DEĞİLDİR.
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_1' },
      data: { status: 'ENDED', endsAt: new Date('2026-08-18T00:00:00Z') },
    });
    await prisma.packDefinition.updateMany({
      where: { key: 'test_season_1__premium_pass' },
      data: { active: false },
    });
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_2' },
      data: { status: 'ACTIVE', startsAt: new Date('2026-08-18T00:00:00Z') },
    });
    const b = await denetle();
    expect(basliklar(b)).not.toMatch(/test_season_1/);
  });
});
