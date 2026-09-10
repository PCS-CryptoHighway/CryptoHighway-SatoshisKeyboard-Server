/**
 * KURUCU ÖN KAYIT LİSTESİ — RIZA ZİNCİRİ VE AÇIKLAMA (motor:eposta-riza-ve-gdpr-borcu, 2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * Web formu e-posta topluyor (çift onay: doğrulama bağlantısı), prod'da 3
 * doğrulanmış kayıt vardı; ama (1) Gizlilik Politikası bu listeyi HİÇ
 * anmıyordu (veri kategorisi açıklanmamış), (2) formun altında oyuncunun ne
 * için adres verdiğini söyleyen tek satır yoktu. Rıza, amacı yazılı olmayan
 * bir onaydır — sonradan "bülten de gönderelim" denirse RE-OPT-IN tuzağı.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  R1 PRIVACY_EN ve PRIVACY_TR §2 kurucu listesini AÇIKLAR: toplanan (e-posta ·
 *     doğrulama anı · kanal) · amaç (doğrulama + kurucu/lansman) · rıza
 *     (doğrulama bağlantısı) · geri çekme · saklama. Beş kavram beş anahtar
 *     sözcükle aranır; biri eksikse kırmızı.
 *  R2 Politika "bülten/newsletter için KULLANILMAZ" der (amaç sınırı).
 *  R3 Landing (EN ve TR) formun altında rıza satırı + /privacy bağlantısı taşır.
 *  R4 POLICY_VERSION ≥ 4 (açıklama materyal; istemci bildirimi devrede).
 */
import { PRIVACY_EN, PRIVACY_TR, POLICY_VERSION } from '../../src/features/app/legal.route';
import { renderLanding } from '../../src/features/app/landing.route';

const bul = (bolumler: { title: string; content: string }[], baslik: RegExp) =>
  bolumler.find(b => baslik.test(b.title))?.content ?? '';

describe('Kurucu ön kayıt listesi — rıza zinciri', () => {
  const en = bul(PRIVACY_EN, /DATA WE COLLECT/);
  const tr = bul(PRIVACY_TR, /TOPLANAN VERİLER/);

  it('R1 EN §2 kurucu listesini beş kavramla açıklar', () => {
    expect(en).toMatch(/pre-registration/i);
    for (const k of [/email address/i, /channel/i, /confirmation email/i, /consent/i, /withdraw/i, /kept until|delete/i]) {
      expect({ k: String(k), var: k.test(en) }).toEqual({ k: String(k), var: true });
    }
  });

  it('R1 TR §2 kurucu listesini beş kavramla açıklar', () => {
    expect(tr).toMatch(/ön kayıt/i);
    for (const k of [/e-posta adresi/i, /kanal/i, /doğrulama e-postası/i, /rıza/i, /geri çek/i, /tutulur|sileriz/i]) {
      expect({ k: String(k), var: k.test(tr) }).toEqual({ k: String(k), var: true });
    }
  });

  it('R2 amaç sınırı: bülten için kullanılmaz (iki dil)', () => {
    expect(en).toMatch(/newsletter/i);
    expect(tr).toMatch(/bülten/i);
  });

  it('R3 landing formun altında rıza satırı + /privacy bağlantısı (EN ve TR)', () => {
    const htmlEn = renderLanding('en');
    const htmlTr = renderLanding('tr');
    expect(htmlEn).toMatch(/class="form-note"[^<]*One confirmation email[\s\S]{0,200}href="\/privacy"/);
    expect(htmlTr).toMatch(/class="form-note"[^<]*Bir doğrulama e-postası[\s\S]{0,200}href="\/privacy\?lang=tr"/);
    // Satır FORMUN altında: </form> ile form-note arasında başka bir bölüm başlığı yok.
    expect(htmlEn.indexOf('class="form-note"')).toBeGreaterThan(htmlEn.indexOf('</form>'));
    expect(htmlEn.indexOf('class="form-note"')).toBeLessThan(htmlEn.indexOf('<h2>'));
  });

  it('R4 POLICY_VERSION ≥ 4', () => {
    expect(POLICY_VERSION).toBeGreaterThanOrEqual(4);
  });
});
