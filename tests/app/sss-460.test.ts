/**
 * #460 — cryptohighway.app SSS (4 soru, EN + TR) + «App Store'da ücretsiz».
 * Reader 2026-11-27 «bende bekleyen her şeyi onaylıyorum.» (ONAY-PAKETI-2026-11-26 C1–C4/S1–S4).
 * Yasak sözler (KARAR 52 Canlı dil) cevaplarda yok; «ücretsiz» cümlesi onaylı bayt.
 */
import { renderLanding, faqOf } from '../../src/features/app/landing.route';

const FREE = {
  en: 'Yes. CryptoHighway is free on the App Store, with optional in-app purchases.',
  tr: "Evet. CryptoHighway App Store'da ücretsiz; isteğe bağlı uygulama içi satın almalar var.",
} as const;

describe('#460 SSS', () => {
  for (const lang of ['en', 'tr'] as const) {
    it(`${lang}: 4 soru, ücretsiz cümlesi sayfada ve JSON-LD'de, yasak söz yok`, () => {
      const faq = faqOf(lang);
      expect(faq).toHaveLength(4);
      const html = renderLanding(lang);
      for (const f of faq) expect(html).toContain(`<strong>${f.q}</strong><br>${f.a}`);
      expect(faq[1].a.startsWith(FREE[lang])).toBe(true);
      expect(html).toContain(`${FREE[lang]}</div>`);
      expect(html).toContain('"@type":"FAQPage"');
      const tum = faq.map((f) => f.q + f.a).join(' ');
      expect(tum).not.toMatch(/simulat|simüle|fake|sahte|no real money|gerçek para yoktur/i);
    });
  }
});
