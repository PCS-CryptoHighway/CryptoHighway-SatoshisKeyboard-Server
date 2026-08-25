/**
 * CANLI SATIŞ KANITI NÖBETİ — GEREK-0880 **≡ GEREK-1134** (2026-08-23 · 2026-08-25)
 *
 * ═══ 🔬 ANAYASANIN KENDİ KUSURU — İKİ ID, TEK KURAL ═══════════════════════
 * `GEREK-0880` *"Gelir yolu ancak CANLI bir satın alma kanıtıyla kapanmış
 * sayılmalı"* ile `GEREK-1134` *"Gelir yolu ancak CANLI satın alma kanıtıyla
 * kapatılabilir"* **AYNI KURALDIR**, iki kez yazılmış. 3.691 kalemlik bir
 * korpusta tekrar, kalemler tek tek okunmadan görülmez — ve iki kayıt ayrı
 * ayrı bayatlar: bu nöbet 0880'i çiviliyordu, 1134 aynı gün "kapısız"
 * sayılmaya devam ediyordu.
 *
 * ⇒ Bu başlık ikisini birden taşır. Kural silinmez ([[feedback_transform_dont_delete]]);
 *   ikizlik BURADA ilan edilir ki bir sonraki tur ikinci id'yi yeniden kovalamasın.
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `anayasa.json` GEREK-0880: *"Gelir yolu ancak CANLI bir satın alma
 * kanıtıyla kapanmış sayılmalı."* İhlali: *"'Gelir hattı açık' denir ama tek
 * kuruş gelmez; sessiz sıfır ikinci kez yaşanır."*
 *
 * 🔴 KURAL ÖLÇÜLEMEZ DURUMDAYDI. Üç sağlayıcı adaptörü de canlılığı ZATEN
 * hesaplıyordu ve arayüzde alan VARDI:
 *   apple  → `isTest: transactionInfo.environment === Environment.SANDBOX`
 *   google → `isTest: data.purchaseType === 0`
 *   mock   → `isTest: true`
 *   arayüz → `store-provider.interfaces.ts` `isTest?: boolean`
 * ...ama değer HİÇBİR YERDE OKUNMUYOR, dolayısıyla `Purchase`a
 * yazılmıyordu. Sonuç: *"9 COMPLETED satın alma"* cümlesi kurulabiliyor ama
 * kaçının GERÇEK para olduğu koddan cevaplanamıyordu.
 *
 * Bu, bu deponun en pahalı kusur sınıfının aynısı: **bir kaydın VAR OLMASI,
 * ANLAMLI olduğunu göstermez** ([[feedback-var-olmak-anlamli-degil]]) — ve
 * hesaplanıp atılan bir değer, hiç hesaplanmamış gibidir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 `Purchase.isTest` şemada VAR ve NULLABLE (geriye dönük uydurma yok).
 * 2. 🔴 Üç adaptörün ÜÇÜ de `isTest` doldurur — biri susarsa o sağlayıcının
 *      tüm satışları "bilinmiyor" olur ve F6 kapanışı ölçülemez.
 * 3. 🔴 `purchase.service` değeri adaptörden `Purchase` kaydına TAŞIR.
 *      (Zincirin kopan halkası tam buydu.)
 * 4. 🔴 Apple'ın canlılık ölçütü `Environment.SANDBOX` karşılaştırmasıdır —
 *      bir env değişkeni ya da sabit DEĞİL. `APPLE_IAP=sandbox` gibi bir
 *      ayardan okunsaydı, yayın günü ayar unutulduğunda CANLI satışlar
 *      "test" damgası yerdi.
 *
 * ⚠ KAPSAM KAYNAK KODUDUR. Gerçek bir sandbox/canlı ayrımı ancak Apple'a
 * karşı çalışan bir işlemle doğrulanır; bu nöbet zincirin KURULU olduğunu
 * söyler, "üretimde doğru çalışıyor" DEMEZ. Aşırı iddia kapıyı yalancı yapar.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');

/** Yorumları düşür — kusuru ANLATAN yorum onu ÇÖZMÜŞ sayılmasın. */
function kodu_ayikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}

const oku = (rel: string) => kodu_ayikla(fs.readFileSync(path.join(KOK, rel), 'utf-8'));

