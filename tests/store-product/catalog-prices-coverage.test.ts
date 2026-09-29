/**
 * KATALOG FİYAT AYNASI — KAPSAM NÖBETİ (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `catalog-prices.config.ts` kendini "TEK GERÇEK KAYNAK" ilan ediyor; hem
 * seeder (`src/seed/start.ts`) hem backfill (`scripts/backfill-store-prices.ts`)
 * YALNIZ o haritayı geziyor. İddia bir nöbetle korunmuyordu ve 2026-08-17'de
 * prod ölçümüyle KIRIK bulundu:
 *
 *   `storeproduct.seed.json` 8 ürün listeliyordu; prod'da 11 AKTİF ürün var.
 *   Eksik ÜÇÜ: `pack.hpremium.s1` · `pack.hpremium.s2` · `pack.starter099`
 *   — yani İKİ Highway Pass (kataloğun tek TEKRARLAYAN gelir hattı) ve
 *   $0,99'luk giriş paketi (foot-in-the-door).
 *
 * Prod'da doğru olmalarının sebebi repo değil, ELLE/API yoluydu
 * (`asc-create-iap.ts` + `activate-t0-packs.ts`). Yani bugün kurulacak yeni
 * bir ortamda o üç ürün YANLIŞ FİYATLA DEĞİL, HİÇ doğmuyordu. Planın kendi
 * kaydı bu sınıfı öngörmüştü: *"Yeni ortam kurulursa aynı hata yeniden doğar."*
 *
 * ═══ 🔴 BU DOSYANIN İLK SÜRÜMÜ VAKUMDU (kayda geçer) ═════════════════════
 * İlk yazımım iddiayı CANLI VERİTABANINA soruyordu ve `if (aktif.length === 0)
 * return;` ile boş kataloğa sessizce izin veriyordu. Yerel test DB'sinde aktif
 * ürün olmadığı için test HER ZAMAN geçiyordu: haritadan Highway Pass S2'yi
 * SİLDİM ve 3/3 yeşil kaldı. Yani bütün oturum boyunca kapattığım kusuru —
 * *iddiasını doğrulamayan kapı* — kendi nöbetimde yazmıştım, ve yalnız
 * "doğru sebeple mi geçti?" diye ölçtüğüm için yakalandı.
 *
 * DÜZELTME: iddia artık REPO'DAKİ kaynağa sorulur (`storeproduct.seed.json`).
 * Seed dosyası her ortamda vardır ve boş olamaz → nöbet vakuma DÜŞEMEZ.
 * Canlı DB kontrolü ayrı ve İKİNCİL bir testtir; boş DB'de atlanır ama
 * ATLADIĞINI SÖYLER (sessiz geçiş yok).
 *
 * ═══ 🔴 KAPSAM SINIRI DÜZELTİLDİ (aynı gün, ikinci ölçüm) ════════════════
 * Bu başlık ilk yazımında şöyle diyordu: *"`PackDefinition`-only ürünler
 * kapsam DIŞIDIR — fiyatları `resolvePurchasePriceUsd`in ikinci dalından
 * çözülür."* Gerekçe FİYAT için doğruydu ama SATILABİLİRLİK için YANLIŞTI:
 *
 *   `storefront-guard` **C1.2** → `packDefinition.findMany({ active: true })`
 *   ve her aktif paket için `productByAppleId.has(...)` ŞART KOŞUYOR.
 *
 * Yani `genesis_founder` (4,99 $ · 5.000 Gold + FIRE_MASTER + 5 scroll ·
 * 72 saatlik dürüst pencere) `active=true` yapıldığı ANDA kalkan onu
 * ÖLÜ_BUTON ilan edip bloklardı — StoreProduct satırı olmadığı için. Paket
 * "karanlık" değil, **YAPISAL OLARAK AKTİVE EDİLEMEZ** durumdaydı ve bunu
 * hiçbir kalem ölçmemişti (kayıtlı engeli — ad çarpışması — çözülmüştü).
 *
 * DOĞRU SINIR: bir gün satılabilecek her paketin ürün satırı SEED'DE olur;
 * karanlığı `status` belirler, **altyapı eksiği belirlemez**. Genesis seed'e
 * `status: INACTIVE` ile girdi ve iki test o sınırı çiviliyor.
 *
 * ⚠ Fixture'lar katalog DEĞİLDİR: canlı-DB testi yalnız `com.cryptohighway.*`
 * bakar. Gerektiği ölçüldü — `spend-velocity-clears` süiti `com.test.sv.*`
 * adında AKTİF ürünler sızdırıyordu (o sızıntı da aynı turda kaynağında
 * kapatıldı; bir süitin çöpü başka süiti kırıyordu).
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import {
  FIYATI_READERDA_SKULAR,
  USD_BY_APPLE_PRODUCT_ID,
  catalogUsdPrice,
  seedStatusFor,
} from '../../src/features/store-product/catalog-prices.config';

interface SeedUrun {
  appleProductId: string;
  managementName?: string | null;
  productType?: string;
}

const seedYolu = path.join(__dirname, '../../src/seed/storeproduct.seed.json');
const seedUrunler: SeedUrun[] = JSON.parse(fs.readFileSync(seedYolu, 'utf-8'));

describe('katalog fiyat aynası — kapsam nöbeti (repo tabanlı)', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('seed dosyası BOŞ DEĞİL (nöbetin vakuma düşmediğinin kanıtı)', () => {
    // Bu test iki satırlık ama en önemlisi: üstteki iddiaların hepsi bu
    // listenin dolu olmasına dayanıyor. Boşalırsa nöbet susar — o yüzden
    // boşalmadığı AYRICA ölçülür.
    expect(seedUrunler.length).toBeGreaterThanOrEqual(11);
    expect(seedUrunler.every(x => typeof x.appleProductId === 'string')).toBe(true);
  });

  it('seed edilen HER ürün tek gerçek kaynakta YAZILI', () => {
    // M2 · S2-e: fiyatı Reader'da bekleyen SKU'lar (`FIYATI_READERDA_SKULAR`)
    // haritanın AÇIK istisnasıdır — sayı yok ama karar kayıtlı. Ne haritada ne
    // o kümede olan SKU yine kırmızıdır.
    const eksik = seedUrunler
      .filter(
        x => !(x.appleProductId in USD_BY_APPLE_PRODUCT_ID) && !FIYATI_READERDA_SKULAR.has(x.appleProductId),
      )
      .map(x => `${x.appleProductId} (${x.managementName ?? '-'})`);

    // Mesaj DÜZELTMEYİ de söyler: eksik SKU `catalog-prices.config.ts`e girer.
    expect(eksik).toEqual([]);
  });

  it('H2O kademeleri (KARAR 20): haritada fiyatlı, Reader kümesi BOŞ, seed satırı yine INACTIVE', () => {
    // Küme boşaldı, harita doldu — ikisinde birden olamaz. Karanlık ise fiyat
    // yokluğundan değil, seed'de AÇIKÇA yazılan status'tan gelir (ASC ürünü
    // ve `SK_IAP_H2O_ENABLED` açılana dek).
    expect(FIYATI_READERDA_SKULAR.size).toBe(0);
    for (const [sku, usd] of [
      ['com.cryptohighway.h2o_tier_1', 0.99],
      ['com.cryptohighway.h2o_tier_2', 4.99],
      ['com.cryptohighway.h2o_tier_3', 9.99],
    ] as const) {
      expect(catalogUsdPrice(sku)).toBe(usd);
      const satir = seedUrunler.find(x => x.appleProductId === sku) as { status?: string } | undefined;
      expect(satir?.status).toBe('INACTIVE');
    }
  });

  it('fiyatı READER\'DA bekleyen SKU: haritada YOK, seed\'de VAR ve INACTIVE doğar', () => {
    // İkisinde birden olamaz: fiyat gelince küme boşalır, harita dolar.
    for (const sku of FIYATI_READERDA_SKULAR) {
      expect(sku in USD_BY_APPLE_PRODUCT_ID).toBe(false);
      expect(catalogUsdPrice(sku)).toBeNull();
      expect(seedStatusFor(sku)).toBe('INACTIVE');
      const satir = seedUrunler.find(x => x.appleProductId === sku) as { status?: string } | undefined;
      expect(satir).toBeDefined();
      // Seed satırı varsayılana bırakılmaz; karanlık AÇIKÇA yazılır (Genesis emsali).
      expect(satir?.status).toBe('INACTIVE');
    }
  });

  it('haritadaki HER SKU seed tarafından yaratılır (hayalet fiyat yok)', () => {
    // Ters yön: haritada fiyatı olup seeder'ın yaratmadığı bir SKU, hiç var
    // olmayacak bir ürüne fiyat biçmek demektir — ve gelecekte biri o adı
    // gerçek sanıp üstüne iş kurar.
    const seedKumesi = new Set(seedUrunler.map(x => x.appleProductId));
    const hayalet = Object.keys(USD_BY_APPLE_PRODUCT_ID).filter(k => !seedKumesi.has(k));
    expect(hayalet).toEqual([]);
  });

  it('gelir SKU’larının HEPSİ kapsamda (regresyon çivisi, isim isim)', () => {
    // Bu liste isim isim çivileniyor çünkü kaybı ÖLÇÜLDÜ: dördü de seed'de
    // yoktu. İkisi kataloğun tek TEKRARLAYAN gelir hattı (Highway Pass),
    // biri $0,99'luk giriş paketi, biri de 4,99 $'lık Genesis.
    for (const sku of [
      'com.cryptohighway.pack.hpremium.s1',
      'com.cryptohighway.pack.hpremium.s2',
      'com.cryptohighway.pack.starter099',
      'com.cryptohighway.pack.founder',
    ]) {
      expect(seedUrunler.some(x => x.appleProductId === sku)).toBe(true);
      expect(USD_BY_APPLE_PRODUCT_ID[sku]).toBeGreaterThan(0);
    }
  });

  it('KARANLIK paketin ürün satırı da KARANLIK doğar (Genesis)', () => {
    // `seedStatusFor` fiyatı olan her ürüne ACTIVE der. Genesis'in paketi bir
    // AÇILIŞ KARARIYLA karanlık (`PackDefinition.active=false`, 72 saatlik
    // dürüst pencere) → ürün satırı da karanlık doğmalı, yoksa katalogda
    // sahipsiz bir AKTİF ürün oluşur. Seed kaydı varsayılanı BİLEREK ezer;
    // bu test o ezmeyi çiviliyor ki gelecekte biri "tutarsız" diye silmesin.
    const genesis = seedUrunler.find(
      x => x.appleProductId === 'com.cryptohighway.pack.founder',
    );
    expect(genesis).toBeDefined();
    expect((genesis as { status?: string }).status).toBe('INACTIVE');
  });

  it('CANLI DB: SATILABİLİR her paketin ürün satırı seed edilir (C1.2 ön koşulu)', async () => {
    // 🔴 SINIR DÜZELTİLDİ (2026-08-17, aynı gün). Bu dosyanın ilk hâli tersini
    // iddia ediyordu: "PackDefinition-only ürünler kapsam DIŞI". O sınır FİYAT
    // için doğruydu (`resolvePurchasePriceUsd` paketten çözer) ama
    // SATILABİLİRLİK için yanlıştı ve `genesis_founder`ı yapısal olarak
    // aktive edilemez tutuyordu: `storefront-guard` C1.2 her AKTİF paket için
    // StoreProduct satırı ŞART KOŞUYOR → `active=true` yapıldığı an ÖLÜ_BUTON.
    //
    // Doğru iddia: bir gün satılabilecek her paketin ürün satırı SEED'DE
    // olmalı. Karanlığı `status` belirler — ALTYAPI EKSİĞİ belirlemez.
    // 🔴 KAPSAM İKİZİNDEN GERİ KALMIŞTI (2026-08-23).
    //
    // Bir alttaki komşu test (*"haritadaki fiyat veritabanıyla AYNI"*) kendi
    // sorgusunu `startsWith: 'com.cryptohighway.'` ile daraltıyor ve gerekçesi
    // yazılı: *"`com.test.*` öneki bu depoda fixture konvansiyonudur"*. Bu
    // test o daraltmayı ALMAMIŞTI → başka bir süitin bıraktığı fixture
    // paketleri "seed'de YOK" diye sayıyordu.
    //
    // Somut zarar ÖLÇÜLDÜ: aynı test aynı kodla 7/7 → 6/7 → 7/7 döndü, tek
    // değişen DB'nin o anki içeriğiydi. Ve kırmızıyken deploy kapısını
    // tetikledi (*"13 > taban 11 — REGRESYONDUR"*), yani ilgisiz bir
    // fixture artığı bir sürümü durdurdu. Bir nöbet, ölçtüğü şeyden başka
    // bir şeye tepki veriyorsa nöbet değildir.
    //
    // Bu, tek yerde kapatılan kusurun ikizinde yaşamasının birebir örneği
    // ([[feedback-ikiz-ekran]]): iki komşu test, aynı dosya, farklı kapsam.
    const seedKumesi = new Set(seedUrunler.map(x => x.appleProductId));
    const packler = await prisma.packDefinition.findMany({
      where: { appleProductId: { startsWith: 'com.cryptohighway.' } },
      select: { key: true, appleProductId: true },
    });
    if (packler.length === 0) {
      // SESSİZ GEÇİŞ YOK (bu dosyanın kendi dersi).
      // eslint-disable-next-line no-console
      console.warn(
        '⚠ catalog-prices coverage: paket tarafı ATLANDI — PackDefinition 0. ' +
          'Repo tabanlı testler asıl iddiayı taşıyor (Genesis çivisi dahil).',
      );
      return;
    }
    const seedsiz = packler
      .filter(pk => !seedKumesi.has(pk.appleProductId))
      .map(pk => `${pk.key} → ${pk.appleProductId} seed'de YOK (aktive EDİLEMEZ)`);
    expect(seedsiz).toEqual([]);
  }, 30000);

  it('CANLI DB: haritadaki fiyat veritabanıyla AYNI — atlarsa SÖYLER', async () => {
    // KAPSAM: yalnız GERÇEK katalog (`com.cryptohighway.*`). `com.test.*`
    // öneki bu depoda fixture konvansiyonudur ve nöbetin iddiası fixture'lar
    // hakkında DEĞİL. Bu filtre bir gevşetme değil, iddianın doğru sınırı —
    // ve gerektiği ÖLÇÜLDÜ: `spend-velocity-clears` süiti `com.test.sv.*`
    // adında AKTİF ürünler bırakıyordu (o sızıntı da aynı turda kapatıldı,
    // ama fixture'ların katalog sayılmaması KALICI kural).
    const aktif = await prisma.storeProduct.findMany({
      where: { status: 'ACTIVE', appleProductId: { startsWith: 'com.cryptohighway.' } },
      select: { appleProductId: true, defaultPrice: true, defaultPriceCurrency: true },
    });
    if (aktif.length === 0) {
      // SESSİZ GEÇİŞ YOK: atlandığını yazar. (İlk sürümün kusuru tam buydu —
      // atlıyor ama söylemiyordu, ve testin tamamı vakuma düşüyordu.)
      // eslint-disable-next-line no-console
      console.warn(
        '⚠ catalog-prices coverage: DB tarafı ATLANDI — aktif StoreProduct 0. ' +
          'Repo tabanlı üç test yine de koştu ve asıl iddiayı onlar taşıyor.',
      );
      return;
    }
    const kayan: string[] = [];
    for (const sp of aktif) {
      const beklenen = USD_BY_APPLE_PRODUCT_ID[sp.appleProductId];
      if (beklenen === undefined) {
        kayan.push(`${sp.appleProductId}: haritada YOK`);
      } else if (sp.defaultPriceCurrency !== 'USD') {
        kayan.push(`${sp.appleProductId}: para birimi ${sp.defaultPriceCurrency} (USD olmalı)`);
      } else if (Math.abs(sp.defaultPrice - beklenen) > 0.005) {
        // Kolon `Float` (şema borcu, config'de yazılı) → sent hassasiyeti.
        kayan.push(`${sp.appleProductId}: db=${sp.defaultPrice} ≠ harita=${beklenen}`);
      }
    }
    expect(kayan).toEqual([]);
  }, 30000);
});
