/**
 * Y-09 — resolveLocale + legal.route dil seçimi (2026-08-14).
 *
 * Sözleşme: içerik dönen uçlarda dil sırası
 *   1. açık `?lang=` parametresi (kullanıcının sayfadaki bilinçli seçimi)
 *   2. `Accept-Language` başlığı (uygulamanın beyan ettiği dil, prefix'le)
 *   3. EN (bilinmeyen dil uydurulmaz)
 *
 * Mutasyon kanıtları (uygulandı → tam bu testler kırıldı → geri alındı):
 *   - resolveLocale'de `=== 'tr'` → `=== 'en'` çevrilirse başlık testleri kırılır.
 *   - pickLang'ta `return req.locale ?? 'en'` satırı `return 'en'` yapılırsa
 *     yalnız başlık-tabanlı TR testleri kırılır (query testleri yaşar).
 *   - pickLang'ta query kontrolü silinirse "query başlığı yener" kırılır.
 *
 * Uçlar auth istemez, DB'ye dokunmaz — reset/seed gerekmez.
 */
import app from '../../src/app';
import request from 'supertest';

const TR_MARKER = 'Gizlilik Politikası';
const EN_MARKER = 'Privacy Policy';

describe('Y-09 resolveLocale — Accept-Language → içerik dili', () => {
  it('Accept-Language: tr-TR → Türkçe sayfa', async () => {
    const res = await request(app).get('/privacy').set('Accept-Language', 'tr-TR');
    expect(res.status).toBe(200);
    expect(res.text).toContain(TR_MARKER);
  });

  it('Accept-Language: tr-CY → prefix merdiveni bölgeyi yok sayar, Türkçe', async () => {
    const res = await request(app).get('/privacy').set('Accept-Language', 'tr-CY,en;q=0.8');
    expect(res.status).toBe(200);
    expect(res.text).toContain(TR_MARKER);
  });

  it('Accept-Language: en-US → İngilizce sayfa', async () => {
    const res = await request(app).get('/privacy').set('Accept-Language', 'en-US');
    expect(res.status).toBe(200);
    expect(res.text).toContain(EN_MARKER);
    expect(res.text).not.toContain(TR_MARKER);
  });

  it('bilinmeyen dil (de-DE) → uydurma eşleme yok, İngilizce', async () => {
    const res = await request(app).get('/privacy').set('Accept-Language', 'de-DE');
    expect(res.status).toBe(200);
    expect(res.text).toContain(EN_MARKER);
    expect(res.text).not.toContain(TR_MARKER);
  });

  it('başlıksız istek → İngilizce (eski davranış korunur)', async () => {
    const res = await request(app).get('/terms');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Terms of Use');
  });

  it('?lang=tr başlıktaki İngilizceyi YENER (sayfadaki dil düğmesi)', async () => {
    const res = await request(app).get('/privacy?lang=tr').set('Accept-Language', 'en-US');
    expect(res.status).toBe(200);
    expect(res.text).toContain(TR_MARKER);
  });

  it('?lang=en başlıktaki Türkçeyi YENER — TR telefonda English düğmesi çalışır', async () => {
    const res = await request(app).get('/privacy?lang=en').set('Accept-Language', 'tr-TR');
    expect(res.status).toBe(200);
    expect(res.text).toContain(EN_MARKER);
    expect(res.text).not.toContain(TR_MARKER);
  });
});
