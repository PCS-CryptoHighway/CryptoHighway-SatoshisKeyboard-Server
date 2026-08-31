import fs from 'fs';
import path from 'path';

/**
 * 🔴 D-5 · GRACE TARAMASINDA AÇLIK — ele alınan satır pencereyi TIKIYORDU
 *
 * Rapor 08 §6: *"Refund grace tarama tek turda `take:500`, döngü yok —
 * sürekli 500+ birikirse en yeniler hiç sıraya girmez."*
 *
 * Ölçüm raporu **kısmen** doğruladı ve asıl mekanizmayı buldu:
 *
 * ═══ SINIR DEĞİL, ERİMEME ═══════════════════════════════════════════════
 * `take: 500` bir gerekçeyle konmuş (N-23) ve tek başına kusur değil —
 * `orderBy: createdAt ASC` + küme her turda ERİYORSA açlık olmaz.
 * **Ama küme erimiyordu:** üç çıkış dalından yalnız BİRİ
 * (`recovered`) bayrağı düşürüyordu.
 *
 *   · kullanıcı ZATEN askılı → `continue`  → bayrak AÇIK kalıyordu
 *   · askı UYGULANDI         → log + sayaç → bayrak AÇIK kalıyordu
 *   · telafi edildi          → bayrak DÜŞÜYORDU  ✅
 *
 * ⇒ Ele alınmış satırlar her gün yeniden seçiliyor ve `createdAt ASC`
 * olduğu için pencerenin **tam başında** duruyordu. 500 tane birikince
 * yeni iadeler **hiç taranmaz**: askıya alınması gereken oyuncu alınmaz,
 * telafi edenin bayrağı hiç düşmez. Sessiz, birikimli, kendini gizleyen.
 *
 * 🪞 VE N-23'ÜN KENDİ YORUMU BUNU YANLIŞ SÖYLÜYORDU: *"tarama kümesi
 * büyümek yerine erir"* — yalnız bir dal için doğruydu
 * ([[feedback_vakum_basari]]).
 *
 * ⚠ PROD MARUZİYETİ BUGÜN SIFIR (ölçüldü, salt-okur): `Refund` satır **0**,
 * bayraklı **0**, askılı kullanıcı **0**. Kusur LATENT — ama latent olması
 * onu doğru yapmaz; ilk iadeyle birikmeye başlar.
 */
