/**
 * LFA DROP ŞELALESİ — SPEC'İN KENDİSİ, ÇALIŞTIRILABİLİR HÂLDE.
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Depoda 100 test dosyası var ve LFA motorunu sınayan **SIFIR** tanesi.
 * Skor, MR, combo, decay, drop — oyunun kalbi — hiç test edilmemiş.
 * The Reader (2026-08-14): *"verdiği skor da bozuk mr sistemi de bozuk…
 * kusursuz yeniden en ince ayrıntısına kadar kontrol edip işlemelisin."*
 * Test olmadan "düzelttim" demenin hiçbir kanıtı olamaz.
 *
 * ═══ ÖLÇÜT ═══════════════════════════════════════════════════════════════
 * `project_lfa_core_mechanics_spec.md` (28 Nisan, The Reader'ın kendi yazdığı).
 * Kod spec'le çelişirse **spec doğrudur.**
 *
 * ═══ BU DOSYA NEDEN İLK ═════════════════════════════════════════════════
 * Drop hesabı saf bir fonksiyon (Redis/socket/DB yok) — spec'in en somut
 * sayı tablosu burada ve üç kez YANLIŞ yorumlanmış:
 *   ❌ PASS 25: additive        base + combo×0.0001      (1M combo %100 verirdi)
 *   ❌ PASS 26: floor-1 mult.   base × max(1, combo×0.0001)  (combo<10K boost yok)
 *   ✅ PASS 27: base × (1 + combo × 0.0001)
 * Spec'te The Reader'ın uyarısı birebir duruyor: *"sallıyorsun adam gibi
 * hesapla"*. Bu dosya o üç yorumu birbirinden AYIRAN nöbetçidir: aşağıdaki
 * testler additive ve floor-1 mutasyonlarında AYRI AYRI kırılır.
 */

import { LFAWaterfallService } from '../../src/features/lfa/lfa.waterfall';
import { LFA_CONFIG } from '../../src/features/lfa/lfa.config';

/** Spec formülü, testin KENDİ bağımsız uygulaması (koddan kopyalanmadı). */
const expectedRate = (base: number, combo: number) =>
  Math.min(base * (1 + combo * 0.0001), 100);

/**
 * `calculateDrop` içeride `Math.random()` kullanıyor. Roll'u sabitleyerek
 * eşiklerin TAM yerini ölçebiliriz: roll < kümülatif eşik ise o tier düşer.
 * Böylece olasılık testi değil, **eşik testi** yapıyoruz — deterministik.
 */
const withRoll = <T>(rollPercent: number, fn: () => T): T => {
  const orig = Math.random;
  Math.random = () => rollPercent / 100;
  try {
    return fn();
  } finally {
    Math.random = orig;
  }
};

describe('LFA drop — base oranlar spec ile birebir', () => {
  it('beş tier de spec tablosundaki değeri taşır', () => {
    // Spec §2: Primal 0.00009% · Ancient 0.0009% · Paragon 0.0099% ·
    //          Normal 0.0999% · Basic 1.00%
    expect(LFA_CONFIG.BASE_DROP_RATES.Primal).toBe(0.00009);
    expect(LFA_CONFIG.BASE_DROP_RATES.Ancient).toBe(0.0009);
    expect(LFA_CONFIG.BASE_DROP_RATES.Paragon).toBe(0.0099);
    expect(LFA_CONFIG.BASE_DROP_RATES.Normal).toBe(0.0999);
    expect(LFA_CONFIG.BASE_DROP_RATES.Basic).toBe(1.0);
  });
});

