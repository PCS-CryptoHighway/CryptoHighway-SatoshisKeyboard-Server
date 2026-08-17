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
 * ═══ KAPSAM SINIRI (bilerek) ═════════════════════════════════════════════
 * Harita `StoreProduct` fiyat kaynağıdır. `PackDefinition`-only ürünler
 * (bugün `com.cryptohighway.pack.founder`) kapsam DIŞIDIR: fiyatları
 * `resolvePurchasePriceUsd`in ikinci dalından çözülür. Onları haritaya
 * eklemek, seeder'a olmayan bir ürün satırı yaratma emri olurdu.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { USD_BY_APPLE_PRODUCT_ID } from '../../src/features/store-product/catalog-prices.config';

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
    const eksik = seedUrunler
      .filter(x => !(x.appleProductId in USD_BY_APPLE_PRODUCT_ID))
      .map(x => `${x.appleProductId} (${x.managementName ?? '-'})`);

    // Mesaj DÜZELTMEYİ de söyler: eksik SKU `catalog-prices.config.ts`e girer.
    expect(eksik).toEqual([]);
  });

  it('haritadaki HER SKU seed tarafından yaratılır (hayalet fiyat yok)', () => {
    // Ters yön: haritada fiyatı olup seeder'ın yaratmadığı bir SKU, hiç var
    // olmayacak bir ürüne fiyat biçmek demektir — ve gelecekte biri o adı
    // gerçek sanıp üstüne iş kurar.
    const seedKumesi = new Set(seedUrunler.map(x => x.appleProductId));
    const hayalet = Object.keys(USD_BY_APPLE_PRODUCT_ID).filter(k => !seedKumesi.has(k));
    expect(hayalet).toEqual([]);
  });

  it('gelir hattının İKİ Highway Pass ürünü de kapsamda (regresyon çivisi)', () => {
    // Bu satır isim isim çivileniyor çünkü kaybı ÖLÇÜLDÜ: ikisi de seed'de
    // yoktu ve kataloğun tek tekrarlanan gelir hattı buydu.
    for (const sku of [
      'com.cryptohighway.pack.hpremium.s1',
      'com.cryptohighway.pack.hpremium.s2',
      'com.cryptohighway.pack.starter099',
    ]) {
      expect(seedUrunler.some(x => x.appleProductId === sku)).toBe(true);
      expect(USD_BY_APPLE_PRODUCT_ID[sku]).toBeGreaterThan(0);
    }
  });

  it('CANLI DB: haritadaki fiyat veritabanıyla AYNI — atlarsa SÖYLER', async () => {
    const aktif = await prisma.storeProduct.findMany({
      where: { status: 'ACTIVE' },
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
