/**
 * MAĞAZA METNİ — YASAKLI DİL (indeks 11.11, 2026-09-07)
 *
 * ═══ KAPATILAN BOŞLUK ════════════════════════════════════════════════════
 * Uygulama İNCELEMEDE. Mağaza metnini denetleyen tek nöbet SAPMA ölçüyordu
 * (repo spec'i ↔ canlı sayfa aynı mı) — hiçbiri metnin NE DEDİĞİNE bakmıyordu.
 * `yasakli|banned|forbidden` araması DÖRT KÖKTE SIFIR isabetti.
 *
 * Bu bir ticaret SİMÜLATÖRÜ; mağaza metninde "garantili getiri" ya da
 * çerçevesiz "yatırım" Apple 2.3.1 kapısıdır ve aynı anda anayasanın
 * *"para etiği ihlal edilemez"* satırıdır. Sahtelik churn'dür.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 MUTLAK yasak ifade HER bağlamda yakalanır.
 * 2. 🔴 BAĞLAMLI ifade YALNIZ simülasyon çerçevesi YOKKEN yakalanır —
 *       "Trade Sim Game" başlığının altındaki "invest" yanıltıcı değildir.
 * 3. 🔴 Temiz metin SESSİZDİR (yanlış alarm veren nöbet bir hafta içinde
 *       kapatılır — bu dosyanın kardeşlerinin kendi uyarısı).
 * 4. 🔴 Bulgu SEBEBİ söyler, yalnız "yasak" demez.
 * 5. 🔴 CANLI SPEC bu kapıdan GEÇER — kapı bugünü de ölçer, yalnız gelecekteki
 *       ihlali değil. (Spec okunamıyorsa sınav KÖRDÜR ve bunu SÖYLER.)
 * 6. 🔴 Türkçe büyük/küçük harf tuzağı: "İNVEST"/"KUMAR" da yakalanır.
 */
import fs from 'fs';
import {
  MUTLAK_YASAK,
  BAGLAMLI_YASAK,
  alaniDenetle,
  magazaDiliniDenetle,
  simulasyonCercevesiVar,
} from '../../src/features/app/magaza-dili';
import { parseSpec, readSpec, specYolu } from '../../scripts/asc-metadata-drift';

describe('mağaza metni — yasaklı dil', () => {
  it('§0 · VAKUM: listeler gerçekten dolu', () => {
    expect(MUTLAK_YASAK.length).toBeGreaterThanOrEqual(10);
    expect(BAGLAMLI_YASAK.length).toBeGreaterThanOrEqual(4);
    // Aynı ifade iki listede olamaz — sınıf tekildir.
    const kesisim = MUTLAK_YASAK.filter(i => BAGLAMLI_YASAK.includes(i));
    expect(kesisim).toEqual([]);
  });

  it('§1 · MUTLAK yasak HER bağlamda yakalanır (çerçeve kurtarmaz)', () => {
    const b = alaniDenetle('en-US', 'subtitle', 'Guaranteed returns daily', 'Trade Sim Game');
    expect(b).toHaveLength(1);
    expect(b[0].sinif).toBe('MUTLAK');
    expect(b[0].ifade).toBe('guaranteed return');
    // §4 · sebep ANLATIR
    expect(b[0].neden).toContain('2.3.1');
  });

  it('§2 · BAĞLAMLI ifade çerçeve VARSA geçer, YOKSA yakalanır', () => {
    const cerceveli = alaniDenetle('en-US', 'subtitle', 'Learn to invest', 'Trade Sim Game');
    expect(cerceveli).toEqual([]);
    const ciplak = alaniDenetle('en-US', 'subtitle', 'Learn to invest', 'Daily Alerts');
    expect(ciplak).toHaveLength(1);
    expect(ciplak[0].sinif).toBe('BAGLAMLI');
    expect(ciplak[0].neden).toContain('SİMÜLASYON ÇERÇEVESİ');
  });

  it('§3 · TEMİZ metin sessizdir (yanlış alarm yok)', () => {
    expect(alaniDenetle('en-US', 'name', 'CryptoHighway: Trade Sim Game')).toEqual([]);
    expect(alaniDenetle('tr', 'subtitle', 'Odak ve sabır oyunu', 'Sanal borsa')).toEqual([]);
  });

  it('§6 · Türkçe büyük harf tuzağı: "KUMAR" ve "İNVEST" de yakalanır', () => {
    expect(alaniDenetle('tr', 'promotionalText', 'KUMAR DEĞİL')).toHaveLength(1);
    // Türkçe'de "I".toLowerCase() → "i" ama "İ".toLowerCase('tr') → "i";
    // iki yönlü küçültme olmasa bu satır kaçardı.
    const b = alaniDenetle('tr', 'subtitle', 'YATIRIM fırsatı', 'Günlük uyarılar');
    expect(b.map(x => x.ifade)).toContain('yatırım');
  });

  it('§5 · CANLI SPEC bu kapıdan GEÇER (bugünü de ölçer)', () => {
    let ham: string;
    try {
      ham = readSpec(specYolu());
    } catch (e) {
      // Spec okunamıyorsa sınav KÖRDÜR — sessizce geçmez.
      throw new Error(
        `mağaza spec'i okunamadı (${specYolu()}): ${(e as Error).message}. ` +
          'Bu bir başarı değil bir körlüktür.',
      );
    }
    expect(fs.existsSync(specYolu())).toBe(true);
    const spec = parseSpec(ham);
    const locales = Object.keys(spec);
    expect(locales.length).toBeGreaterThanOrEqual(2); // vakum: gerçekten ayrıştı

    const bulgular = magazaDiliniDenetle(spec as unknown as Record<string, Record<string, string>>);
    expect(bulgular.map(b => `${b.locale}/${b.alan}: ${b.ifade}`)).toEqual([]);
  });

  it('§5b · KONTROL ÖRNEĞİ: bozulmuş spec YAKALANIR (dedektör kör değil)', () => {
    const bozuk = {
      'en-US': { name: 'App', subtitle: 'Guaranteed profit every day' },
      tr: { name: 'Uygulama', subtitle: 'Risksiz kazanç' },
    };
    const b = magazaDiliniDenetle(bozuk);
    expect(b.length).toBeGreaterThanOrEqual(2);
    expect(b.every(x => x.sinif === 'MUTLAK')).toBe(true);
  });

  it('§7 · çerçeve dedektörü hem TR hem EN işaretini tanır', () => {
    expect(simulasyonCercevesiVar('Paper Trading Simulator')).toBe(true);
    expect(simulasyonCercevesiVar('Sanal borsa simülasyonu')).toBe(true);
    expect(simulasyonCercevesiVar('Günlük fiyat uyarıları')).toBe(false);
  });
});
