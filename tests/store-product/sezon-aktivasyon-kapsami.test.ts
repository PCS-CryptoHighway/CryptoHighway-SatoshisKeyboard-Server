/**
 * SEZON AKTİVASYON KAPSAMI — "her sezon YENİ SKU" ritminin nöbeti (2026-08-23)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Highway Pass, kataloğun **tek tekrarlayan gelir hattı**. Her yeni sezon
 * dört ayrı yerde bir satır ister:
 *
 *   1. `packdefinition.seed.json`      → paket doğar
 *   2. `storeproduct.seed.json`        → satılabilir ürün satırı doğar
 *   3. `catalog-prices.config.ts`      → geliri USD olarak ÖLÇÜLEBİLİR olur
 *   4. `scripts/activate-t0-packs.ts`  → tek komutla açılabilir olur
 *
 * Dördü de "unutulunca hiçbir şey bağırmayan" satırlar. Ve tarihçe bunu
 * üç kez doğruladı:
 *   · Sezon 1 → ASC ürünü hiç yaratılmadı: **61 ilerleme, 0 premium satış**
 *   · Sezon 2 → `PackDefinition` yoktu; devir gecesine 6 gün kala yakalandı
 *   · Sezon 3 → (3) ve (4) atlandı: ürün ASC'de READY_TO_SUBMIT oldu ama
 *     fiyat haritasında YOKTU (satılsa geliri **0 USD** ölçülürdü) ve
 *     aktivasyon listesinde YOKTU (tek komut onu görmezdi)
 *
 * Her seferinde çözüm "bir dahakine hatırla" oldu ve her seferinde
 * hatırlanmadı. **Hatırlamak bir mekanizma değildir.** Bu dosya o dört
 * satırı birbirine bağlar: biri eksikse süit kırılır.
 *
 * ⚠ KAPSAM: yalnız `<code>__premium_pass` desenli paketler. Genesis gibi
 * karar-kapılı paketler BİLEREK dışarıda — onların karanlığı bir eksiklik
 * değil, `active` bayrağıyla verilmiş bir karardır.
 */
import fs from 'fs';
import path from 'path';
import { USD_BY_APPLE_PRODUCT_ID } from '../../src/features/store-product/catalog-prices.config';

type PackSeed = { key: string; appleProductId?: string | null; active?: boolean };
type UrunSeed = { appleProductId: string };

const kok = path.join(__dirname, '../..');
const packler: PackSeed[] = JSON.parse(
  fs.readFileSync(path.join(kok, 'src/seed/packdefinition.seed.json'), 'utf-8'),
);
const urunler: UrunSeed[] = JSON.parse(
  fs.readFileSync(path.join(kok, 'src/seed/storeproduct.seed.json'), 'utf-8'),
);
const aktivasyonKaynak = fs.readFileSync(
  path.join(kok, 'scripts/activate-t0-packs.ts'),
  'utf-8',
);

/** Sezon premium paketleri — desenden türetilir, elle listelenmez. */
const sezonPaketleri = packler.filter(p => /__premium_pass$/.test(p.key));

describe('sezon aktivasyon kapsamı — her sezon YENİ SKU ritmi', () => {
  it('🔴 VAKUM: sezon paketi kümesi BOŞ DEĞİL', () => {
    // Bu dosyanın her iddiası `sezonPaketleri` üzerinde dönüyor. Küme boş
    // olursa `every`/`for` sessizce geçer ve nöbet HİÇBİR ŞEY denetlemeden
    // yeşil yanar — bu deponun en pahalı kusur sınıfı ([[feedback-vakum-basari]]).
    expect(sezonPaketleri.length).toBeGreaterThanOrEqual(3);
    expect(urunler.length).toBeGreaterThan(0);
    expect(Object.keys(USD_BY_APPLE_PRODUCT_ID).length).toBeGreaterThan(0);
    expect(aktivasyonKaynak).toContain('TARGET_KEYS');
  });

  it('her sezon paketinin bir Apple ürün kimliği VAR', () => {
    const kimliksiz = sezonPaketleri.filter(p => !p.appleProductId);
    expect(kimliksiz.map(p => p.key)).toEqual([]);
  });

  it('🔴 her sezon paketi FİYAT HARİTASINDA — yoksa geliri 0 USD ölçülür', () => {
    // Sezon 3'ün fiilen düştüğü delik. `catalogUsdPrice` null dönerse
    // satış gerçekleşir, para gelir, ve ARPPU hattı bunu göremez.
    const fiyatsiz = sezonPaketleri
      .filter(p => p.appleProductId && !(p.appleProductId in USD_BY_APPLE_PRODUCT_ID))
      .map(p => `${p.key} (${p.appleProductId})`);
    expect(fiyatsiz).toEqual([]);
  });

  it('her sezon paketinin SATILABİLİR ürün satırı tohumlanıyor', () => {
    const urunKumesi = new Set(urunler.map(u => u.appleProductId));
    const urunsuz = sezonPaketleri
      .filter(p => p.appleProductId && !urunKumesi.has(p.appleProductId))
      .map(p => p.key);
    expect(urunsuz).toEqual([]);
  });

  it('🔴 her sezon paketi AKTİVASYON LİSTESİNDE — "tek komut" iddiası gerçek mi', () => {
    // `activate-t0-packs.ts` kendi başlığında "tek komut üçünü birden
    // denetler" diyor. Bu test o CÜMLEYİ denetler: liste sezonların
    // gerisinde kalırsa iddia sessizce yanlışa döner.
    const eksik = sezonPaketleri
      .filter(p => !aktivasyonKaynak.includes(`'${p.key}'`))
      .map(p => p.key);
    expect(eksik).toEqual([]);
  });

  it('🔴 aktivasyon BİTMİŞ sezonun pass\'ini geri açmaz (ENDED kapısı)', () => {
    // Sezon 3 için koşmaya hazırlanırken ön kontrol, ENDED olan Sezon 1'in
    // pass'i için de "active=true yapılacak" dedi. O paketin kapalılığı bir
    // KARAR (`season.service.ts`: *"bitmiş sezonun paketi devirde
    // active:false yapılır"*), eksiklik değil. Açılsaydı StoreKit
    // kataloğunda satılabilir bir ürün doğar, arşiv şeridi idempotent grant
    // yüzünden hiçbir şey teslim etmezdi: oyuncu öder, hiçbir şey almaz.
    //
    // iOS'un `premiumPurchasable: !isArchived` koruması TEK KATMAN olamaz —
    // aktivasyon aletinin kendisi de bilmek zorunda.
    expect(aktivasyonKaynak).toMatch(/__premium_pass\$?\//); // desen ayrıştırılıyor
    expect(aktivasyonKaynak).toContain("seasonDefinition.findUnique");
    expect(aktivasyonKaynak).toContain("'ENDED'");
    // Ve ölçülemeyen sezon SESSİZCE geçilmez:
    expect(aktivasyonKaynak).toMatch(/ÖLÇÜLEMEDİ[\s\S]{0,200}continue/);
  });

  it('sezon paketleri KARANLIK doğar (açılış bir karardır, tohumun yan etkisi değil)', () => {
    // Bir sezon paketi seed'den `active: true` doğarsa, yeni kurulan her
    // ortam gelecekteki sezonun pass'ini bugünden satılabilir gösterir.
    // Açılış `open-season-N.ts` + `activate-t0-packs.ts` kararıdır.
    const erkenAcik = sezonPaketleri.filter(p => p.active === true).map(p => p.key);
    expect(erkenAcik).toEqual([]);
  });
});
