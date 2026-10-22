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

/**
 * Bu dosyanın dünyası: yalnız `test_season*` sezonları (Blok 405). Test DB'si tam süitte paralel süitlerle
 * paylaşılır; kurulum yalnız kendi satırlarını siler, denetim de (`seasonChainFindings` bütün tabloyu okur)
 * yalnız onları görür. Eskiden `deleteMany({})` herkesin satırını siliyordu.
 */
const KENDI = { startsWith: 'test_season' };
type SezonOkur = { findMany: (a?: { where?: object }) => Promise<unknown> };
const sezonDelegesi = prisma.seasonDefinition as unknown as SezonOkur;
const asilFindMany = sezonDelegesi.findMany;
beforeAll(() => {
  sezonDelegesi.findMany = (a = {}) =>
    asilFindMany.call(prisma.seasonDefinition, { ...a, where: { AND: [a.where ?? {}, { code: KENDI }] } });
});
afterAll(() => {
  sezonDelegesi.findMany = asilFindMany;
});

/** Sağlam bir zincir kurar; testler bunun tek bir halkasını koparır. */
async function saglamZincirKur() {
  await prisma.seasonDefinition.deleteMany({ where: { code: KENDI } });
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
      // 🔴 ULAŞILABİLİR TAVAN AÇIKÇA YAZILIR (2026-08-25) — ve bu bir
      // REGRESYONDAN öğrenildi. Şerit-içi kuralları (`ULASILABILIR_TAVAN`)
      // eklendiğinde bu fixture değerleri VERMİYORDU; Prisma varsayılanı
      // (50 × 1000 = 50.000) devreye giriyor ve KONTROL fixture'ı kuralı
      // ihlal ediyordu. Yani "sağlam zincir" artık sağlam değildi ve süit
      // KIRMIZI kaldı — üstelik fark edilmedi, çünkü süitin zaten belgeli
      // 11 kırmızısı var. Kırmızı-tabanlı bir süit, yeni kırmızıyı gizler.
      // ⇒ Kontrol zemini varsayılana bırakılmaz; SAĞLAM olduğu YAZILIR.
      maxTier: 50,
      xpPerTier: 400,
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
      maxTier: 50,
      xpPerTier: 400,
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

  /**
   * 🔴 HALKA 6 ve 7 — ŞERİT-İÇİ KURALLAR. Bu iki kural `dd6371a` ile indi ama
   * TESTİ YAZILMADI; tek gözlenebilir etkisi KONTROL fixture'ını kırmaktı ve
   * o kırmızı, süitin belgeli 11 kırmızısının arasında görünmedi.
   * *"İddiasını doğrulamayan kapı yoktur"* — kapı vardı, iddiası yoktu.
   */
  /**
   * ⚠ FIXTURE 2026-08-25'te GÜNCELLENDİ. Tavan artık SABİTLE değil CANLI
   * ölçümle denetleniyor (`olcUlasilabilirTavan`), yani bu iki testin eski
   * premisi — *"sadece xpPerTier'ı büyüt, bulgu çıkar"* — geçersiz: ölçülecek
   * bir hız yoksa nöbet artık HÜKÜM VERMEZ (ve bu doğrudur; ölçemediğini
   * "ihlal" diye basmak ölçmemekten kötüdür).
   *
   * ⇒ Test gevşetilmedi, DÜNYASI KURULDU: yavaş oyuncu verisi eklenir
   * (aktif sezonda ~5 günde 400 HXP ⇒ günlük 80 × 1.4 = 112 ⇒ 30 günde
   * ~3.360 « 50.000). Bulgu yine ÇIKMALI, ve kanıtı artık canlı olmalı.
   */
  async function yavasOyuncuKur() {
    const aktif = await prisma.seasonDefinition.findFirst({
      where: { code: 'test_season_1' },
    });
    if (!aktif) throw new Error('fixture: aktif sezon yok');
    // ⚠ Bu süit `seed()` koşmuyor (kendi dar dünyasını kurar) ⇒ kullanıcı da
    // burada doğar. `userId` bir FK DEĞİL (düz String) ama gerçek bir satır
    // kullanmak, ölçümün gerçek yoldan geçtiğini garanti eder.
    const u =
      (await prisma.user.findFirst()) ??
      (await prisma.user.create({
        data: {
          id: 'sezon-tavan-fixture',
          username: 'sezontavanfixture',
          email: 'sezon-tavan@test.local',
          identities: [],
          provider: 'password',
          platform: 'ios',
          status: 'ACTIVE',
        } as any,
      }));
    await prisma.userSeasonProgress.deleteMany({ where: { seasonId: aktif.id } });
    await prisma.userSeasonProgress.create({
      data: { seasonId: aktif.id, userId: u.id, xp: 400 } as any,
    });
  }

  it('🔴 HALKA 6 — ULAŞILAMAZ TAVAN yakalanır (SCHEDULED: AĞIR)', async () => {
    await yavasOyuncuKur();
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_2' },
      data: { maxTier: 50, xpPerTier: 1000 } as any,
    });
    const b = await denetle();
    expect(basliklar(b)).toMatch(/TAVAN ULAŞILAMAZ/);
    // ⚠ SEZON ADIYLA ARANIR: yavaş oyuncu verisi AKTİF sezona konduğu için o da
    // bulgu veriyor ve `find` ilkini yakalardı — testin ilk yazımı tam olarak
    // buna düştü. Hangi sezonun bulgusunu sorduğunu söylemeyen bir iddia,
    // yanlış satırı ölçer.
    const scheduled = b.find(x => /test_season_2: TAVAN ULAŞILAMAZ/.test(x.baslik));
    expect(scheduled).toBeTruthy();
    // SCHEDULED sezonda kusur ZORUNLU: henüz kimse claim etmedi, düzeltilebilir.
    expect(scheduled!.agir).toBe(true);
  });

  it('AKTİF sezonda aynı kusur UYARIDIR — canlı sözleşmenin ortası oynatılmaz', async () => {
    await yavasOyuncuKur();
    await prisma.seasonDefinition.updateMany({
      where: { code: 'test_season_1' },
      data: { maxTier: 50, xpPerTier: 1000 } as any,
    });
    const b = await denetle();
    const bulgu = b.find(x => /test_season_1: TAVAN ULAŞILAMAZ/.test(x.baslik));
    expect(bulgu).toBeTruthy();
    // AĞIR DEĞİL: ödemeli müşterisi ve claim edilmiş ödülleri olan bir sezonun
    // ekonomisini ortasından değiştirmek, kusuru düzeltmekten pahalıdır.
    expect(bulgu!.agir).toBe(false);
  });

  it('🔴 HALKA 7 — PREMIUM şeridin yarısından fazlası ITEMSİZ ise yakalanır', async () => {
    const s2 = await prisma.seasonDefinition.findFirstOrThrow({
      where: { code: 'test_season_2' },
    });
    // 10 kademe: 6'sı itemsiz (yarıdan fazla), 4'ü dolu.
    for (let t = 1; t <= 10; t++) {
      await prisma.seasonRewardTier.create({
        data: {
          seasonId: s2.id,
          tier: t,
          track: 'PREMIUM',
          deltaGold: 100,
          itemsJson: t <= 6 ? [] : [{ itemCode: 'ITM_001', quantity: 1 }],
        } as any,
      });
    }
    const b = await denetle();
    expect(basliklar(b)).toMatch(/PREMIUM şeridin 6\/10 kademesi ITEMSİZ/);
  });

  it('PREMIUM şeridin yarısı DOLUYSA bulgu YOK — eşik gevşetilmedi, doğru yerde', async () => {
    const s2 = await prisma.seasonDefinition.findFirstOrThrow({
      where: { code: 'test_season_2' },
    });
    // 10 kademe: 5'i itemsiz — yarıdan FAZLA değil, yani sınırın tam altı.
    for (let t = 1; t <= 10; t++) {
      await prisma.seasonRewardTier.create({
        data: {
          seasonId: s2.id,
          tier: t,
          track: 'PREMIUM',
          deltaGold: 100,
          itemsJson: t <= 5 ? [] : [{ itemCode: 'ITM_001', quantity: 1 }],
        } as any,
      });
    }
    expect(basliklar(await denetle())).not.toMatch(/ITEMSİZ/);
  });
});

