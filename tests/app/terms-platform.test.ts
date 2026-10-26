/**
 * ŞARTLAR SAYFASI PLATFORMA GÖRE (Blok 474 · onay 117 Y-4, 2026-10-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * App Store EULA URL'si `https://api.cryptohighway.app/terms` (iOS
 * `AppStoreSubmission/app-store-metadata.md:31-32`). Ölçüldü: sayfa §5'te
 * Android/Google Play maddesini (onay 103 S6) iOS okuyucusuna da gösteriyordu.
 * Feragatteki kural (Blok 448, Apple Guideline 2.3.10 emsali) buraya da
 * uygulanır: platform bilgisi yoksa Apple-only; `?platform=android` ya da
 * `X-Client-Platform: android` onaylı maddeyi gösterir. Onaylı baytlar
 * değişmez — yalnız seçilir.
 *
 * Sözleşme:
 *  T1 Platform yok · `ios` · `web` · tanınmayan · dizi → EN+TR sayfada
 *     Google Play / Android 0; Apple maddesi duruyor.
 *  T2 `?platform=android` → onaylı Android maddesi bayt bayt
 *     (EN a890b6469f2e · TR c82c1d90a015); farkın tamamı Blok 482 H3'te.
 *  T3 Aynı seçim `X-Client-Platform: android` başlığıyla.
 *  T4 Kaynak dizi (`TERMS_EN/TR`) değişmez: Android maddesi kaynakta tam bir
 *     kez durur (sürüm özeti `POLICY_CONTENT_HASH` aynı kalır).
 *  T5 Önbellek platforma göre ayrışır (`Vary: X-Client-Platform`); dil düğmesi
 *     Android seçimini korur.
 */
import { createHash } from 'crypto';
import request from 'supertest';
import app from '../../src/app';
import { TERMS_EN, TERMS_TR, TERMS_ANDROID_MADDESI } from '../../src/features/app/legal.route';

const sha12 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);
const ANDROID = /Google Play|Android/;

/** `<p>` gövdesindeki madde satırları (`<br>` ile bölünür), HTML kaçışı çözülür. */
function maddeler(html: string): string[] {
  return html
    .split('<br>')
    .map((s) => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').trim());
}

describe('/terms — abonelik maddesi platforma göre', () => {
  it.each([
    ['yok', ''],
    ['ios', 'platform=ios'],
    ['web', 'platform=web'],
    ['tanınmayan', 'platform=beos'],
    ['dizi', 'platform=android&platform=ios'],
  ])('T1 platform %s → Google Play / Android 0, Apple maddesi var (EN+TR)', async (_ad, q) => {
    for (const dil of ['', 'lang=tr']) {
      const qs = [dil, q].filter(Boolean).join('&');
      const res = await request(app).get(`/terms${qs ? `?${qs}` : ''}`);
      expect(res.status).toBe(200);
      expect(res.text).not.toMatch(ANDROID);
      expect(res.text).toMatch(/Apple (Account|Hesab)/);
    }
  });

  it('T2 ?platform=android → onaylı Android maddesi bayt bayt; fark yalnız o madde', async () => {
    for (const [dil, lang, sha] of [['en', '', 'a890b6469f2e'], ['tr', 'lang=tr&', 'c82c1d90a015']] as const) {
      const android = maddeler((await request(app).get(`/terms?${lang}platform=android`)).text);
      const apple = maddeler((await request(app).get(`/terms?${lang}platform=ios`)).text);
      const madde = TERMS_ANDROID_MADDESI[dil];
      expect(sha12(madde)).toBe(sha);
      expect(android.filter((s) => s === madde)).toHaveLength(1);
      // Blok 482: fark artık §4/§6/§7 Android eşlerini de taşır; tam fark
      // `terms-android-482.test.ts` H3'te. §5 maddesi farkın içinde, Apple sayfasında yok.
      const fark = android.filter((s) => !apple.includes(s));
      expect(fark).toContain(madde);
      expect(apple).not.toContain(madde);
    }
  });

  it('T3 X-Client-Platform: android başlığı da seçer', async () => {
    const res = await request(app).get('/terms?lang=tr').set('X-Client-Platform', 'android');
    expect(maddeler(res.text)).toContain(TERMS_ANDROID_MADDESI.tr);
  });

  it('T4 kaynak dizi değişmez: Android maddesi TERMS_EN/TR §5 içinde tam bir kez', () => {
    for (const [secs, madde] of [[TERMS_EN, TERMS_ANDROID_MADDESI.en], [TERMS_TR, TERMS_ANDROID_MADDESI.tr]] as const) {
      const bes = secs.find((s) => s.number === '5.')!;
      expect(bes.content.split('\n').filter((s) => s === madde)).toHaveLength(1);
      expect(JSON.stringify(secs).split(madde).length - 1).toBe(1);
    }
  });

  it('T5 Vary: X-Client-Platform; Android sayfasının dil düğmesi platformu korur', async () => {
    const res = await request(app).get('/terms?platform=android');
    expect(res.headers.vary ?? '').toMatch(/X-Client-Platform/i);
    expect(res.text).toContain('href="/terms?lang=tr&amp;platform=android"');
    const tr = await request(app).get('/terms?lang=tr&platform=android');
    expect(tr.text).toContain('href="/terms?platform=android"');
    const ios = await request(app).get('/terms');
    expect(ios.text).toContain('href="/terms?lang=tr"');
  });
});
