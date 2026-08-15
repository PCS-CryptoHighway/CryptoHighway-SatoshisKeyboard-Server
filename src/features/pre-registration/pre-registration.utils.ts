/**
 * Ön-kayıt e-posta şablonları — ZİNCİR ONARIMI (2026-08-15, skill §6).
 *
 * ESKİ KIRIK: landing EN-varsayılan ve kimlikli ses konuşurken mail YALNIZ
 * TR ve jenerik SaaS diliydi ("Lütfen ön kaydını onayla… — Ekibi", yeşil
 * #32D77E, Syne font; success maili "P1xelcrafts" imzalı). Bayrak-devri
 * ihlali: sayfa "your seat is counted" der, mail sözleşmeyi düşürürdü.
 *
 * YENİ SÖZLEŞME: iki dilli (EN varsayılan, TR — dil forma sayfanın kendisi
 * taşır: fetch Accept-Language → resolveLocale → buraya `lang`); ses ve
 * palet landing ile AYNI (cyan #2DD4A8 · zemin #031822 · mono); verify
 * butonu landing CTA'sının BİREBİR kendisi ("COUNT MY SEAT"/"KOLTUĞUMU
 * SAY") — oyuncu aynı düğmeye ikinci kez basar, zincir kopmaz. [K]
 * terimler her iki dilde EN: Gold · FOUNDER · 1. Kural cümlesi.
 */
import { escape } from 'html-escaper';

export type MailLang = 'en' | 'tr';

const COPY = {
  en: {
    verifySubject: 'Confirm your seat | CryptoHighway',
    verifyTitle: 'One tap — and you are counted.',
    verifyBody: (email: string) =>
      `You asked for a founder's seat. First 10,000 arrive with 3,000 Gold + full gear — confirm this address to be counted on the server:`,
    cta: 'COUNT MY SEAT',
    fallback: 'If the button does not work, paste this address into your browser:',
    verifyFooter: (brand: string) =>
      `You received this because someone used this address for pre-registration at ${brand}. If it was not you, ignore this mail.`,
    successSubject: 'Your seat is counted | CryptoHighway',
    successTitle: 'Counted.',
    successBody: (email: string) =>
      `This address is on the founder ledger: ${email}. When the gates open, you will hear it here first. Until then, the First Rule stands:`,
    firstRule: 'It is going to hurt more.',
    siteCta: 'BACK TO THE SITE',
  },
  tr: {
    verifySubject: 'Koltuğunu onayla | CryptoHighway',
    verifyTitle: 'Bir dokunuş — ve sayılıyorsun.',
    verifyBody: (email: string) =>
      `Kurucu koltuğu istedin. İlk 10.000, 3.000 Gold + tam teçhizatla gelir — sunucuda sayılmak için bu adresi onayla:`,
    cta: 'KOLTUĞUMU SAY',
    fallback: 'Buton çalışmazsa bu adresi tarayıcına yapıştır:',
    verifyFooter: (brand: string) =>
      `Bu e-posta, birisi bu adresi ${brand} ön kaydı için kullandığı için gönderildi. Sen değilsen bu mesajı yok sayabilirsin.`,
    successSubject: 'Koltuğun sayıldı | CryptoHighway',
    successTitle: 'Sayıldın.',
    successBody: (email: string) =>
      `Bu adres kurucu defterinde: ${email}. Kapılar açıldığında ilk buradan duyacaksın. O zamana dek 1. Kural geçerli:`,
    firstRule: 'It is going to hurt more.',
    siteCta: 'SİTEYE DÖN',
  },
} as const;

// Landing paleti (landing.route.ts ile aynı) — e-posta istemcileri için inline.
const P = {
  bg: '#031822',
  card: '#0a2230',
  line: '#1f3440',
  cyan: '#2DD4A8',
  text: '#dbe7ee',
  muted: '#7d95a3',
  mono: "ui-monospace,'SF Mono',Menlo,Consolas,monospace",
};