/**
 * Blok 405 — PAYLAŞILAN TEST DB'Sİ. Tam süitte öteki süitler aynı `SeasonDefinition` tablosuna yazar.
 *   İ1 kurulum yalnız bu dosyanın satırlarını siler (eskiden `deleteMany({})` herkesinkini silerdi).
 *   İ2 denetim yalnız bu dosyanın dünyasını görür: yabancı bir ACTIVE sezon sağlam zincirde bulgu üretmez.
 */
describe('Blok 405 · paylaşılan test DB\'si', () => {
  const YABANCI = 'yabanci_zincir_405';
  afterEach(async () => {
    await prisma.seasonDefinition.deleteMany({ where: { code: YABANCI } });
  });

  it('İ1 yabancı sezon satırı kurulumdan sağ çıkar', async () => {
    await prisma.seasonDefinition.create({
      data: {
        code: YABANCI,
        title: YABANCI,
        status: 'ENDED',
        active: false,
        startsAt: new Date('2026-01-01T00:00:00Z'),
        endsAt: new Date('2026-02-01T00:00:00Z'),
      } as any,
    });
    await saglamZincirKur();
    expect(await prisma.seasonDefinition.count({ where: { code: YABANCI } })).toBe(1);
  });

  it('İ2 yabancı ACTIVE sezon sağlam zincirde bulgu üretmez', async () => {
    await prisma.seasonDefinition.create({
      data: {
        code: YABANCI,
        title: YABANCI,
        status: 'ACTIVE',
        active: true,
        startsAt: new Date('2026-08-01T00:00:00Z'),
        // SIMDI'de (2026-08-19) ACTIVE, bugüne göre geçmiş: `sk-saat-test` S6 ileri sabit tarihi yasaklar.
        endsAt: new Date('2026-09-30T00:00:00Z'),
      } as any,
    });
    expect(await denetle()).toEqual([]);
  });
});
