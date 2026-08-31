import fs from 'fs';
import path from 'path';

/**
 * 🔴 D-2 · "YOK" İLE "ŞİMDİ" AYNI ŞEY DEĞİLDİR — ödeyen abonenin hakkı
 *
 * Rapor 08 §3 (DÜŞÜK kovası) bu kalemi taşıyordu ve o kova **hiç
 * ölçülmemişti**. Ölçüldü: kusur GERÇEK ve CANLI, ve "düşük" değil.
 *
 * ═══ ZİNCİR ═════════════════════════════════════════════════════════════
 *   Apple `DID_RENEW` / `SUBSCRIBED` / `RENEWAL_EXTENDED` gönderir
 *     → yani *"bu abonelik AKTİF"*
 *   ama `transactionInfo.expiresDate` gelmez
 *     → eski kod `new Date()` yazar (= ŞU AN)
 *   → satır `ACTIVE` ama bitişi **şu an**
 *   → ÖDEYEN oyuncu aboneliğini o saniye kaybeder
 *
 * Hiçbir hata yükselmez, hiçbir log kırmızı yanmaz. Yanlışın şekli
 * doğrununkiyle AYNI ([[feedback_vakum_basari]]).
 *
 * ⚠ `RENEWAL_EXTENDED` en olası kapı: uzatma bilgisi `renewalInfo`da yaşar
 * ve `transactionInfo.expiresDate` gelmeyebilir.
 *
 * ═══ NEDEN KAYNAK NÖBETİ ════════════════════════════════════════════════
 * Bu yol bir Apple imzalı JWS webhook'u ister; davranış testi tüm imza
 * zincirini taklit etmeyi gerektirir ve o taklit, korunan şeyin KENDİSİNİ
 * (Apple'ın gerçek yükü) taklit eder — yani kanıt değil kopya olur.
 * Burada çivilenen şey KARARdır: eksik tarih bir tarih DEĞİLDİR ve var
 * olan bir hakkı kısaltamaz.
 */