describe('REFUND · grace taraması penceresi TIKANMAZ', () => {
  const KAYNAK = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/refund/refund.service.ts'),
    'utf-8',
  );

  /**
   * Yorumlar bir kez ayıklanır — kusuru ANLATAN yorum kusurun metnini
   * ALINTILAR ve metin tabanlı her sayım şişer
   * ([[feedback_yorum_kodu_taklit_eder]]).
   */
  const KOD = KAYNAK.split('\n')
    .filter(s => {
      const t = s.trim();
      return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
    })
    .join('\n');

  it('🔴 VAKUM — ayıklama kodu yok etmedi, tarama fonksiyonu duruyor', () => {
    expect(KOD.length).toBeLessThan(KAYNAK.length);
    expect(KOD).toContain('scanExpiredGracePeriodsAndSuspend');
    expect(KOD).toContain('take: 500');
  });

  /**
   * 🔒 ÇEKİRDEK İDDİA: her ÇIKIŞ dalı bayrağı düşürür.
   * Üç dal = üç `resultedInSuspension: false` yazımı. Biri unutulursa o dal
   * pencereyi kalıcı tıkar.
   */
  /**
   * 🪞 İLK YAZIM DOSYA GENELİNDE SAYDI VE 4 BULDU — dördüncüsü
   * `reverseRefund`ta ve MEŞRU (iade geri alınınca bayrak zaten düşmeli).
   * Bir iddia, ölçtüğü şeyin SINIRINI da tanımlamak zorundadır; yoksa
   * komşu bir doğruyu kusur sanar.
   *
   * ⇒ Sayım tarama fonksiyonunun KENDİ GÖVDESİNE daraltıldı.
   */
  const taramaGovdesi = (): string => {
    const bas = KOD.indexOf('scanExpiredGracePeriodsAndSuspend = async');
    if (bas < 0) return '';
    // Gövde `return { scanned` ile biter.
    const son = KOD.indexOf('return { scanned', bas);
    return son < 0 ? '' : KOD.slice(bas, son);
  };

  it('🔴 VAKUM — tarama gövdesi gerçekten izole edildi', () => {
    const g = taramaGovdesi();
    expect(g.length).toBeGreaterThan(500);
    expect(g).toContain('take: 500');
    // Komşu fonksiyon SIZMADI:
    expect(g).not.toContain('reversedAt');
  });

  it('🔴 ÜÇ ÇIKIŞ DALI DA BAYRAĞI DÜŞÜRÜR — küme GERÇEKTEN erir', () => {
    const dusurmeler = taramaGovdesi().match(/resultedInSuspension: false/g) ?? [];
    expect(dusurmeler.length).toBe(3);
  });

  it('🔴 "ZATEN ASKILI" DALI ARTIK SESSİZ ATLAMAZ', () => {
    const bas = KOD.indexOf('if (refund.user.isSuspended)');
    expect(bas).toBeGreaterThan(-1); // vakum
    const blok = KOD.slice(bas, bas + 400);
    expect(blok).toContain('resultedInSuspension: false');
    expect(blok).toContain('refund.grace.expired.zatenAskili');
  });

  it('🔴 ASKI UYGULANAN DAL DA BAYRAĞI DÜŞÜRÜR', () => {
    const bas = KOD.indexOf('refund.grace.expired.suspended');
    expect(bas).toBeGreaterThan(-1); // vakum
    // Log'dan ÖNCEKİ 400 karakterde hem askı yazımı hem bayrak düşümü olmalı.
    const blok = KOD.slice(Math.max(0, bas - 400), bas + 200);
    expect(blok).toContain('isSuspended: true');
    expect(blok).toContain('resultedInSuspension: false');
  });

  /**
   * 🔒 SIRA ÇİVİLİ: askı ÖNCE yazılır, bayrak SONRA düşer.
   * Tersi olsaydı ve askı yazımı patlasaydı, satır bir daha hiç taranmaz ve
   * oyuncu askıya HİÇ alınmazdı — kaybın sessiz hâli.
   */
  /**
   * 🪞 BU İDDİA BİR MUTASYONU KAÇIRDI — VE SEBEBİ BENİM SUSTURDUĞUM BİR
   * ARAMA GENİŞLİĞİYDİ ([[feedback_mutasyon_yesil_kalirsa]], sebep (b)).
   *
   * İlk yazımı `KOD.indexOf('isSuspended: true')` diyordu. O desen dosyanın
   * **528. satırındaki bir `select` cümlesinde** eşleşiyordu — bambaşka bir
   * fonksiyonda, üstelik bir YAZIM değil bir PROJEKSİYON. Sonra `indexOf(...,
   * askiIx)` çok ilerideki `recovered` dalının bayrak düşümünü buluyor ve
   * iddia "sıra doğru" diye geçiyordu.
   *
   * ⇒ İddia tarama gövdesine **hiç değmiyordu**: sıra tersine çevrildiğinde
   * bile yeşil kaldı. Bir iddia, ölçtüğünü sandığı yerde DEĞİLSE, iddia
   * değil süstür.
   *
   * ⇒ Arama artık ① tarama gövdesiyle ② `data: {` yazımıyla sınırlı.
   */
  /**
   * 🔒 `stillNegative` DALININ KENDİSİ izole edilir — komşu dal SIZAMAZ.
   *
   * İkinci deneme de yeşil kalmıştı: `indexOf(..., askiIx)` bir sonraki
   * eşleşmeyi buluyordu ve o **`recovered` dalına** aitti. İki dalın
   * arasındaki mesafe de küçüktü (yorumlar `KOD`da ayıklanmış), yani
   * uzaklık koruması da işe yaramadı.
   *
   * ⇒ Tek sağlam yol: dalı `if (stillNegative) {` ile `} else {` arasında
   * KESMEK. Artık iddia yalnız o dalın içine bakıyor ve sıra tersine
   * çevrildiğinde kırılıyor.
   */
  const askiDali = (): string => {
    const g = taramaGovdesi();
    const bas = g.indexOf('if (stillNegative) {');
    if (bas < 0) return '';
    const son = g.indexOf('} else {', bas);
    return son < 0 ? '' : g.slice(bas, son);
  };

  it('🔴 VAKUM — askı dalı izole edildi ve komşu dal SIZMADI', () => {
    const d = askiDali();
    expect(d.length).toBeGreaterThan(100);
    expect(d).toContain('isSuspended: true');
    // `recovered` dalı bu dilime GİREMEZ:
    expect(d).not.toContain('refund.grace.expired.recovered');
  });

  it('🔒 SIRA: askı YAZIMI bayrak düşümünden ÖNCE gelir', () => {
    const d = askiDali();
    const askiIx = d.indexOf('isSuspended: true');
    const bayrakIx = d.indexOf('resultedInSuspension: false');
    expect(askiIx).toBeGreaterThan(-1); // vakum
    expect(bayrakIx).toBeGreaterThan(-1); // vakum
    // 🔒 ÇEKİRDEK: askı ÖNCE. Tersi olsaydı ve askı yazımı patlasaydı, satır
    // bir daha hiç taranmaz ve oyuncu askıya HİÇ alınmazdı.
    expect(bayrakIx).toBeGreaterThan(askiIx);
  });

  it('🔒 SIRALAMA EN ESKİDEN — açlık ancak küme erimezse doğar', () => {
    expect(KOD).toMatch(/orderBy:\s*\{\s*createdAt:\s*'asc'\s*\}/);
  });
});
