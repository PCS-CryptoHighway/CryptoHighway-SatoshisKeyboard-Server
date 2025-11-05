"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHtmlTemplate = void 0;
/**
 * E-posta doğrulama kodunu içeren HTML şablonunu üretir.
 *
 * @param code Gönderilecek doğrulama kodu (4 haneli)
 * @returns HTML string
 */
const getHtmlTemplate = (code) => {
    return `
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>CryptoHighway Doğrulama Kodu</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body {
      background-color: #f9fafb;
      font-family: Arial, sans-serif;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 40px auto;
      background-color: #ffffff;
      padding: 32px;
      border-radius: 12px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
    }
    .header {
      text-align: center;
      color: #111827;
      font-size: 22px;
      font-weight: bold;
    }
    .content {
      margin-top: 24px;
      color: #374151;
      font-size: 16px;
      line-height: 1.6;
    }
    .code-box {
      text-align: center;
      margin: 32px 0;
    }
    .code {
      display: inline-block;
      background-color: #f3f4f6;
      padding: 16px 24px;
      font-size: 24px;
      letter-spacing: 4px;
      font-weight: bold;
      color: #111827;
      border-radius: 8px;
      border: 1px solid #d1d5db;
    }
    .footer {
      margin-top: 32px;
      font-size: 14px;
      color: #9ca3af;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">CryptoHighway Hesabını Doğrula</div>
    <div class="content">
      <p>Merhaba,</p>
      <p>
        Aşağıda yer alan doğrulama kodunu kullanarak hesabını güvenli bir şekilde
        doğrulayabilirsin.
      </p>
      <div class="code-box">
        <div class="code">${code}</div>
      </div>
      <p>
        Eğer bu isteği sen yapmadıysan, lütfen bu e-postayı dikkate alma.
      </p>
      <p>Teşekkürler,<br />CryptoHighway Ekibi</p>
    </div>
    <div class="footer">
      Bu e-posta otomatik olarak gönderilmiştir, lütfen yanıtlamayınız.
    </div>
  </div>
</body>
</html>
`;
};
exports.getHtmlTemplate = getHtmlTemplate;
//# sourceMappingURL=getVerificationHtml.js.map