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
  // ✅ 2026-08-22: LİSTE BOŞALDI. `ULTIMATE_MASTER` Reader kararıyla İŞLENDİ
  // ("işlensin, gösterimden kalkmasın") ⇒ artık ölü stat yok.
  //
  // 🪞 VE BU NÖBET TAM TASARLANDIĞI GİBİ ÇALIŞTI: karar uygulandığı an
  // "BİLİNEN İSTİSNA HÂLÂ ÖLÜ" testi KIRILDI ve listeyi güncellemeye zorladı.
  // Sessizce bayatlamadı — dondurulmuş borcun çözülüşü de ölçüldü.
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

  it('İSTİSNA LİSTESİ BOŞ — dondurulmuş borç çözüldü', () => {
    // Liste doluyken bu test "kusur hâlâ sürüyor"u çivilerdi ve karar
    // uygulandığında KIRILIRDI (ve kırıldı). Artık boş: yeni bir istisna
    // eklenirse o da GEREKÇESİYLE eklenmek zorunda.
    expect(Object.keys(BILINEN_OLU_STATLAR)).toHaveLength(0);
  });

  it('🔴 `ULTIMATE_MASTER` GERÇEKTEN İŞLENİYOR — stat artık ölü değil', () => {
    expect(servisIsabetleri('ULTIMATE_MASTER').length).toBeGreaterThan(0);
    // Ve bonus YÜZDE olarak okunuyor (düz çarpan değil): ölçek gerekçesi
    // kaynakta yazılı ve `goldBonusPercent` adı bunu taşıyor. KARAR 66:
    // yüzde GOLD'a uygulanır, sanal $ ödemesi HAM kalır (nöbet
    // `tests/lfa/ultimate-gold-bonusu.test.ts`).
    expect(lfa).toMatch(/goldBonusPercent\s*\+=\s*stats\.usdMultiplier/);
    expect(lfa).toMatch(/hamOdul\.mul\(effects\.goldBonusPercent\)\.div\(100\)\.mul\(ULTIMATE_GOLD_ORAN\)\.floor\(\)/);
    expect(lfa).not.toMatch(/p1xBonusPercent/);
  });

  it('🔴 ÖLÇEK GEREKÇESİ KAYNAKTA DURUYOR — "neden yüzde" bir daha sorulmasın', () => {
    // Mühür artık "stat ölü" demiyor (çözüldü); ÖLÇEK KARARINI taşıyor.
    // Bu iki kaynak da gerekçeyi yazmalı: blueprint (tanım) ve servis
    // (uygulama). Biri silinirse karar yeniden litigasyona açılır.
    const ham = fs.readFileSync(BLUEPRINT, 'utf-8');
    expect(ham).toMatch(/ARTIK İŞLENİYOR/);
    // ⚠ Desen SATIR KIRILMASINA dayanıklı olmalı: yorumlar 80 sütunda
    // sarılıyor ve düz bir cümle deseni sessizce kaçar.
    expect(ham.replace(/\s*\n\s*\/\/\s*/g, ' ')).toMatch(/çarpanın tabanı 1 olmalıdır/);

    const servis = fs.readFileSync(LFA_SERVICE, 'utf-8');
    expect(servis).toMatch(/YÜZDE BONUSU/);
    expect(servis).toMatch(/VETO hakkı saklıdır/);
  });
});
