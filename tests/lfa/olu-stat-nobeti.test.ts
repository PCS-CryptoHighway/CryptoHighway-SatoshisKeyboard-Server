/**
 * ÖLÜ STAT NÖBETİ — gösterilen her stat İŞLENİYOR olmalı (2026-08-22)
 *
 * ═══ BULGU ═══════════════════════════════════════════════════════════════
 * `ITEM_BLUEPRINTS.ULTIMATE_MASTER.baseStats.usdMultiplier` istemciye
 * gidiyor ve iOS onu *"P1X Multiplier"* diye basıyor (paragon 1000'de
 * ekranda **1020×**). Ama `lfa.service.ts#applyItemEffect` o item için
 * HİÇBİR DAL taşımıyor: badge yolu `applyItemEffect(effects,
 * badge.selectedPassive, badge.paragon)` diye çağırıyor, fonksiyon sessizce
 * hiçbir şey yapmadan dönüyor. Ölçüldü: `lfa.service.ts`te
 * `ULTIMATE_MASTER` isabeti **0**.
 *
 * ⚠ ULTIMATE_MASTER, $44.99'luk Ultimate aboneliğin verdiği masterlardan
 * biri — kataloğun EN PAHALI ürününün gösterdiği stat işlevsiz.
 *
 * ═══ NEDEN DÜZELTİLMEDİ, NÖBET KONDU ═════════════════════════════════════
 * Statı İŞLEMEK bir LFA mekaniği değişikliğidir ve mekanikler DONUK;
 * statı GİZLEMEK oyuncunun satın aldığı şeyin görünür parçasını kaldırmaktır.
 * İkisi de Reader'ın kararı (§4.10.A soru 2) ve READER_RUNBOOK §4i'de.
 *
 * Bu nöbet mevcut durumu DONDURUR: bilinen tek istisna belgelidir, YENİ bir
 * ölü stat doğarsa kırılır. "Dondurulmuş borç" deseni — borç görünmez
 * kalmaz, ama büyümesi de engellenir.
 */
import fs from 'fs';
import path from 'path';

const BLUEPRINT = path.join(process.cwd(), 'src/features/items/item.blueprint.ts');
const LFA_SERVICE = path.join(process.cwd(), 'src/features/lfa/lfa.service.ts');
const FEATURES = path.join(process.cwd(), 'src/features');

/**
 * ⚠ KURALIN İLK HÂLİ ÇOK GENİŞTİ ve HAM SAYI YANILTTI (kayda geçer):
 * *"blueprint'teki her item LFA'da işlenmeli"* diyordu ve ÜÇ ihlal buldu —
 * `ULTIMATE_MASTER` · `REFINE_MASTER` · `KEYBOARD`. Sınıflandırınca ikisi
 * MEŞRU çıktı: `KEYBOARD` leverage'da (`deployment.service`), `REFINE_MASTER`
 * Forge'da (`refinement.service`) işleniyor — LFA'da işlenmemeleri DOĞRU.
 * Üç aday, bir gerçek. Doğru kural "LFA'da" değil, "BİR YERDE".
 */
function servisIsabetleri(kod: string): string[] {
  const bulunan: string[] = [];
  const yigin: string[] = [FEATURES];
  while (yigin.length) {
    const d = yigin.pop()!;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const tam = path.join(d, e.name);
      if (e.isDirectory()) {
        yigin.push(tam);
        continue;
      }
      // Sayılan yerler: gerçek İŞ dosyaları. Sayılmayanlar: config/seed/
      // blueprint/site metni — orada geçmek "işleniyor" demek değildir.
      if (!e.name.endsWith('.service.ts') && !e.name.endsWith('.worker.ts')) continue;
      const icerik = kodu_ayikla(fs.readFileSync(tam, 'utf-8'));
      if (icerik.includes(`'${kod}'`) || icerik.includes(`"${kod}"`)) {
        bulunan.push(path.relative(FEATURES, tam));
      }
    }
  }
  return bulunan;
}

