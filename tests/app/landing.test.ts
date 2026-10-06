/**
 * cryptohighway.app açılış sayfası (2026-08-15).
 * Sözleşme: GET / → EN varsayılan; Accept-Language tr → TR; ?lang= yener.
 * Sayfa pre-registration formunu relative uca bağlar (aynı-origin proxy).
 * Mutasyon kanıtları: landing mount'u kaldırılırsa hepsi düşer (kök 401'e
 * döner); COPY.tr silinirse TR testleri düşer; form action değişirse
 * form testi düşer.
 */
import app from '../../src/app';
import request from 'supertest';

const EN_MARKER = 'Real prices. Virtual money. Real discipline.';
const TR_MARKER = 'Gerçek fiyatlar. Sanal para. Gerçek disiplin.';

describe('landing — kök sayfa', () => {
  it('GET / → 200, EN varsayılan, 1. Kural kancası sayfada', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain(EN_MARKER);
    expect(res.text).toContain('It is going to hurt more.');
  });

  it('Accept-Language: tr-TR → Türkçe sayfa', async () => {
    const res = await request(app).get('/').set('Accept-Language', 'tr-TR');
    expect(res.status).toBe(200);
    expect(res.text).toContain(TR_MARKER);
  });

  it('?lang=en başlıktaki Türkçeyi yener', async () => {
    const res = await request(app).get('/?lang=en').set('Accept-Language', 'tr-TR');
    expect(res.text).toContain(EN_MARKER);
    expect(res.text).not.toContain(TR_MARKER);
  });

  it('form gerçek uca bağlı: /pre-registrations/request', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain("fetch('/pre-registrations/request'");
  });

  it('verify dönüşü: ?verified=1 onay mesajı sayfada gömülü', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('your seat is counted');
  });

  it('paylaşım hijyeni: og:image + twitter kartı + favicon', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('og:image');
    expect(res.text).toContain('https://cryptohighway.app/og.png');
    expect(res.text).toContain('summary_large_image');
    expect(res.text).toContain("rel=\"icon\"");
  });

  // 🔴 2026-09-17: oyun 2026-09-15'te App Store'a çıktı; "incelemede" cümlesi
  // bayatladı ve sayfadaki her paylaşım bağlantısı oraya iniyordu. İddia
  // yayın durumuna çevrildi (21.269).
  it('dürüstlük şeridi: no real money + App Store yayın durumu', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('No real money');
    expect(res.text).toContain('Live on the App Store');
    expect(res.text).toContain('apps.apple.com/app/id6758083635');
  });
});