describe('CANLI SATIŞ KANITI — GEREK-0880', () => {
  it('VAKUM: yorum ayıklayıcı kodu yutmuyor, yorumu yutuyor', () => {
    expect(kodu_ayikla('const a = 1; // isTest: true')).toContain('const a = 1;');
    expect(kodu_ayikla('const a = 1; // isTest: true')).not.toContain('isTest');
  });

  it('1 — `Purchase.isTest` şemada var ve NULLABLE', () => {
    const şema = fs.readFileSync(path.join(KOK, 'prisma/schema.prisma'), 'utf-8');
    // 🔴 ÖNEK TUZAĞI — bu testin İLK yazımı buna düştü ve kırmızı yandı:
    // `indexOf('model Purchase')` şemadaki **`model PurchaseArchive`**'ı bulur
    // (aynı önek) ve alanı YANLIŞ modelde arar. Aynı tuzak alanı EKLERKEN de
    // yakalandı: `priceUsd` emsali aranırken arşiv modelinin satırı bulunmuş,
    // kolon oraya yazılmış, Prisma client `Purchase.isTest`i görmemiş ve
    // satın alma yolu 500 vermişti.
    // Çapa artık `model Purchase {` — süslü parantez öneki tekilleştirir.
    const bas = şema.indexOf('model Purchase {');
    expect(bas).toBeGreaterThan(-1);
    const purchase = şema.slice(bas);
    const gövde = purchase.slice(0, purchase.indexOf('\n}'));
    expect(gövde).toMatch(/\bisTest\s+Boolean\?/);
    // 🔴 DEFAULT YASAK: `@default(false)` mevcut satırlara "hepsi canlıydı"
    // iddiası yazardı — sandbox/canlı ayrımı o kayıtlarda gerçekten KAYIP.
    expect(gövde).not.toMatch(/isTest\s+Boolean\?\s*@default/);
  });

  it('2 — ÜÇ adaptörün üçü de `isTest` doldurur', () => {
    for (const rel of [
      'src/features/store-provider/apple.adapter.ts',
      'src/features/store-provider/google.adapter.ts',
      'src/features/store-provider/mock.adapter.ts',
    ]) {
      expect(oku(rel)).toMatch(/\bisTest\s*:/);
    }
    // Arayüz alanı da durmalı; kalkarsa üçü de sessizce tip hatası vermeden
    // düşer (opsiyonel alan).
    expect(oku('src/features/store-provider/store-provider.interfaces.ts'))
      .toMatch(/\bisTest\?\s*:\s*boolean/);
  });

  it('3 — `purchase.service` değeri adaptörden KAYDA taşır (kopan halka)', () => {
    const svc = oku('src/features/purchase/purchase.service.ts');
    // Tip alanı
    expect(svc).toMatch(/isTest\?\s*:\s*boolean\s*\|\s*null/);
    // Ve FİİLEN taşınıyor: doğrulama sonucundan okunup veriye konuyor.
    expect(svc).toMatch(/isTest\s*:\s*validationResult\.isTest/);
  });

  it('4 — Apple canlılığı ENV DEĞİL, imzalı `Environment.SANDBOX` ile ölçer', () => {
    const apple = oku('src/features/store-provider/apple.adapter.ts');
    const m = apple.match(/isTest\s*:\s*([^,\n]+)/);
    expect(m).not.toBeNull();
    const ifade = m![1];
    // Doğru ölçüt: Apple'ın İMZALI payload'undaki environment.
    expect(ifade).toMatch(/Environment\.SANDBOX/);
    // 🔴 Yanlış ölçüt: bir env değişkeni. Yayın günü `APPLE_IAP` unutulursa
    // CANLI satışlar "test" damgası yer ve F6 kapanışı yanlış ölçülür.
    expect(ifade).not.toMatch(/process\.env/);
  });

  it('5 — VAKUM: `isTest` zinciri gerçekten ARANIYOR (desen körlüğü)', () => {
    // Bu testin kendisi bir kanarya: yukarıdaki dört testin dayandığı
    // `isTest` sözcüğü depodan tamamen kalkarsa hepsi birden kırılır ve
    // sebebi görünür olur. Sessizce "0 eşleşme → yeşil" olmasın diye
    // sayı burada AÇIKÇA ölçülüyor.
    const kaynaklar = [
      'src/features/store-provider/apple.adapter.ts',
      'src/features/store-provider/google.adapter.ts',
      'src/features/store-provider/mock.adapter.ts',
      'src/features/store-provider/store-provider.interfaces.ts',
      'src/features/purchase/purchase.service.ts',
    ];
    const toplam = kaynaklar.reduce(
      (n, rel) => n + (oku(rel).match(/\bisTest\b/g) || []).length,
      0,
    );
    expect(toplam).toBeGreaterThanOrEqual(6);
  });
});