describe('ABONELİK · eksik bitiş tarihi mevcut hakkı KISALTAMAZ', () => {
  const KAYNAK = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/subscription/subscription.service.ts'),
    'utf-8',
  );

  it('🔴 VAKUM — kaynak gerçekten okundu', () => {
    expect(KAYNAK.length).toBeGreaterThan(5000);
    expect(KAYNAK).toContain('updateSubscriptionStatus');
  });

  /**
   * 🪞 BU İDDİA BİR MUTASYONU KAÇIRDI — ve sebebi kayıtlı üçlünün (b)
   * maddesiydi: *iddia YANLIŞ BLOĞU eşleştiriyor*
   * ([[feedback_mutasyon_yesil_kalirsa]]).
   *
   * İlk yazımı yalnız BİLDİRİMİN BAŞINI ölçüyordu
   * (`const gelenBitis: Date | null = transactionInfo.expiresDate`).
   * Mutasyon tam da o satırın DEVAMINI bozdu — `: null` yerine
   * `: new Date()` — yani düzeltmenin ÇEKİRDEĞİNİ geri aldı, ve nöbet
   * hâlâ yeşil yandı. Bir iddianın eşleştiği yer, KORUDUĞU şeyi
   * kapsamıyorsa iddia değil süstür.
   *
   * ⇒ Artık üçlü ifadenin **YOKLUK DALI** çivili: eksik tarih `null`
   * olmak ZORUNDA, ve o satırda `new Date()` GEÇEMEZ.
   */
  it('🔴 EKSİK TARİH `null` OLUR — "şimdi" UYDURULMAZ', () => {
    const bas = KAYNAK.indexOf('const gelenBitis');
    expect(bas).toBeGreaterThan(-1); // vakum
    const bildirim = KAYNAK.slice(bas, KAYNAK.indexOf(';', bas));

    expect(bildirim).toContain('Date | null');
    expect(bildirim).toContain('transactionInfo.expiresDate');
    // 🔒 ÇEKİRDEK: yokluk dalı `null` — "şimdi" DEĞİL.
    expect(bildirim).toMatch(/:\s*null\s*$/);
    expect(bildirim).not.toMatch(/:\s*new Date\(\)/);

    // Ve yokluğu SESSİZ geçmez.
    expect(KAYNAK).toContain('subscription.webhook.expiresDate_yok');
  });

  /**
   * 🪞 BU İDDİA İLK YAZIMINDA YORUMU KOD SANDI (2026-08-31).
   *
   * Pencere 700 karakterdi ve hemen altındaki `DID_RENEW` bloğunun
   * AÇIKLAMA satırında `newExpiresAt` geçiyordu ⇒ nöbet kod doğruyken
   * kırmızı yandı. Tam olarak kayıtlı tuzak: *yorumun kodu taklidi*
   * ([[feedback_yokluk_iddiasi]] · `ios_sozlesme_guard` M2 dersi).
   *
   * ⇒ İddia artık ÇAĞRININ KENDİSİNE kurulu: `updateSubscriptionStatus(`
   * ile başlayıp kapanış parantezine kadar olan gövde. Yorumlar bu
   * pencereye giremez.
   */
  it('🔴 AKTİF DAL `gelenBitis` GEÇER — `newExpiresAt` DEĞİL', () => {
    const bas = KAYNAK.indexOf('case NotificationTypeV2.RENEWAL_EXTENDED:');
    expect(bas).toBeGreaterThan(-1); // vakum
    // Bu case'ten sonraki İLK çağrının gövdesi:
    const cagriBas = KAYNAK.indexOf('await updateSubscriptionStatus(', bas);
    expect(cagriBas).toBeGreaterThan(-1); // vakum
    const cagriSon = KAYNAK.indexOf(');', cagriBas);
    const cagri = KAYNAK.slice(cagriBas, cagriSon);

    expect(cagri).toContain('SubscriptionStatus.ACTIVE');
    expect(cagri).toContain('gelenBitis');
    // 🔒 EN SERT İDDİA: aktif dal "şimdi"yi ASLA yazamaz.
    expect(cagri).not.toContain('newExpiresAt');
  });

  it('🔒 İMZA `Date | null` — çağıranın tarih uydurmasına gerek kalmaz', () => {
    const bas = KAYNAK.indexOf('async function updateSubscriptionStatus');
    expect(bas).toBeGreaterThan(-1);
    const imza = KAYNAK.slice(bas, bas + 1600);
    expect(imza).toMatch(/expiresAt: Date \| null,/);
  });

  it('🔴 GÜNCELLEME YOLU: tarih yoksa ALANA DOKUNMAZ', () => {
    // `undefined` = "bu kolonu yazma"; `null` = "boşalt". Aradaki fark bir
    // oyuncunun hakkıdır — koşullu yayılım ilkini seçer.
    expect(KAYNAK).toMatch(/\.\.\.\(expiresAt \? \{ expiresAt \} : \{\}\)/);
    // Ve çıplak `expiresAt,` bir `update` verisinde artık YOK.
    const guncelleme = KAYNAK.slice(KAYNAK.indexOf('tx.userSubscription.update('));
    expect(guncelleme.slice(0, 400)).not.toMatch(/\n\s+expiresAt,\n/);
  });

  it('🔴 YARATMA YOLU: bitiş bilinmeden abonelik DOĞMAZ', () => {
    expect(KAYNAK).toContain('subscription.create.expiresAt_yok');
    const bas = KAYNAK.indexOf('subscription.create.expiresAt_yok');
    const blok = KAYNAK.slice(bas - 300, bas + 200);
    expect(blok).toMatch(/if \(!expiresAt\)/);
    expect(blok).toContain('return null');
  });

  it('🔒 SONLANDIRMA DALLARI "şimdi"yi HÂLÂ kullanabilir — orada DOĞRU cevap', () => {
    // EXPIRED / REVOKE / REFUND için bitiş gerçekten şimdidir; düzeltme o
    // dalları kısıtlamaz. `newExpiresAt` sabiti bu yüzden KORUNUR.
    expect(KAYNAK).toMatch(/const newExpiresAt = gelenBitis \?\? new Date\(\);/);
    const expiredBas = KAYNAK.indexOf('case NotificationTypeV2.EXPIRED:');
    expect(expiredBas).toBeGreaterThan(-1);
    expect(KAYNAK.slice(expiredBas, expiredBas + 400)).toContain('newExpiresAt');
  });
});
