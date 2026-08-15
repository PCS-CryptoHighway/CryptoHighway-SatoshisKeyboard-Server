/**
 * Zincir onarımı (2026-08-15): mail şablonları iki dilli + landing sesiyle.
 * Mutasyon kanıtları: COPY.tr silinirse TR testleri düşer; CTA metni
 * değişirse landing-CTA-aynılığı testi düşer; verifyUrl şablondan düşerse
 * link testi düşer.
 */
import {
  getPreRegistrationHtml,
  getPreRegistrationSuccessHtml,
} from '../../src/features/pre-registration/pre-registration.utils';

const URL =
  'https://api.cryptohighway.app/pre-registrations/verify?email=a%40b.c&token=deadbeef&lang=tr';

describe('pre-registration mail şablonları — dil + ses zinciri', () => {
  it('EN varsayılan: konu + landing CTA birebir (COUNT MY SEAT)', () => {
    const m = getPreRegistrationHtml({ email: 'a@b.c', verifyUrl: URL });
    expect(m.subject).toContain('Confirm your seat');
    expect(m.html).toContain('COUNT MY SEAT');
    expect(m.html).toContain('3,000 Gold');
  });

  it('TR: konu + CTA (KOLTUĞUMU SAY) + kurucu vaadi', () => {
    const m = getPreRegistrationHtml({ email: 'a@b.c', verifyUrl: URL, lang: 'tr' });
    expect(m.subject).toContain('Koltuğunu onayla');
    expect(m.html).toContain('KOLTUĞUMU SAY');
    expect(m.html).toContain('3.000 Gold');
  });

  it('verify linki HTML ve text gövdesinde korunur', () => {
    const m = getPreRegistrationHtml({ email: 'a@b.c', verifyUrl: URL, lang: 'tr' });
    expect(m.html).toContain('token=deadbeef');
    expect(m.text).toContain('token=deadbeef');
  });

  it('success: 1. Kural [K] her iki dilde EN cümledir', () => {
    for (const lang of ['en', 'tr'] as const) {
      const m = getPreRegistrationSuccessHtml({ email: 'a@b.c', lang });
      expect(m.html).toContain('It is going to hurt more.');
    }
  });

  it('success TR: Sayıldın + kurucu defteri', () => {
    const m = getPreRegistrationSuccessHtml({ email: 'a@b.c', lang: 'tr' });
    expect(m.subject).toContain('Koltuğun sayıldı');
    expect(m.html).toContain('kurucu defterinde');
  });
});
