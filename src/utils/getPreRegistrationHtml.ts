// src/features/pre-registration/pre-registration.mail.ts
import { escape } from 'html-escaper';

type GetPreRegistrationHtmlParams = {
  email: string;
  verifyUrl: string; // tam link (GET /verify?email=&token=)
  brandName?: string; // opsiyonel
  supportEmail?: string; // opsiyonel
};

export function getPreRegistrationHtml(params: GetPreRegistrationHtmlParams) {
  const brand = params.brandName ?? 'CryptoHighway';
  const support = params.supportEmail ?? 'support@cryptohighway.app';
  const safeEmail = escape(params.email);
  const safeUrl = escape(params.verifyUrl);

  const subject = `${brand} — Confirm your pre-registration`;

  const text = [
    `Hi,`,
    ``,
    `Please confirm your pre-registration for ${brand}.`,
    `Click the link below or paste it into your browser:`,
    `${params.verifyUrl}`,
    ``,
    `If you didn’t request this, you can safely ignore this email.`,
    ``,
    `— ${brand} Team`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escape(subject)}</title>
    <style>
      /* Basit, inline dostu stiller */
      body { margin:0; padding:0; background:#f6f8fa; }
      .wrap { width:100%; background:#f6f8fa; padding:24px 0; }
      .card {
        max-width:600px; margin:0 auto; background:#ffffff;
        border-radius:12px; padding:28px; font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;
        color:#0f172a; line-height:1.6; border:1px solid #e5e7eb;
      }
      h1 { margin:0 0 12px; font-size:20px; }
      p { margin:0 0 12px; }
      .btn {
        display:inline-block; padding:12px 18px; border-radius:10px; text-decoration:none; 
        background:#111827; color:#ffffff; font-weight:600;
      }
      .muted { color:#6b7280; font-size:12px; }
      .divider { height:1px; background:#e5e7eb; margin:20px 0; }
      .code {
        word-break:break-all; background:#f9fafb; border:1px solid #e5e7eb; border-radius:8px;
        padding:10px; font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace; font-size:12px;
      }
      @media (prefers-color-scheme: dark) {
        body { background:#0b0f14; }
        .card { background:#0f172a; color:#e5e7eb; border-color:#1f2937; }
        .btn { background:#2563eb; }
        .muted { color:#94a3b8; }
        .code { background:#0b1220; border-color:#1f2937; }
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="card">
        <h1>Confirm your pre-registration</h1>
        <p>Hello,</p>
        <p>Please confirm your pre-registration for <strong>${escape(brand)}</strong> with this email:</p>
        <p><strong>${safeEmail}</strong></p>
        <p style="margin-top:16px;margin-bottom:16px;">
          <a class="btn" href="${safeUrl}" target="_blank" rel="noopener">Confirm pre-registration</a>
        </p>
        <p class="muted">If the button doesn’t work, copy and paste this URL into your browser:</p>
        <div class="code">${safeUrl}</div>
        <div class="divider"></div>
        <p class="muted">
          If you didn’t request this, you can safely ignore this email. Need help?
          Contact us at <a href="mailto:${escape(support)}">${escape(support)}</a>.
        </p>
        <p class="muted">© ${new Date().getFullYear()} ${escape(brand)}. All rights reserved.</p>
      </div>
    </div>
  </body>
</html>`;

  return { subject, html, text };
}