function shell(inner: string, title: string): string {
  return `<!doctype html>
<html>
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>${escape(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:${P.bg};">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${P.bg};">
      <tr><td align="center" style="padding:24px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px;background:${P.card};border-radius:14px;border:1px solid ${P.line};">
          <tr><td style="height:5px;background:${P.cyan};border-radius:14px 14px 0 0;"></td></tr>
          ${inner}
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

function button(href: string, label: string): string {
  return `<tr><td align="left" style="padding:8px 24px 22px 24px;">
    <a href="${href}"
       style="display:inline-block;background:${P.cyan};color:#03231a;text-decoration:none;
              font-family:${P.mono};font-size:14px;font-weight:800;letter-spacing:1.5px;
              padding:14px 22px;border-radius:10px;">
      ${escape(label)}
    </a>
  </td></tr>`;
}

type GetPreRegistrationHtmlParams = {
  email: string;
  verifyUrl: string;
  brandName?: string;
  supportEmail?: string;
  lang?: MailLang;
};

export function getPreRegistrationHtml(params: GetPreRegistrationHtmlParams) {
  const brand = params.brandName ?? 'CryptoHighway';
  const lang: MailLang = params.lang === 'tr' ? 'tr' : 'en';
  const c = COPY[lang];
  const safeEmail = escape(params.email);
  const safeUrl = escape(params.verifyUrl);

  const subject = c.verifySubject;
  const text = [
    c.verifyTitle,
    '',
    c.verifyBody(params.email),
    params.email,
    '',
    `${c.cta}: ${params.verifyUrl}`,
    '',
    c.fallback,
    params.verifyUrl,
  ].join('\n');

  const inner = `
    <tr><td style="padding:26px 24px 6px 24px;font-family:${P.mono};color:${P.cyan};">
      <h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:800;letter-spacing:.3px;">${escape(c.verifyTitle)}</h1>
    </td></tr>
    <tr><td style="padding:6px 24px 6px 24px;font-family:${P.mono};color:${P.text};font-size:14px;line-height:1.7;">
      ${escape(c.verifyBody(params.email))}
      <br><span style="color:${P.cyan};word-break:break-all;">${safeEmail}</span>
    </td></tr>
    ${button(safeUrl, c.cta)}
    <tr><td style="padding:0 24px 8px 24px;font-family:${P.mono};color:${P.muted};font-size:12px;line-height:1.6;">
      ${escape(c.fallback)}
    </td></tr>
    <tr><td style="padding:0 24px 22px 24px;">
      <div style="font-family:${P.mono};font-size:11px;line-height:1.5;color:${P.text};background:${P.bg};border:1px solid ${P.line};border-radius:10px;padding:12px;word-break:break-all;overflow-wrap:anywhere;">${safeUrl}</div>
    </td></tr>
    <tr><td style="padding:0 24px 22px 24px;font-family:${P.mono};color:${P.muted};font-size:11px;line-height:1.5;">
      ${escape(c.verifyFooter(brand))}
    </td></tr>`;

  return { subject, html: shell(inner, c.verifySubject), text };
}

type GetPreRegistrationSuccessHtmlParams = {
  email: string;
  siteUrl?: string;
  brandName?: string;
  unsubscribeUrl?: string;
  lang?: MailLang;
};

export function getPreRegistrationSuccessHtml(params: GetPreRegistrationSuccessHtmlParams) {
  const brand = params.brandName ?? 'CryptoHighway';
  const site = params.siteUrl ?? 'https://cryptohighway.app';
  const lang: MailLang = params.lang === 'tr' ? 'tr' : 'en';
  const c = COPY[lang];
  const safeSite = escape(site);

  const subject = c.successSubject;
  const text = [
    c.successTitle,
    '',
    c.successBody(params.email),
    c.firstRule,
    '',
    `${c.siteCta}: ${site}`,
  ].join('\n');

  const inner = `
    <tr><td style="padding:26px 24px 6px 24px;font-family:${P.mono};color:${P.cyan};">
      <h1 style="margin:0;font-size:24px;line-height:1.3;font-weight:800;letter-spacing:.3px;">${escape(c.successTitle)}</h1>
    </td></tr>
    <tr><td style="padding:6px 24px 4px 24px;font-family:${P.mono};color:${P.text};font-size:14px;line-height:1.7;">
      ${escape(c.successBody(params.email))}
    </td></tr>
    <tr><td style="padding:2px 24px 14px 24px;font-family:${P.mono};color:${P.cyan};font-size:15px;font-weight:800;letter-spacing:.4px;">
      ${escape(c.firstRule)}
    </td></tr>
    ${button(safeSite, c.siteCta)}
    <tr><td style="padding:0 24px 22px 24px;font-family:${P.mono};color:${P.muted};font-size:11px;line-height:1.5;">
      ${escape(brand)} · ${safeSite}
    </td></tr>`;

  return { subject, html: shell(inner, c.successSubject), text };
}
