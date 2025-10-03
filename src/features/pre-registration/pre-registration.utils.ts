import { escape } from 'html-escaper';

type GetPreRegistrationSuccessHtmlParams = {
  email: string;
  siteUrl?: string; // default: https://cryptohighway.app
  brandName?: string; // default: CryptoHighway
  unsubscribeUrl?: string; // opsiyonel (şablonda yorum satırı)
};

export function getPreRegistrationSuccessHtml(params: GetPreRegistrationSuccessHtmlParams) {
  const brand = params.brandName ?? 'CryptoHighway';
  const site = params.siteUrl ?? 'https://cryptohighway.app';

  const safeEmail = escape(params.email);
  const safeSite = escape(site);
  const safeBrand = escape(brand);

  const subject = `Kayıt kabul edildi | ${safeBrand}`;

  const text = [
    `Merhaba,`,
    ``,
    `${safeBrand} için ön kaydın onaylandı. Aşağıdaki e-posta ile listeye eklendin:`,
    params.email,
    ``,
    `Sıradaki adımlar:`,
    `• Erken erişim/duyuru başladığında sana e-posta göndereceğiz.`,
    `• Önemli güncellemeleri kaçırmamak için siteyi ziyaret edebilirsin: ${site}`,
    ``,
    `— ${brand} Ekibi`,
  ].join('\n');

  const html = `<!doctype html>
<html>
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>Kayıt kabul edildi</title>
  </head>
  <body style="margin:0;padding:0;background:#0b0f14;">
    <!-- Wrapper -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#0b0f14;">
      <tr>
        <td align="center" style="padding:24px;">
          <!-- Card -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px;background:#121821;border-radius:16px;border:1px solid #1f2732;">
            <tr>
              <td style="height:6px;background:#32D77E;border-radius:16px 16px 0 0;"></td>
            </tr>

            <!-- Title -->
            <tr>
              <td style="padding:28px 24px 8px 24px;font-family:'Syne',Arial,sans-serif;color:#e8edf3;">
                <h1 style="margin:0 0 10px 0;font-size:24px;line-height:1.3;font-weight:800;letter-spacing:.2px;color:#ffffff;">
                  Kayıt kabul edildi
                </h1>
              </td>
            </tr>

            <!-- Intro -->
            <tr>
              <td style="padding:0 24px 6px 24px;font-family:'Syne',Arial,sans-serif;color:#c7d0db;font-size:15px;line-height:1.7;">
                Merhaba,
              </td>
            </tr>
            <tr>
              <td style="padding:0 24px 16px 24px;font-family:'Syne',Arial,sans-serif;color:#c7d0db;font-size:15px;line-height:1.7;">
                <strong style="color:#ffffff;">${safeBrand}</strong> için ön kaydın başarıyla onaylandı.
                Aşağıdaki e-posta adresi ile listemize eklendin:
                <br>
                <a href="mailto:${safeEmail}" style="color:#8ab4ff;text-decoration:underline;word-break:break-all;">${safeEmail}</a>
              </td>
            </tr>

            <!-- What next -->
            <tr>
              <td style="padding:0 24px 8px 24px;font-family:'Syne',Arial,sans-serif;color:#c7d0db;font-size:15px;line-height:1.7;">
                Sıradaki adımlar:
              </td>
            </tr>
            <tr>
              <td style="padding:0 24px 4px 40px;font-family:'Syne',Arial,sans-serif;color:#9fb0c6;font-size:14px;line-height:1.7;">
                • Erken erişim/tanıtım başladığında sana e-posta göndereceğiz.<br>
                • Önemli güncellemeleri kaçırmamak için web sitemizi yer imlerine ekleyebilirsin.
              </td>
            </tr>

            <!-- Button -->
            <tr>
              <td align="left" style="padding:16px 24px 22px 24px;">
                <!--[if mso]>
                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${safeSite}" arcsize="20%" stroke="f" fillcolor="#32D77E" style="height:48px;v-text-anchor:middle;width:220px;">
                  <w:anchorlock/>
                  <center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:700;">
                    Siteyi ziyaret et
                  </center>
                </v:roundrect>
                <![endif]-->
                <!--[if !mso]><!-- -->
                <a href="${safeSite}"
                   style="display:inline-block;background:#32D77E;color:#ffffff;text-decoration:none;
                          font-family:'Syne',Arial,sans-serif;font-size:16px;font-weight:800;
                          padding:14px 18px;border-radius:14px;box-shadow:0 2px 0 rgba(0,0,0,.05);">
                  Siteyi ziyaret et
                </a>
                <!--<![endif]-->
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:8px 24px 24px 24px;font-family:'Syne',Arial,sans-serif;color:#5b6b7f;font-size:12px;line-height:1.6;">
                Bu mesajı beklemiyorduysan görmezden gelebilirsin.
                <!-- <br>Abonelikten çıkmak istersen <a href="${escape(params.unsubscribeUrl ?? '')}" style="color:#8ab4ff;">buraya tıkla</a>. -->
              </td>
            </tr>
          </table>
          <!-- /Card -->
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
}

type GetPreRegistrationHtmlParams = {
  email: string;
  verifyUrl: string; // tam link (GET /verify?email=&token=)
  brandName?: string; // opsiyonel
  supportEmail?: string; // opsiyonel (bu şablonda kullanılmıyor ama interface'i koruyoruz)
};

export function getPreRegistrationHtml(params: GetPreRegistrationHtmlParams) {
  const brand = params.brandName ?? 'CryptoHighway';
  const safeEmail = escape(params.email);
  const safeUrl = escape(params.verifyUrl);

  // Konu başlığı TR
  const subject = `Ön kaydını onayla | ${brand}`;

  // Plain-text fallback
  const text = [
    `Merhaba,`,
    ``,
    `${brand} için ön kaydını aşağıdaki bağlantı ile onayla:`,
    params.verifyUrl,
    ``,
    `Buton çalışmazsa linki tarayıcına kopyalayıp yapıştır.`,
    ``,
    `— ${brand} Ekibi`,
  ].join('\n');

  // Yeni HTML şablonu (yalnızca tasarım değişti; link & email aynen korunur)
  const html = `<!doctype html>
<html>
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>Ön kaydını onayla</title>
  </head>
  <body style="margin:0;padding:0;background:#0b0f14;">
    <!-- Wrapper -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#0b0f14;">
      <tr>
        <td align="center" style="padding:24px;">
          <!-- Card -->
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px;background:#121821;border-radius:16px;border:1px solid #1f2732;">
            <tr>
              <td style="height:6px;background:#32D77E;border-radius:16px 16px 0 0;"></td>
            </tr>
            <tr>
              <td style="padding:28px 24px 8px 24px;font-family:'Syne',Arial,sans-serif;color:#e8edf3;">
                <h1 style="margin:0 0 10px 0;font-size:24px;line-height:1.3;font-weight:800;letter-spacing:.2px;color:#ffffff;">
                  Ön kaydını onayla
                </h1>
              </td>
            </tr>

            <tr>
              <td style="padding:0 24px 6px 24px;font-family:'Syne',Arial,sans-serif;color:#c7d0db;font-size:15px;line-height:1.7;">
                Merhaba,
              </td>
            </tr>

            <tr>
              <td style="padding:0 24px 18px 24px;font-family:'Syne',Arial,sans-serif;color:#c7d0db;font-size:15px;line-height:1.7;">
                Lütfen <strong style="color:#ffffff;">${escape(brand)}</strong> için ön kaydını şu e-posta ile onayla:
                <br>
                <a href="mailto:${safeEmail}" style="color:#8ab4ff;text-decoration:underline;word-break:break-all;">${safeEmail}</a>
              </td>
            </tr>

            <!-- Button -->
            <tr>
              <td align="left" style="padding:8px 24px 22px 24px;">
                <!--[if mso]>
                <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${safeUrl}" arcsize="20%" stroke="f" fillcolor="#F3F4F6" style="height:48px;v-text-anchor:middle;width:260px;">
                  <w:anchorlock/>
                  <center style="color:#111827;font-family:Arial,sans-serif;font-size:16px;font-weight:700;">
                    Ön kaydı onayla
                  </center>
                </v:roundrect>
                <![endif]-->
                <!--[if !mso]><!-- -->
                <a href="${safeUrl}"
                   style="display:inline-block;background:#F3F4F6;color:#111827;text-decoration:none;
                          font-family:'Syne',Arial,sans-serif;font-size:16px;font-weight:800;
                          padding:14px 18px;border-radius:14px;box-shadow:0 2px 0 rgba(0,0,0,.05);">
                  Ön kaydı onayla
                </a>
                <!--<![endif]-->
              </td>
            </tr>

            <!-- Fallback URL box -->
            <tr>
              <td style="padding:0 24px 12px 24px;font-family:'Syne',Arial,sans-serif;color:#9fb0c6;font-size:13px;line-height:1.6;">
                Buton çalışmazsa, bu adresi tarayıcına kopyalayıp yapıştır:
              </td>
            </tr>
            <tr>
              <td style="padding:0 24px 24px 24px;">
                <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;
                            color:#cfe0f1;background:#0e141c;border:1px solid #1f2732;border-radius:12px;
                            padding:12px;word-break:break-all;overflow-wrap:anywhere;">
                  ${safeUrl}
                </div>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:8px 24px 24px 24px;font-family:'Syne',Arial,sans-serif;color:#5b6b7f;font-size:12px;line-height:1.5;">
                Bu e-posta, birisi bu adresi ${escape(brand)}’de ön kayıt için kullandığı için gönderildi.
                Sen değilsen, bu mesajı yok sayabilirsin.
              </td>
            </tr>
          </table>
          <!-- /Card -->
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
}
