import fs from 'fs';
import path from 'path';

/**
 * 🔴 D-4 · "PARA ALINDI, ÜRÜN TESLİM EDİLMEDİ" — `!` bir denetim DEĞİL
 *
 * Rapor 08 §3 (DÜŞÜK kovası) — hiç ölçülmemişti. Ölçüldü: kalem "düşük"
 * değil, para yolunun kayıtlı en pahalı sınıfı.
 *
 * ═══ ZİNCİR ═════════════════════════════════════════════════════════════
 *   Google satın almayı GEÇERLİ döndürür ama `orderId` göndermez
 *     → `data.orderId!` `undefined`ı ZORUNLU kolona yollar
 *     → Prisma patlar
 *     → oyuncu ÖDEDİ, ürünü ALMADI
 *
 * `!` bir iddiadır ve **denetlemez, SUSTURUR** ([[feedback_cast_iddiadir]]:
 * dış girdide tip DARALTILIR — canlı 500 ürettiği bir kez yaşandı).
 *
 * 🪞 VE DOĞRU CEVAP AYNI FONKSİYONDAYDI: üç satır yukarıdaki BAŞARISIZLIK
 * dalı `data.orderId || purchaseToken` yazıyor. Aynı alan, aynı fonksiyon,
 * iki farklı muamele — biri güvenli, biri susturulmuş. Tek yerde çözülmüş
 * bir kusur ikizinde yaşıyordu ([[feedback_ikiz_ekran]]).
 */
describe('GOOGLE · orderId yokluğu ödemeyi düşüremez', () => {
  const KAYNAK = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/store-provider/google.adapter.ts'),
    'utf-8',
  );

  /**
   * 🪞 YORUMLAR BİR KEZ AYIKLANIR — VE BU BİR DERSİN KALICILAŞTIRILMASI.
   *
   * Bu oturumda ÜÇ ayrı iddia yorumu kod sandı: biri `if (isFlagged)`
   * penceresinde, biri `newExpiresAt` açıklamasında, biri burada — çünkü
   * bir kusuru ANLATAN yorum, kusurun kendi metnini ALINTILAR. Metin
   * tabanlı her sayım bu yüzden önce yorumları atmak zorunda
   * ([[feedback_yokluk_iddiasi]]: yorumun kodu taklidi).
   *
   * ⚠ Bu kaba bir ayıklamadır (satır-başı `//`, `*`, `/*`) ve o yeterli:
   * bu depoda blok yorumların gövdesi daima `*` ile başlar.
   */
  const KOD = KAYNAK.split('\n')
    .filter(s => {
      const t = s.trim();
      return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
    })
    .join('\n');

  it('🔴 VAKUM — yorum ayıklama kodu YOK ETMEDİ', () => {
    // Ayıklama çalışıyor (bir şeyler gitti) ama gövde duruyor.
    expect(KOD.length).toBeLessThan(KAYNAK.length);
    expect(KOD).toContain('purchaseState');
    expect(KOD).toContain('transactionId');
  });

  it('🔴 VAKUM — kaynak okundu ve doğrulama yolu içinde', () => {
    expect(KAYNAK.length).toBeGreaterThan(2000);
    expect(KAYNAK).toContain('purchaseState');
  });

  /**
   * 🔒 EN SERT İDDİA: `orderId` üzerinde non-null assertion KODDA olamaz.
   * ⚠ Yorumlar hariç tutulur — aksi hâlde kusuru ANLATAN yorum, kusurun
   * kendisi sanılır ([[feedback_yokluk_iddiasi]]: yorumun kodu taklidi).
   */
  it('🔴 `orderId!` KODDA YOK — `!` denetlemez, susturur', () => {
    expect(KOD).not.toMatch(/orderId!/);
  });

  it('🔴 BAŞARI DALI YEDEĞE DÜŞER — başarısızlık dalıyla AYNI sözlük', () => {
    const bas = KOD.indexOf('success: true,');
    expect(bas).toBeGreaterThan(-1); // vakum
    const blok = KOD.slice(bas, bas + 300);
    expect(blok).toContain('transactionId: data.orderId || purchaseToken');
  });

  it('🔒 İKİ DAL AYNI DESENİ KULLANIR — ayrışma bir gün pahalıya patlar', () => {
    const isabetler = KOD.match(/data\.orderId \|\| purchaseToken/g) ?? [];
    // Başarısızlık dalı + başarı dalı. (KAYNAK üzerinde sayılsaydı yorumdaki
    // alıntı da sayılır ve iddia YANLIŞ kırılırdı — bir kez öyle oldu.)
    expect(isabetler.length).toBe(2);
  });

  it('🔴 YEDEĞE DÜŞÜŞ SESSİZ DEĞİL — ölçülebilir', () => {
    expect(KAYNAK).toContain('google.validate.orderId_yok');
  });

  /**
   * 🔒 `purchaseToken` BİR YETKİDİR — değeri loglanamaz.
   * K-9'un dersi: ham `receipt`/`purchaseToken` düz metin loglanıyordu ve
   * o token Google'da CANLI bir yetkidir.
   */
  /**
   * Android A-4 (M2 · S2-e, add-only): Play `obfuscatedExternalAccountId`
   * Apple `appAccountToken`un ikizi — başarı dalı onu `appAccountToken`a
   * taşır ki `purchase.service` sahiplik kapısı iki mağazada aynı soruyu
   * sorsun. Yoksa `undefined` (kapı ölçer, reddetmez).
   */
  it('🔒 A-4 · başarı dalı obfuscatedExternalAccountId → appAccountToken taşır', () => {
    const bas = KOD.indexOf('success: true,');
    const blok = KOD.slice(bas, bas + 600);
    expect(blok).toMatch(/appAccountToken:\s*data\.obfuscatedExternalAccountId \?\? undefined/);
    // Değer loglanmaz (hesap bağıdır).
    expect(KOD).not.toMatch(/logger\.[a-z]+\([^)]*obfuscatedExternalAccountId/);
  });

  it('🔒 LOG YETKİ SIZDIRMAZ — purchaseToken değeri basılmaz', () => {
    const bas = KAYNAK.indexOf('google.validate.orderId_yok');
    expect(bas).toBeGreaterThan(-1);
    const blok = KAYNAK.slice(bas, bas + 320);
    // Log gövdesinde token'ın KENDİSİ geçmez.
    expect(blok).not.toMatch(/^\s*purchaseToken,/m);
    expect(blok).not.toMatch(/purchaseToken:\s*purchaseToken/);
  });
});
