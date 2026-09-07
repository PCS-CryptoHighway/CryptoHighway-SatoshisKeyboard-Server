/**
 * HUKUKİ SAYFA KAPISI — `/privacy` ve `/terms` 200 DÖNMELİ (GEREK-0030 · 0123)
 *
 * ═══ NEDEN VAR — VE NİYE ŞİMDİ ═══════════════════════════════════════════
 * Uygulama ŞU AN İNCELEMEDE. App Store Connect formu bu İKİ adresi işaret
 * ediyor ve kuralın ihlal cümlesi kısa: *"Reviewer 404 görür → submission
 * OTOMATİK reddedilir."*
 *
 * Bu iki uç, bu depoda daha önce **CANLI 500 ÜRETTİ** — ve tam da inceleme
 * açıkken ([[feedback_cast_iddiadir]]: `as` denetlemez, SUSTURUR). Yani bu
 * teorik bir risk değil, YAŞANMIŞ bir olay.
 *
 * ⚠ VE KAPI YOKTU. `tests/app/site-pages.test.ts` derin sayfaları
 * (`/how` · `/honest` · `/founders`) 200'e karşı sınıyor ama `/privacy` ve
 * `/terms` O LİSTEDE DEĞİL. Anayasada GEREK-0030 ve GEREK-0123'ün
 * `mevcutKapi` alanı düpedüz "YOK" yazıyor.
 *
 * ═══ NİYE AĞA ÇIKMIYOR ═══════════════════════════════════════════════════
 * Ağ bağımlı bir nöbette *"sayfa sağlam"* ile *"ağ cevap vermedi"* AYNI
 * ŞEKLE sahiptir. Bu süit express uygulamasını KENDİ İÇİNDE ayağa kaldırır
 * (supertest) — ağ yok, ama 500 üreten kod yolu AYNI yol. Canlı adresin
 * gerçekten yayında olduğu AYRI bir ölçümdür ve bu dosya onu İDDİA ETMEZ.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 İki uç da 200 döner (404 ve 500 AYRI AYRI yakalanır).
 * 2. 🔴 Gövde BOŞ DEĞİL ve HTML — "200 ama boş sayfa" da reddedilir.
 * 3. 🔴 `?lang=tr` TÜRKÇE döner ve EN'e SESSİZCE düşmez.
 * 4. 🔴 Sayfa ASC'nin istediği çapaları taşır (sürüm + son güncelleme) —
 *       tarihsiz bir politika sayfası formu dolduramaz.
 * 5. 🔴 VAKUM: çapa kümesi boş olamaz; boş kümede her iddia doğrudur.
 */
import request from 'supertest';
import app from '../../src/app';
import {
  POLICY_VERSION,
  POLICY_LAST_UPDATED,
} from '../../src/features/app/legal.route';

const UCLAR = ['/privacy', '/terms'] as const;

/** Her ucun EN dalını ayırt eden, o sayfaya ÖZGÜ işaret. */
const EN_ISARET: Record<string, string> = {
  '/privacy': 'DATA WE COLLECT',
  '/terms': 'ACCEPTANCE AND PARTIES',
};
/** TR dalının işareti — EN ile ASLA aynı olamaz (sessiz düşüş yakalanır). */
const TR_ISARET: Record<string, string> = {
  '/privacy': 'TOPLANAN VERİLER',
  '/terms': 'KABUL VE TARAFLAR',
};

describe('hukuki sayfa kapısı — /privacy · /terms', () => {
  it('§5 · VAKUM: çapa kümeleri dolu ve EN/TR işaretleri AYRI', () => {
    expect(UCLAR.length).toBe(2);
    for (const u of UCLAR) {
      expect(EN_ISARET[u].length).toBeGreaterThan(3);
      expect(TR_ISARET[u].length).toBeGreaterThan(3);
      expect(EN_ISARET[u]).not.toBe(TR_ISARET[u]);
    }
    expect(POLICY_VERSION).toBeGreaterThanOrEqual(1);
    expect(POLICY_LAST_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each(UCLAR)('§1+§2 · %s → 200, HTML, BOŞ DEĞİL', async yol => {
    const res = await request(app).get(yol);
    // 404 ile 500 AYRI AYRI söylenir: biri "rota yok", öteki "kod patladı".
    expect(res.status).not.toBe(404);
    expect(res.status).not.toBe(500);
    expect(res.status).toBe(200);
    expect(String(res.headers['content-type'])).toContain('html');
    // "200 ama boş" da bir arızadır — reviewer boş sayfa görür.
    expect(res.text.length).toBeGreaterThan(2000);
    expect(res.text).toContain(EN_ISARET[yol]);
  });

  it.each(UCLAR)('§3 · %s?lang=tr TÜRKÇE döner, EN\'e SESSİZCE düşmez', async yol => {
    const res = await request(app).get(`${yol}?lang=tr`);
    expect(res.status).toBe(200);
    expect(res.text).toContain(TR_ISARET[yol]);
    // Sessiz düşüş kapısı: TR istenip EN gövdesi dönerse bu bir KUSURDUR.
    expect(res.text).not.toContain(EN_ISARET[yol]);
  });

  it.each(UCLAR)('§4 · %s ASC çapalarını taşır (sürüm + son güncelleme)', async yol => {
    const res = await request(app).get(yol);
    expect(res.text).toContain(POLICY_LAST_UPDATED);
    expect(res.text).toContain(String(POLICY_VERSION));
  });

  it('§1b · BİLİNMEYEN dil kodu 200 döner (500 DEĞİL) — girdi sunucuyu düşürmez', async () => {
    // `?lang=` dış girdidir; daraltılmamış bir cast burada 500 üretmişti.
    for (const kotu of ['xx', '../../etc', '', 'TR', 'tr-TR']) {
      const res = await request(app).get(`/privacy?lang=${encodeURIComponent(kotu)}`);
      expect(res.status).toBe(200);
      expect(res.text.length).toBeGreaterThan(2000);
    }
  });
});
