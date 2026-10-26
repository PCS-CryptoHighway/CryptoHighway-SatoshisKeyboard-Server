/**
 * YAYINDAKİ KULLANIM ŞARTLARI ↔ UYGULAMANIN GERÇEĞİ (2026-08-19)
 *
 * ═══ NEDEN VAR: BAĞLAYICI BELGE YANLIŞ BEYAN VERİYORDU ═══════════════════
 * ASC formunda EULA/Terms URL'i olarak verilen `/terms` §3'ün son maddesi
 * birebir şunu diyordu:
 *
 *     "Marketplace. Any in-game player marketplace is disabled at launch."
 *
 * ÜÇ bağımsız kaynak bunun yanlış olduğunu söylüyordu:
 *   1. `app.ts` → `app.use('/marketplace', marketplaceRouter)` — HİÇBİR flag
 *      arkasında değil; kendi yorumu "gating it makes the entire Terminal
 *      item flow dead" diyor.
 *   2. `disclaimer.config.ts` ilk-açılış modali — oyuncunun KAPATAMADIĞI
 *      metin — Gold'u "the player marketplace" ile birlikte anlatıyor.
 *   3. `AppStoreSubmission/review-notes.md §8` — "the in-game player
 *      marketplace is ENABLED in this build".
 *
 * Yani reviewer, Terms'te "yok" yazan özelliği varsayılan iniş sekmesinde
 * çalışır hâlde görüyordu. Bu bir üslup farkı değil: aynı submission iki
 * karşıt gerçek sunuyor. Üstelik "hiçbir şey uygulamadan çıkamaz" savunması
 * da o özelliğin VAR olduğunu kabul etmeyi gerektiriyor — belge onu inkâr
 * ettiği sürece savunma da çöküyordu.
 *
 * ÇİVİLENEN: belge özelliği İNKÂR EDEMEZ; compliance iddiası (gerçek para
 * yok / dışarı çıkamaz) özelliğin VARLIĞI üzerinden kurulur.
 */
import app from '../../src/app';
import request from 'supertest';

const DILLER: Array<[string, string]> = [
  ['', 'EN'],
  ['?lang=tr', 'TR'],
];

describe('/terms — pazar yeri maddesi gerçeği söyler', () => {
  it.each(DILLER)('%s (%s): "devre dışı" İDDİASI YOK', async q => {
    const res = await request(app).get(`/terms${q}`);
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('marketplace is disabled at launch');
    expect(res.text).not.toContain('pazar yeri lansmanda devre dışıdır');
  });

  it.each(DILLER)('%s (%s): pazar yerinin VARLIĞI ve sınırı yazılı', async (q, dil) => {
    const res = await request(app).get(`/terms${q}`);
    if (dil === 'EN') {
      expect(res.text).toContain('• Marketplace. The App includes an in-game marketplace');
      expect(res.text).toContain('in-game currency only');
      // Compliance iddiası özelliğin VARLIĞI üzerinden kurulur.
      expect(res.text).toContain('nothing bought or sold there can leave the App');
    } else {
      expect(res.text).toContain('• Pazar. Uygulama,'); // Blok 482 · KARAR 78
      expect(res.text).toContain('oyun-içi para birimiyle');
      expect(res.text).toContain('Uygulamadan çıkamaz');
    }
  });

  it('🔴 belge ile SUNUCU aynı şeyi söylüyor — pazar canlıysa madde de öyle demeli', async () => {
    // Kapı bir metin testi DEĞİL: gerçeği koddan okur. `/marketplace` bir
    // flag arkasına alınırsa bu test BİLEREK kırılır ve metnin de geri
    // alınmasını zorlar — iki taraf birlikte hareket eder.
    const pazarCanli = (await request(app).get('/marketplace/pairs')).status !== 404;
    const terms = (await request(app).get('/terms')).text;
    if (pazarCanli) {
      expect(terms).toContain('• Marketplace. The App includes an in-game marketplace');
      expect(terms).not.toContain('disabled at launch');
    }
  });
});
