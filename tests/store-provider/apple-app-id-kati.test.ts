/**
 * 🔴 G-3 · `APPLE_APP_ID` — `NaN` SESSİZCE GEÇİYORDU
 *
 * ═══ RAPORUN İDDİASI TERSİNE ÇIKTI (ağırlık 2) ══════════════════════════
 * Rapor 08 §4: *"`APPLE_APP_ID` yoksa yalnız `logger.warn` + devam —
 * production'da **fail-open** imza parametresi."* **Yanlış.** Apple'ın kendi
 * kütüphanesi kurucuda **fail-CLOSED**:
 *     `if (environment === PRODUCTION && appAppleId === undefined) throw`
 * Değer yoksa imza baypas EDİLMEZ; doğrulayıcı hiç kurulmaz ve tüm bildirimler
 * düşer. Bizim kodumuz yalnız uyarı basıp devam ediyordu ⇒ hata bir adım
 * sonra, başka bir cümleyle çıkıyordu.
 *
 * ═══ VE ASIL DELİK BAŞKAYDI: `NaN` ═════════════════════════════════════
 * `parseInt('abc', 10)` → **`NaN`**. Kütüphanenin koruması yalnız
 * `=== undefined` bakar ⇒ **`NaN` GEÇER**. Sonra doğrulamada
 * `this.appAppleId !== appAppleId` ve `NaN !== <her şey>` **daima true** ⇒
 * her bildirim `INVALID_APP_IDENTIFIER` ile reddedilir. Bozuk bir env değeri,
 * hatayı **sebebinden çok uzakta** ve Apple'ı suçlar gibi gösterirdi.
 *
 * ⚠ Ve sağlık probu bunu göremiyordu: `!process.env.APPLE_APP_ID` yalnız
 * **varlığa** bakar, bozuk değer truthy'dir ⇒ prob "tamam" derdi.
 *
 * ⚠ BUGÜN NO-OP: prod `APPLE_IAP=sandbox` ve değer DOLU (ölçüldü, salt-okur).
 * Bu kapı **açılış günü** için var — bayrak `production`a döndüğü an.
 */
import fs from 'fs';
import path from 'path';

const oku = (rel: string) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf-8');
const DOGRULAYICI = 'src/features/store-provider/apple.jws-verifier.ts';
const SAGLIK = 'src/features/health/health.servise.ts';

/** Yorumlar iddiayı taklit etmesin ([[feedback_yokluk_iddiasi]]). */
const kodu = (metin: string) =>
  metin
    .split('\n')
    .filter(l => {
      const t = l.trim();
      return !t.startsWith('*') && !t.startsWith('//') && !t.startsWith('/**');
    })
    .join('\n');

describe('G-3 · APPLE_APP_ID katı ayrıştırılır', () => {
  it('🔴 VAKUM KORUMASI: dosyalar diskte ve gövdeleri okunuyor', () => {
    // Bu olmadan aşağıdaki `not.toMatch` iddiaları boş dizeyi ölçerdi.
    expect(oku(DOGRULAYICI).length).toBeGreaterThan(1000);
    expect(oku(SAGLIK).length).toBeGreaterThan(1000);
    expect(kodu(oku(DOGRULAYICI))).toContain('appAppleIdCoz');
  });

  it('🔴 ASIL İDDİA: `parseInt` KULLANILMIYOR — `NaN` üreten yol kapandı', () => {
    const g = kodu(oku(DOGRULAYICI));
    expect(g).not.toMatch(/parseInt\s*\(/);
    // Yerine KATI biçim denetimi: yalnız rakam.
    expect(g).toMatch(/\/\^\\d\+\$\//);
  });

  it('🔴 BOZUK DEĞER FIRLATIR — sessizce devam ETMEZ', () => {
    const g = kodu(oku(DOGRULAYICI));
    const bas = g.indexOf('function appAppleIdCoz');
    expect(bas).toBeGreaterThan(-1);
    const govde = g.slice(bas, g.indexOf('let verifierInstance', bas));
    // Üç dal da fırlatıyor: yok(production) · sayısal değil · geçersiz sayı.
    expect((govde.match(/throw new Error/g) ?? []).length).toBeGreaterThanOrEqual(3);
    // Ve yalnız `warn` ile geçiştirilmiyor.
    expect(govde).not.toMatch(/logger\.warn/);
  });

  it('🔴 SANDBOX BOZULMADI — değer yoksa `undefined` döner, FIRLATMAZ', () => {
    // Apple sandbox'ta bu alanı istemiyor; sertleştirme oraya taşarsa
    // bugünkü TestFlight akışını kırardı (T9).
    const g = kodu(oku(DOGRULAYICI));
    const bas = g.indexOf('function appAppleIdCoz');
    const govde = g.slice(bas, g.indexOf('let verifierInstance', bas));
    expect(govde).toMatch(/return undefined;/);
    // Fırlatma PRODUCTION koşuluna bağlı.
    expect(govde).toMatch(/environment === Environment\.PRODUCTION/);
  });

  it('🔴 İKİZ: SAĞLIK PROBU DA ŞEKLE BAKIYOR (varlık yetmez)', () => {
    // Kapı ile prob AYRI yollardır: biri düzeltilip diğeri unutulursa
    // yanlış yapılandırma açılış gününe kadar GÖRÜNMEZ kalırdı
    // ([[feedback_ikiz_ekran]]).
    const g = kodu(oku(SAGLIK));
    expect(g).toMatch(/APPLE_APP_ID/);
    expect(g).toMatch(/\/\^\\d\+\$\//);
  });
});
