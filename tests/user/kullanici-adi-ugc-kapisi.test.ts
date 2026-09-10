import fs from 'fs';
import path from 'path';
import { assertUsernameAllowed } from '../../src/features/user/username.guard';

/**
 * KULLANICI ADI UGC KAPISI — KAYIT ANINDA DA (2026-08-28).
 *
 * ═══ NASIL BULUNDU ═══════════════════════════════════════════════════════
 * Kural-bazlı tarama, `isProfane` kullanıcıları: **iki** yüzey soruyordu —
 * `chat` ve `identity-claim`. **KAYIT ANI listede yoktu.**
 *
 * `usernameSchema` yalnız uzunluk + karakter seti denetliyor. Küfür ve
 * rezerve `bot_` öneki YALNIZ isim töreninde sorulmuştu ⇒ oyuncu **kayıt
 * olurken** küfürlü ya da bot-taklidi bir ad seçip, töreni hiç açmadan o
 * adla sıralamada görünebiliyordu.
 *
 * Ve gerekçe `identity-claim`in KENDİ yorumunda yazılıydı:
 *   *"Global leaderboard bu ismi herkese gösterir — kapı sunucuda, istemci
 *    nezaketinde değil."*
 *
 * ⚠ App Store 1.2: filtrenin bir kapıda olup diğerinde olmaması, hiç
 * olmamasıyla aynı sonucu verir ([[feedback_muhur_kapsami_tiptir]] — bu
 * oturumda ALTINCI kez).
 *
 * ⚠ Prod ölçüldü: 66 kullanıcı adının 0'ı `bot_` önekli ⇒ kapı kimseyi
 * kırmadan eklenebildi.
 *
 * ═══ MUTASYON KANITI ═════════════════════════════════════════════════════
 *   MA küfür dalı sökülür        ⇒ "küfürlü ad reddedilir" kırılır
 *   MB rezerve önek dalı sökülür ⇒ "bot_ öneki reddedilir" kırılır
 */

const KOK = path.resolve(__dirname, '..', '..');

function kodu_ayikla(src: string): string {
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
const oku = (rel: string) => kodu_ayikla(fs.readFileSync(path.join(KOK, rel), 'utf-8'));

describe('kullanıcı adı UGC kapısı', () => {
  it('🔴 VAKUM: TEMİZ ad kapıdan GEÇİYOR (kapı fazla geniş değil)', () => {
    // Bu yeşil değilse aşağıdaki "reddedildi" iddiaları bir şey kanıtlamaz:
    // kapı her adı reddediyor olabilirdi.
    expect(() => assertUsernameAllowed('Systemize')).not.toThrow();
    expect(() => assertUsernameAllowed('reader_01')).not.toThrow();
    // Scunthorpe koruması: masum ad, içinde geçen harf dizisi yüzünden
    // kesilmemeli (profane.ts'in kendi kayıtlı kararı).
    expect(() => assertUsernameAllowed('Sikorsky')).not.toThrow();
  });

  // MİSAFİR §2.3 madde 5 (2026-09-10) — TÜRKÇE sözlük + AYRAÇ normalizasyonu ÇİVİLİ.
  // leo-profanity Türkçe taşımaz; liste `src/utils/profane.ts`te elle. Ve
  // kullanıcı adı TEK token'dır: "xx_amk_xx" yalnız `_`/`.` boşluğa çevrilince
  // yakalanır — o normalizasyon sökülürse Türkçe küfür ayraç ardına saklanır.
  // ⚠ SARGI KELİMESİ TEMİZ OLMALI: ilk yazım 'xx_amk_xx' idi ve mutasyon
  // (Türkçe listeden 'amk' silinir) YEŞİL kaldı — çünkü leo-profanity'nin
  // İngilizce sözlüğü "xx"in kendisini küfür sayıyor; iddia yanlış parçayı
  // ölçüyordu ([[feedback_mutasyon_yesil_kalirsa]]). Sargı 'okur' / 'hat'.
  it('🔴 MC — TÜRKÇE küfür ayraç ardında da yakalanır (okur_amk_01 · hat.siktir)', () => {
    expect(() => assertUsernameAllowed('okur_amk_01')).toThrow(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(() => assertUsernameAllowed('hat.siktir')).toThrow(
      expect.objectContaining({ statusCode: 400 }),
    );
    // VAKUM: Türkçe olmayan, ayraçlı TEMİZ ad geçer — kapı ayraçtan değil
    // sözlükten ısırır.
    expect(() => assertUsernameAllowed('still_blade')).not.toThrow();
  });

  it('🔴 MA — KÜFÜRLÜ ad reddedilir (400 USERNAME_NOT_ALLOWED)', () => {
    expect(() => assertUsernameAllowed('orospu')).toThrow(
      expect.objectContaining({ statusCode: 400 }),
    );
  });

  it('🔴 MB — REZERVE `bot_` öneki reddedilir (400 USERNAME_RESERVED)', () => {
    // Bot ad alanı sunucunun; bir oyuncu bot taklidi yapamaz.
    expect(() => assertUsernameAllowed('bot_reader')).toThrow(
      expect.objectContaining({ statusCode: 400 }),
    );
    // Büyük harf de kaçış yolu olamaz.
    expect(() => assertUsernameAllowed('BOT_reader')).toThrow(
      expect.objectContaining({ statusCode: 400 }),
    );
  });

  it('KAYNAK ÇİVİSİ: kural TEK YERDE, İKİ yüzey de oradan geçer', () => {
    // Kopyalanan kural bir gün ayrışır: biri sertleşince öteki eski kuralı
    // sessizce uygulamaya devam eder.
    for (const rel of [
      'src/features/user/user.mapper.ts',        // KAYIT anı
      'src/features/user/identity-claim.service.ts', // isim TÖRENİ
    ]) {
      expect(oku(rel)).toContain('assertUsernameAllowed(');
    }
    // Ve kural yüzeylerde YENİDEN yazılmamış olmalı.
    for (const rel of [
      'src/features/user/user.mapper.ts',
      'src/features/user/identity-claim.service.ts',
    ]) {
      expect(oku(rel)).not.toContain('isProfane(');
    }
  });
});
