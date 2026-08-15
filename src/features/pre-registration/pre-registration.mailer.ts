// src/features/pre-registration/pre-registration.mailer.ts
import transporter from '../../core/config/transporter'; // senin transporter yolu
import { getPreRegistrationSuccessHtml, getPreRegistrationHtml } from './pre-registration.utils';

const VERIFY_BASE_URL = process.env.PREREG_VERIFY_URL!;
// Örn: "https://api.cryptohighway.app/pre-registrations/verify" (GET endpoint)

const MAIL_FROM = process.env.MAIL_FROM || '"CryptoHighway" <no-reply@cryptohighway.app>';
const BRAND_NAME = process.env.BRAND_NAME || 'CryptoHighway';
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'support@cryptohighway.app';

export async function sendPreRegistrationEmail(email: string, token: string, lang: 'en' | 'tr' = 'en') {
  // Linki GET olarak üret: /verify?email=...&token=...&lang=...
  // (lang verify handler'ına taşınır → success maili + landing dönüşü aynı dilde)
  const verifyUrl = `${VERIFY_BASE_URL}?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}&lang=${lang}`;

  const { subject, html, text } = getPreRegistrationHtml({
    email,
    verifyUrl,
    brandName: BRAND_NAME,
    supportEmail: SUPPORT_EMAIL,
    lang,
  });

  const info = await transporter.sendMail({
    from: MAIL_FROM,
    to: email,
    subject,
    html,
    text,
  });

  return info; // messageId vb. loglayabilirsin
}

export async function sendPreRegistrationSuccessEmail(email: string, lang: 'en' | 'tr' = 'en') {
  const { subject, html, text } = getPreRegistrationSuccessHtml({
    email,
    lang,
    siteUrl: process.env.SITE_URL || 'https://cryptohighway.app',
    brandName: 'CryptoHighway',
    // unsubscribeUrl: 'https://cryptohighway.app/unsubscribe?...', // varsa
  });

  const info = await transporter.sendMail({
    to: email,
    subject,
    html,
    text,
    // Marka tutarlılığı (zincir onarımı): 'P1xelcrafts' imzası temizlendi.
    from: MAIL_FROM,
  });

  return info;
}