/**
 * BELGELİ İSTİSNA — Reader kararı bekliyor (READER_RUNBOOK §4i).
 * Karar gelince bu liste ya boşalır (stat işlenir) ya da kalem kapanır
 * (stat gösterimden kalkar). Listeye YENİ ad eklemek bir karardır, kolaylık
 * değil — her ekleme bir gerekçe satırı ister.
 */
const BILINEN_OLU_STATLAR: Record<string, string> = {
  ULTIMATE_MASTER:
    '$44.99 Ultimate grant item\'ı; `usdMultiplier` gösteriliyor ama LFA\'da işlenmiyor. ' +
    'İşlemek = mekanik değişikliği (DONUK), gizlemek = ürün kararı ⇒ Reader.',
};

const kodu_ayikla = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
    })
    .join('\n');

describe('Ölü stat nöbeti — gösterilen stat işleniyor mu', () => {
  const blueprint = kodu_ayikla(fs.readFileSync(BLUEPRINT, 'utf-8'));
  const lfa = kodu_ayikla(fs.readFileSync(LFA_SERVICE, 'utf-8'));

  it('🔴 VAKUM KORUMASI: iki dosya da okundu ve ayıklayıcı çalışıyor', () => {
    expect(blueprint.length).toBeGreaterThan(500);
    expect(lfa.length).toBeGreaterThan(3000);
    expect(kodu_ayikla("// ULTIMATE_MASTER").trim()).toBe('');
    // Konu gerçekten burada mı:
    expect(blueprint).toContain('ITEM_BLUEPRINTS');
    expect(lfa).toContain('applyItemEffect');
  });

  it('🔴 BLUEPRINT\'TEKİ HER ITEM BİR SERVİSTE İŞLENİYOR (bilinen istisnalar hariç)', () => {
    // Blueprint anahtarlarını KODDAN türet — elle liste sessizce küçülür.
    const kodlar = [...blueprint.matchAll(/^\s{2}([A-Z][A-Z0-9_]+):\s*\{/gm)].map(m => m[1]);

    // 🔴 VAKUM: hiç item bulunmadıysa bu test her şeyi geçirirdi.
    expect(kodlar.length).toBeGreaterThanOrEqual(4);
    expect(kodlar).toContain('ULTIMATE_MASTER');

    // 🔴 VAKUM: tarayıcı gerçekten servis dosyası okuyor mu — bilinen bir
    // POZİTİF (KEYBOARD → deployment.service) bulunmalı.
    expect(servisIsabetleri('KEYBOARD').length).toBeGreaterThan(0);

    const olu = kodlar.filter(k => servisIsabetleri(k).length === 0);
    const beklenmeyen = olu.filter(k => !(k in BILINEN_OLU_STATLAR));

    expect(
      beklenmeyen.length === 0
        ? 'olu=yok'
        : `olu=${beklenmeyen.join(',')} — bu item(lar)ın statı ekranda gösteriliyor ama ` +
          `applyItemEffect'te dalı YOK. Ya işlenmeli ya gösterimden kalkmalı.`,
    ).toBe('olu=yok');
  });

  it('🔴 BİLİNEN İSTİSNA HÂLÂ ÖLÜ — karar gelince bu test DEĞİŞMELİ', () => {
    // Bu test bilerek "kusurun sürdüğünü" çiviler. Reader kararı uygulanınca
    // KIRILIR ve o an listeyi güncellemeye zorlar — sessizce bayatlamaz.
    for (const kod of Object.keys(BILINEN_OLU_STATLAR)) {
      const yerler = servisIsabetleri(kod);
      expect(`${kod}:servis=${yerler.length}`).toBe(`${kod}:servis=0`);
    }
  });

  it('🔴 MÜHÜR KAYNAKTA DURUYOR — bulgu yeniden keşfedilmek zorunda kalmasın', () => {
    const ham = fs.readFileSync(BLUEPRINT, 'utf-8');
    expect(ham).toMatch(/usdMultiplier` OYUNDA HİÇBİR HESABA GİRMİYOR/);
    expect(ham).toMatch(/READER_RUNBOOK §4i/);
  });
});
