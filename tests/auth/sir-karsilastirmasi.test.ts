import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * 🔒 D-6 · SIR KARŞILAŞTIRMASI SABİT ZAMANLI OLMALI
 *
 * Rapor 08 §3: *"`auth.controller.ts:458` — `resetToken` sabit-zamanlı
 * karşılaştırılmıyor."* Ölçüldü: **açıktı**.
 *
 * `!==` ilk farklı bayta gelince DURUR — harcadığı süre, tahminin doğru
 * ÖN EKİNİN uzunluğuyla değişir. Ölçülebilir her fark, sırrı bayt bayt
 * sızdırır.
 *
 * ⚠ MARUZİYET DAR AMA SIFIR DEĞİL: rota `registrationLimiter` arkasında,
 * anahtar e-posta başına, token 32 bayt rastgele. Pratikte zor — ama "zor"
 * bir gerekçe değil; düzeltme üç satır ve maliyeti yok.
 */
describe('AUTH · sır karşılaştırması sabit zamanlı', () => {
  const KAYNAK = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/auth/auth.controller.ts'),
    'utf-8',
  );

  /** Yorumlar ayıklanır ([[feedback_yorum_kodu_taklit_eder]]). */
  const KOD = KAYNAK.split('\n')
    .filter(s => {
      const t = s.trim();
      return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
    })
    .join('\n');

  it('🔴 VAKUM — ayıklama gövdeyi yok etmedi', () => {
    expect(KOD.length).toBeLessThan(KAYNAK.length);
    expect(KOD).toContain('resetPasswordHandler');
  });

  it('🔴 `timingSafeEqual` KULLANILIYOR', () => {
    expect(KOD).toContain('crypto.timingSafeEqual');
  });

  /**
   * 🔒 EN SERT İDDİA: sır ARTIK `!==` ile karşılaştırılamaz.
   * ⚠ Yalnız `resetToken` üzerinde — dosyadaki başka `!==`ler (durum, sayı,
   * bayrak) meşrudur ve bu iddianın konusu değildir.
   */
  it('🔴 SIR `!==` İLE KARŞILAŞTIRILMAZ', () => {
    expect(KOD).not.toMatch(/tokenData\.resetToken\s*!==/);
    expect(KOD).not.toMatch(/resetToken\s*!==\s*tokenData/);
  });

  /**
   * 🔒 UZUNLUK ÖNCE KONTROL EDİLİR — `timingSafeEqual` farklı uzunlukta
   * ATAR. Kontrol olmasaydı yanlış uzunlukta bir token 500 üretirdi
   * (kullanıcıya hata, loga gürültü) ve kapı kendi hatasıyla açılırdı.
   */
  it('🔒 UZUNLUK KONTROLÜ `timingSafeEqual`DEN ÖNCE', () => {
    const ix = KOD.indexOf('crypto.timingSafeEqual');
    expect(ix).toBeGreaterThan(-1); // vakum
    const oncesi = KOD.slice(Math.max(0, ix - 200), ix);
    expect(oncesi).toContain('.length ===');
  });

  /**
   * 🔴 VE MEKANİZMANIN KENDİSİ SINANIR — kaynak okumak yetmez.
   * `timingSafeEqual`in gerçekten ne yaptığını doğruluyoruz ki nöbet
   * yalnız bir metin eşleşmesine dayanmasın.
   */
  it('🔴 MEKANİZMA GERÇEK — eşitte true, farkta false, uzunluk farkında ATAR', () => {
    const a = Buffer.from('abc123', 'utf8');
    const b = Buffer.from('abc123', 'utf8');
    const c = Buffer.from('abc124', 'utf8');
    const d = Buffer.from('abc12', 'utf8');

    expect(crypto.timingSafeEqual(a, b)).toBe(true);
    expect(crypto.timingSafeEqual(a, c)).toBe(false);
    expect(() => crypto.timingSafeEqual(a, d)).toThrow();
  });
});