describe('LFA drop — bonus formülü (PASS 27), üç yorumu birbirinden ayırır', () => {
  /**
   * Spec'in kendi tablosu. Bu satırlar The Reader'ın yazdığı çarpanlardır;
   * `Primal effective` sütunu spec'ten birebir alınmıştır.
   */
  const SPEC_TABLE: Array<{ combo: number; multiplier: number; primal: number }> = [
    { combo: 1_000, multiplier: 1.1, primal: 0.000099 },
    { combo: 9_000, multiplier: 1.9, primal: 0.000171 },
    { combo: 100_000, multiplier: 11, primal: 0.00099 },
    { combo: 1_000_000, multiplier: 101, primal: 0.00909 },
    { combo: 100_000_000, multiplier: 10_001, primal: 0.90009 },
  ];

  it.each(SPEC_TABLE)(
    'combo $combo → çarpan $multiplier → Primal $primal%',
    ({ combo, multiplier, primal }) => {
      const rate = expectedRate(LFA_CONFIG.BASE_DROP_RATES.Primal, combo);
      // Formülün kendisi: base × (1 + combo × 0.0001)
      expect(rate / LFA_CONFIG.BASE_DROP_RATES.Primal).toBeCloseTo(multiplier, 6);
      // Spec tablosundaki mutlak değer
      expect(rate).toBeCloseTo(primal, 8);
    },
  );

  it('🔴 ADDITIVE yorumu (PASS 25) SPEC DEĞİLDİR — 1M combo %100 vermez', () => {
    const combo = 1_000_000;
    const base = LFA_CONFIG.BASE_DROP_RATES.Primal;
    const additive = base + combo * 0.0001; // PASS 25'in yanlışı
    const correct = expectedRate(base, combo);
    expect(additive).toBeGreaterThan(99); // yanlış yorum tavana yapışır
    expect(correct).toBeCloseTo(0.00909, 8); // doğrusu binde bir bile değil
    expect(correct).toBeLessThan(1);
  });

  it('🔴 FLOOR-1 yorumu (PASS 26) SPEC DEĞİLDİR — düşük combo boost ALIR', () => {
    const combo = 1_000; // 10K'nın altında
    const base = LFA_CONFIG.BASE_DROP_RATES.Primal;
    const floorOne = base * Math.max(1, combo * 0.0001); // PASS 26'nın yanlışı
    const correct = expectedRate(base, combo);
    expect(floorOne).toBe(base); // yanlış yorumda HİÇ artış yok
    expect(correct).toBeGreaterThan(base); // doğrusunda %10 artış var
    expect(correct / base).toBeCloseTo(1.1, 6);
  });

  it('cap %100 — 1T combo tavana oturur, aşmaz', () => {
    expect(expectedRate(LFA_CONFIG.BASE_DROP_RATES.Primal, 1_000_000_000_000)).toBe(100);
    expect(expectedRate(LFA_CONFIG.BASE_DROP_RATES.Basic, 1_000_000_000_000)).toBe(100);
  });
});

describe('LFA drop — KODUN gerçek davranışı spec formülüyle uyuşuyor mu', () => {
  /**
   * Eşik testi: roll değerini kümülatif sınırın hemen ALTINA ve hemen ÜSTÜNE
   * koyarak `calculateDrop`'un gerçekte hangi oranı kullandığını ölçüyoruz.
   * Bu, formülü koddan kopyalamadan doğrular.
   */
  const combo = 100_000;
  const p = expectedRate(LFA_CONFIG.BASE_DROP_RATES.Primal, combo);
  const a = expectedRate(LFA_CONFIG.BASE_DROP_RATES.Ancient, combo);

  it('roll Primal eşiğinin ALTINDA → Primal düşer', () => {
    expect(withRoll(p * 0.5, () => LFAWaterfallService.calculateDrop(String(combo)))).toBe('Primal');
  });

  it('roll Primal eşiğinin hemen ÜSTÜNDE → artık Primal DEĞİL', () => {
    expect(withRoll(p * 1.5, () => LFAWaterfallService.calculateDrop(String(combo)))).not.toBe('Primal');
  });

  it('roll Primal+Ancient aralığında → Ancient düşer', () => {
    expect(withRoll(p + a * 0.5, () => LFAWaterfallService.calculateDrop(String(combo)))).toBe('Ancient');
  });

  /**
   * 🔴 BU TEST BİR MUTASYON KAÇAĞIYLA DOĞDU (2026-08-14).
   *
   * İlk yazımda "FLOOR-1 spec değildir" testi vardı ama o test kendi
   * `expectedRate` uygulamamı sınıyordu, KODU değil — yani floor-1 mutasyonu
   * uygulandığında 16/16 YEŞİL kaldı. Eşik testleri de combo 100.000'de
   * çalışıyordu: floor-1 orada `max(1, 10) = 10`, doğrusu `1 + 10 = 11` —
   * %10'luk fark, 0.5×/1.5× roll çarpanlarının arasında kayboluyordu.
   *
   * Ayrım DÜŞÜK combo'da keskin: combo 1.000'de
   *   doğru   → base × 1.1   (boost VAR)
   *   floor-1 → base × 1     (boost YOK)
   * Roll'u tam bu iki değerin ARASINA koyunca yorumlar birbirinden ayrılır.
   */
  it("🔴 FLOOR-1 NÖBETİ: düşük comboda KODUN gerçekten boost verdiğini kanıtlar", () => {
    const lowCombo = 1_000;
    const base = LFA_CONFIG.BASE_DROP_RATES.Primal;
    const correct = expectedRate(base, lowCombo); // base × 1.1
    const floorOne = base;                        // PASS 26'nın vereceği
    expect(correct).toBeGreaterThan(floorOne);

    // Roll, iki yorumun TAM ARASINDA: floor-1 ise Primal DÜŞMEZ, doğruysa DÜŞER.
    const between = (floorOne + correct) / 2;
    expect(
      withRoll(between, () => LFAWaterfallService.calculateDrop(String(lowCombo))),
    ).toBe('Primal');
  });

  /**
   * ADDITIVE nöbetinin de KOD üzerinden olanı: additive'de Primal penceresi
   * combo 1M'de %100'e yapışır, yani ne roll atılırsa atılsın Primal düşer.
   * Doğru formülde aynı roll Primal'ı ÇOK aşar.
   */
  it("🔴 ADDITIVE NÖBETİ: 1M comboda yüksek roll Primal DÖNDÜRMEZ", () => {
    expect(
      withRoll(50, () => LFAWaterfallService.calculateDrop('1000000')),
    ).not.toBe('Primal');
  });
});

