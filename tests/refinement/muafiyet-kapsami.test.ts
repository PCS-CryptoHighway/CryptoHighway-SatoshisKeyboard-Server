/**
 * REFINE KAPISI MUAFİYETİ — GEREK-1086 (2026-08-25)
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 * Anayasa: *"**YALNIZ** RefineMaster'ın kendisi kendi kapısından muaf olmalı."*
 *
 * Vurgu "yalnız"da. Kapının kendisi zaten var ve doğru:
 *
 *     if (targetItem.item.itemCode !== REFINE_FIRE_ITEM_CODE &&
 *         effectiveRefineMasterLevel < currentLevel) { throw … }
 *
 * Yani bu kural bir EKSİĞİ değil bir GENİŞLEMEYİ yasaklıyor. Ve genişleme bu
 * deponun kayıtlı, pahalı kusur ailesidir ([[feedback_muhur_kapsami_tiptir]]:
 * *"dosyaya genişletilen muafiyet KİMSENİN VERMEDİĞİ bir aftır"* — o turda
 * canlı bir kardeş tip sessizce muaf olmuştu).
 *
 * ═══ NEDEN GENİŞLEME TAM BURADA CAZİP ════════════════════════════════════
 * RefineMaster'ın muaf olma sebebi mantıksal bir zorunluluk: kendini yükseltmek
 * için kendinden yüksek bir kopyası gerekseydi hiç yükselemezdi (tavuk-yumurta).
 * Bu gerekçe **başka hiçbir item için geçerli değildir** — ama şekil olarak her
 * item'a uyar. `|| itemCode === 'X'` diye eklenen ikinci bir muafiyet, aynı
 * satırda, aynı gerekçe yorumunun altında, tamamen makul görünür.
 *
 * Bedeli somut: muaf item, gerekli RefineMaster seviyesi OLMADAN yükseltilir.
 * Forge ekonomisinin merdiveni (her tier bir öncekini ister) o item için düşer;
 * ve bu deponun ekonomisi tam olarak o merdivene dayanıyor.
 *
 * ═══ NEDEN KAYNAK OKUNUYOR ═══════════════════════════════════════════════
 * Ölçülen şey bir davranış değil bir KAPSAM: koşulun kaç item'ı affettiği.
 * Bunu çalışma zamanında görmek her item için ayrı bir fixture ister; kaynakta
 * ise tek bir ifadedir ve orada kesindir.
 *
 * ⚠ SINIR: bu nöbet muafiyetin GENİŞLEMEDİĞİNİ ölçer, kapının doğru çalıştığını
 * değil. Kapının kendi davranışı `refinement` süitinin işi.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');
const HEDEF = 'src/features/refinement/refinement.service.ts';

/** Yorumları düşür — kusuru ANLATAN yorum onu çözmüş sayılmasın. */
function koduAyikla(src: string): string {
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

const KOD = koduAyikla(fs.readFileSync(path.join(KOK, HEDEF), 'utf-8'));

describe('REFINE KAPISI MUAFİYETİ — GEREK-1086', () => {
  it('🔴 VAKUM: kapı ve muafiyet sabiti gerçekten bu dosyada', () => {
    // "Bakamadım" ile "temiz" aynı değildir: kapı taşınırsa aşağıdaki
    // iddiaların hepsi boşluğa bakar ve sessizce yeşil kalır.
    expect(KOD).toContain('REFINE_FIRE_ITEM_CODE');
    expect(KOD).toMatch(/REFINE_MASTER_INSUFFICIENT/);
    expect(KOD.length).toBeGreaterThan(2000);
  });

  it('🔴 MUAFİYET SABİTİ TEK BİR ITEM KODU — liste değil', () => {
    const m = KOD.match(/const\s+REFINE_FIRE_ITEM_CODE\s*=\s*([^;]+);/);
    expect(m).not.toBeNull();
    const deger = m![1].trim();
    // Dizi/küme olursa muafiyet çoğullaşır ve kapsam sessizce büyür.
    expect(deger).toMatch(/^['"][A-Z_]+['"]$/);
    expect(deger).toContain('REFINE_MASTER');
  });

  it('🔴 MUAFİYET KOŞULU GENİŞLETİLMEMİŞ — ikinci bir item affedilmiyor', () => {
    // Kapıyı taşıyan koşul: `itemCode !== REFINE_FIRE_ITEM_CODE && …`
    const i = KOD.indexOf('REFINE_MASTER_INSUFFICIENT');
    expect(i).toBeGreaterThan(-1);
    // Koşul, throw'dan önce gelir; geriye doğru dar bir pencere yeter.
    const pencere = KOD.slice(Math.max(0, i - 900), i);
    const kosul = pencere.match(/if\s*\(([\s\S]*?)\)\s*\{[\s\S]*$/);
    expect(kosul).not.toBeNull();
    const ifade = kosul![1];

    // Muafiyet TEK karşılaştırma olmalı: `itemCode !== REFINE_FIRE_ITEM_CODE`.
    const muafiyetler = ifade.match(/itemCode\s*(?:!==|!=|===|==)/g) || [];
    expect(muafiyetler).toHaveLength(1);

    // Ve o karşılaştırma sabite bağlı olmalı — literal item kodu YASAK:
    // literal, sabitten bağımsız yaşar ve sabit değişince sessizce ayrışır.
    expect(ifade).toMatch(/itemCode\s*!==\s*REFINE_FIRE_ITEM_CODE/);
    // 🔴 İkinci bir kaçış: `|| itemCode === 'BAŞKA'` biçiminde af.
    expect(ifade).not.toMatch(/\|\|/);
  });

  it('🔴 KOŞUL TAM İKİ TERİM — üçüncü terim, adı ne olursa olsun, bir AFTIR', () => {
    // 🔴 BU TESTİN İLK YAZIMI MUTASYONU KAÇIRDI ve sebebi öğreticidir:
    // yasak sınıfları DESENLE arıyordu (`\btier\s*(?:===|!==)` · `rarity` · …).
    // Mutasyon `rfTier !== 3` yazdı — `\btier` kelime sınırı yüzünden eşleşmedi
    // ve genişleme SESSİZCE geçti. Yasaklı isim listesi yazmak, tam da bu
    // oturumda iki kez yanılan yöntemin ta kendisi ([[feedback_hatirlamak_mekanizma_degil]]:
    // kapsamı ELLE YAZMA, DESENDEN türet).
    //
    // ⇒ Ad aramayı bırak, ŞEKLİ ölç: kapı koşulu tam olarak İKİ şey sorar —
    //   (1) hedef RefineMaster'ın kendisi mi   (2) seviye yetiyor mu
    //   Üçüncü bir terim, adı ne olursa olsun, birilerini affediyordur.
    const i = KOD.indexOf('REFINE_MASTER_INSUFFICIENT');
    const pencere = KOD.slice(Math.max(0, i - 900), i);
    const kosul = pencere.match(/if\s*\(([\s\S]*?)\)\s*\{[\s\S]*$/);
    expect(kosul).not.toBeNull();
    const ifade = kosul![1];

    // `&&` ve `||` ile ayrılan terim sayısı. İki terim ⇒ tek `&&`, sıfır `||`.
    const terimler = ifade.split(/&&|\|\|/).map(t => t.trim()).filter(Boolean);
    expect(terimler).toHaveLength(2);

    // Ve terimlerin KİMLİĞİ de sabit: biri muafiyet, öbürü seviye eşiği.
    expect(terimler.some(t => /itemCode\s*!==\s*REFINE_FIRE_ITEM_CODE/.test(t))).toBe(true);
    expect(terimler.some(t => /RefineMasterLevel\s*<\s*currentLevel/.test(t))).toBe(true);
  });
});
