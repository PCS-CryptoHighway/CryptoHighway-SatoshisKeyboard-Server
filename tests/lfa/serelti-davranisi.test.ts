import { readFileSync } from 'fs';
import { resolve } from 'path';
import { LFAWaterfallService } from '../../src/features/lfa/lfa.waterfall';
import { LFA_CONFIG } from '../../src/features/lfa/lfa.config';

/**
 * 🔴 DROP ŞELALESİNİN DAVRANIŞI — LFA-LOCKED (0.11 · PK-doktrin-04 · 2026-09-07).
 *
 * ═══ ÖLÇÜLEN AÇIK ════════════════════════════════════════════════════════
 * `lfa-freeze.test.ts` (08-22) yedi sabit grubunu ADIYLA ve DEĞERİYLE çiviliyor
 * — `BASE_DROP_RATES` dahil. Ama şelalenin KENDİSİ hiç koşmuyordu:
 *
 *   `LFAWaterfallService.calculateDrop` tüm depoda TEK bir testte geçiyor,
 *   o da `jest.fn().mockReturnValue('Common')` — yani MOCK.
 *
 * ⇒ Sabitler donuktu, **algoritma değildi.** Formül (`base × combo × 0.0001
 * + base`), %100 tavanı, 10^12 combo tavanı ve KÜMÜLATİF SIRA sessizce
 * değişebilirdi: kimse kırmızı görmezdi ve her oyuncunun düşüş oranı kayardı.
 * Bu yalnız bir mekanik değil bir **PARA ETİĞİ** yüzeyi: oranlar sahte
 * kıtlık/loot-box yasağının dayandığı sayılardır.
 *
 * ⚠ BU DOSYA MEKANİĞİ DEĞİŞTİRMEZ. LFA DONUK; burada yalnız bugünkü davranış
 * ÖLÇÜLÜP ÇİVİLENİYOR. Bir mutasyon bu testleri kırıyorsa mekanik değişmiş
 * demektir — kararı SKILL/Reader verir, sessizce olmaz.
 *
 * ═══ RNG NASIL SABİTLENİR ════════════════════════════════════════════════
 * `calculateDrop` içinde `Math.random() * 100` var. Testte `Math.random`
 * belirli bir değere sabitlenir ⇒ hangi tier'in kazandığı DETERMİNİSTİK olur
 * ve eşiklerin tam yeri ölçülebilir. (Rastgelelik kaldırılmıyor; ölçüm için
 * tek bir noktadan bakılıyor.)
 */

const KOK = resolve(__dirname, '../..');
const B = LFA_CONFIG.BASE_DROP_RATES;

/**
 * ⚠ NİYE BEKLENTİLER CONFIG'DEN TÜRETİLİYOR (ve bu bir eksik DEĞİL).
 *
 * Mutasyon bataryasında ML7 (`Primal: 0.00009 → 0.0009`) bu dosyada YEŞİL
 * kaldı — çünkü beklenti de aynı sabitten okunuyor. Sıfırıncı soru soruldu:
 * kural HİÇ yok mu, yoksa BAŞKA YERDE mi? Ölçüldü: iki nöbet birlikte
 * koşturulunca aynı mutasyon **KIRMIZI** (`lfa-freeze.test.ts` beş taban
 * oranın DEĞERİNİ çiviliyor, 08-22).
 *
 * ⇒ İş bölümü bilinçlidir: **sabitleri `lfa-freeze` dondurur, ALGORİTMAYI bu
 * dosya dondurur.** Buraya sayıları kopyalamak kuralı İKİ YERE yazmak olurdu
 * ve bu deponun kayıtlı dersine göre ikizlerden biri er geç sessizce kayar
 * ([[feedback_mutasyon_yesil_kalirsa]] · [[feedback_hatirlamak_mekanizma_degil]]).
 */

/** Bugünkü formül — testin BEKLENTİSİ, koddan kopyalanmadı, spec'ten yazıldı. */
const beklenenOran = (base: number, combo: number): number =>
  Math.min(base * combo * 0.0001 + base, 100);

/** `Math.random`i sabitleyip tek bir çekiliş yapar. */
const cekilis = (roll0to100: number, combo: string): string => {
  const eski = Math.random;
  // roll = Math.random() * 100  ⇒  Math.random() = roll / 100
  Math.random = () => roll0to100 / 100;
  try {
    return LFAWaterfallService.calculateDrop(combo);
  } finally {
    Math.random = eski;
  }
};