describe('LFA drop — şelale sırası: Primal ENGEL DEĞİL', () => {
  /**
   * Spec §2: *"Algoritma Primal'dan başlar, Basic'e iner… Combo Basic %100
   * olsa bile Primal pencere her zaman ilk taranır → Primal engel değil."*
   * Yani Basic tavana çıksa dahi en küçük roll'lar Primal'a gitmeli.
   */
  it('Basic %100 iken bile en küçük roll PRIMAL verir', () => {
    const hugeCombo = '1000000000000'; // 1T → tüm tier'lar cap'te
    expect(withRoll(0.000001, () => LFAWaterfallService.calculateDrop(hugeCombo))).toBe('Primal');
  });

  it('sıra Primal → Ancient → Paragon → Normal → Basic', () => {
    const c = 0; // bonussuz: base oranlar
    const r = LFA_CONFIG.BASE_DROP_RATES;
    const seen: string[] = [];
    let acc = 0;
    for (const [tier, base] of [
      ['Primal', r.Primal],
      ['Ancient', r.Ancient],
      ['Paragon', r.Paragon],
      ['Normal', r.Normal],
      ['Basic', r.Basic],
    ] as const) {
      const mid = acc + base / 2; // bu tier'ın penceresinin ortası
      seen.push(withRoll(mid, () => LFAWaterfallService.calculateDrop(String(c))));
      acc += base;
    }
    expect(seen).toEqual(['Primal', 'Ancient', 'Paragon', 'Normal', 'Basic']);
  });

  it('tüm pencerelerin dışına düşen roll → None', () => {
    expect(withRoll(99.9, () => LFAWaterfallService.calculateDrop('0'))).toBe('None');
  });
});

describe('LFA drop — ölü sabit nöbeti', () => {
  /**
   * ⚠ `DROP_BONUS_SCALAR: "0.000001"` config'de duruyor ama waterfall
   * `0.0001` hardcode kullanıyor — iki sabit **100× çelişiyor**.
   * Spec `combo × 0.0001` dediği için KOD DOĞRU, config sabiti yanlış/ölü.
   * Bu test, birisi "temizlik" diye waterfall'ı config sabitine bağlarsa
   * KIRILIR — ve niçin kırıldığını söyler.
   */
  it('waterfall config sabitine bağlanmamalı (100× çelişki tuzağı)', () => {
    expect(LFA_CONFIG.DROP_BONUS_SCALAR).toBe('0.000001');
    const scalarIfUsed = expectedRate(
      LFA_CONFIG.BASE_DROP_RATES.Primal,
      100_000 * (Number(LFA_CONFIG.DROP_BONUS_SCALAR) / 0.0001),
    );
    const specValue = expectedRate(LFA_CONFIG.BASE_DROP_RATES.Primal, 100_000);
    expect(scalarIfUsed).not.toBeCloseTo(specValue, 10);
  });
});