describe('0.11 — drop şelalesinin DAVRANIŞI çivili (LFA DONUK)', () => {
  it('🔴 VAKUM: taban oranlar gerçekten dolu ve sıfır değil', () => {
    // Tüm oranlar 0 olsaydı her çekiliş "None" döner ve aşağıdaki
    // "şu tier kazanır" iddiaları anlamsızlaşırdı ([[feedback_vakum_basari]]).
    for (const [ad, oran] of Object.entries(B)) {
      expect(typeof oran).toBe('number');
      expect(oran).toBeGreaterThan(0);
      expect(ad.length).toBeGreaterThan(0);
    }
    expect(Object.keys(B)).toEqual(['Primal', 'Ancient', 'Paragon', 'Normal', 'Basic']);
  });

  it('🔴 COMBO 0 — kümülatif eşikler TAM taban oranlarda', () => {
    // Sıra: Primal → Ancient → Paragon → Normal → Basic → None.
    // Her eşiğin hemen ALTINDA o tier, hemen ÜSTÜNDE bir sonraki kazanır.
    const p = B.Primal;
    const a = p + B.Ancient;
    const pa = a + B.Paragon;
    const n = pa + B.Normal;
    const b = n + B.Basic;

    expect(cekilis(0, '0')).toBe('Primal');
    expect(cekilis(p * 0.999, '0')).toBe('Primal');
    expect(cekilis(p * 1.001, '0')).toBe('Ancient');
    expect(cekilis(a * 1.001, '0')).toBe('Paragon');
    expect(cekilis(pa * 1.001, '0')).toBe('Normal');
    expect(cekilis(n * 1.001, '0')).toBe('Basic');
    expect(cekilis(b * 1.001, '0')).toBe('None');
  });

  it('🔴 FORMÜL — bonus `base × combo × 0.0001 + base` (çarpan, additive değil)', () => {
    // 1.000 combo → çarpan 1.1 (dosyanın kendi tablosu). Primal penceresi
    // tam olarak o kadar genişlemeli: eşik ölçülerek DOĞRULANIR.
    const combo = 1_000;
    const beklenenPrimal = beklenenOran(B.Primal, combo);
    expect(beklenenPrimal).toBeCloseTo(B.Primal * 1.1, 12);

    // Pencerenin İÇİ Primal, DIŞI Ancient olmalı — yani eşik gerçekten burada.
    expect(cekilis(beklenenPrimal * 0.999, String(combo))).toBe('Primal');
    expect(cekilis(beklenenPrimal * 1.001, String(combo))).toBe('Ancient');

    // Ve bonus ADDITIVE olsaydı (base + combo*0.0001) pencere ÇOK daha geniş
    // olurdu; o hâlde yukarıdaki ikinci satır Primal dönerdi.
    const additiveOlsaydi = B.Primal + combo * 0.0001;
    expect(additiveOlsaydi).toBeGreaterThan(beklenenPrimal * 100);
  });

  it('🔴 COMBO TAVANI 10^12 — üstü oranı ARTIRMAZ', () => {
    const tavan = 1_000_000_000_000;
    const esikTavanda = beklenenOran(B.Primal, tavan);

    // Tavanın çok üstünde bir combo aynı pencereyi vermeli.
    const cokBuyuk = '999999999999999999999999';
    expect(cekilis(esikTavanda * 0.999, cokBuyuk)).toBe('Primal');
    expect(cekilis(esikTavanda * 1.001, cokBuyuk)).toBe('Ancient');
  });

  /**
   * ⚠ BU İDDİA BİR KEZ YANLIŞ YAZILDI VE KOD HAKLIYDI. İlk hâli devasa
   * comboda `roll = 100.0001` çekip "None" bekliyordu; kod "Ancient" döndü.
   * Sebep bendeydi: `Math.random() * 100` **hiçbir zaman 100e ulaşmaz**, yani
   * imkânsız bir girdiyi sınıyordum. Ayrıca tavan TIER BAŞINA uygulanıyor,
   * kümülatif toplama değil — devasa comboda Primal tek başına %100 olur ve
   * ulaşılabilir HER çekiliş Primal döner. Doğru olan davranış budur ve
   * iddia ona çekildi ([[feedback_nobet_sadakati]]: nöbet, gerçek oyuncunun
   * karşılaşmadığı bir hâli ölçüyorsa kanıt değildir).
   */
  it('🔴 %100 TAVANI — tier başına uygulanır ve ulaşılabilir uzayı doldurur', () => {
    // (a) Formül tavanı: tek bir tier 100ü aşamaz.
    expect(beklenenOran(B.Basic, 1_000_000_000_000)).toBe(100);
    expect(beklenenOran(B.Primal, 1_000_000_000_000)).toBe(100);

    // (b) Davranış: devasa comboda Primal penceresi tüm ULAŞILABİLİR
    // çekiliş uzayını (0 ≤ roll < 100) kaplar.
    expect(cekilis(0, '999999999999')).toBe('Primal');
    expect(cekilis(99.9999, '999999999999')).toBe('Primal');

    // (c) Ve tavan olmasaydı bu sayı 100ün çok üstüne çıkardı — tavanın
    // gerçekten bir şey yaptığının kanıtı.
    expect(B.Basic * 1_000_000_000_000 * 0.0001 + B.Basic).toBeGreaterThan(100);
  });

  it('🔴 PRIMAL ENGELLENEMEZ — Basic %100 olsa bile ilk taranan Primal', () => {
    // Spec cümlesi: *"Combo Basic %100 olsa bile Primal ENGEL DEĞİL"*.
    // Sıra bozulup Basic öne alınırsa bu iddia düşer.
    expect(cekilis(0, '999999999999')).toBe('Primal');
  });

  it('🔴 ANTİ-HİLE EŞİĞİNİN DEĞERİ çivili (adı değil, DEĞERİ)', () => {
    // `anti-cheat-adaleti` 35 ve 4ü çiviliyor; jitter eşiği hiçbir testte
    // DEĞERİYLE geçmiyordu — yani 8 sessizce 80 olabilirdi ve "insan-dışı
    // düzenlilik" kapısı pratikte kapanırdı. AD SINAMAK DEĞER SINAMAK DEĞİLDİR.
    const kod = readFileSync(resolve(KOK, 'src/features/lfa/lfa.redis.ts'), 'utf8')
      .split('\n')
      .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n');
    expect(kod).toMatch(/JITTER_ESIGI_MS\s*=\s*8\b/);
    expect(kod).toMatch(/flatlineStreak > 100\b/);
  });
});
