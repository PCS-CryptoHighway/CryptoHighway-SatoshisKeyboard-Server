// src/features/app/legal.route.ts
//
// Apple App Store Connect form'una verilen public Privacy Policy + Terms URL'leri.
// Metinler iOS app içindeki PrivacyPolicySheet.swift + TermsOfUseSheet.swift'in
// kanonik kopyasıdır. Default English (Apple primary storefront language);
// ?lang=tr query parametresi Türkçe sürümü döner.
//
// Mount:
//   GET /privacy       → English HTML
//   GET /privacy?lang=tr → Turkish HTML
//   GET /terms         → English HTML
//   GET /terms?lang=tr → Turkish HTML
//
// Auth gerektirmez (Apple Review reviewer'lar token olmadan erişebilmeli).

import { Router, Request, Response } from 'express';

const router = Router();

const COMPANY_LEGAL_NAME = 'PCS YAZILIM ORGANIZASYON LİMİTED ŞİRKETİ';
const COMPANY_DISPLAY_NAME = 'PCS Yazılım ve Organizasyon LTD. ŞTİ.';
const SUPPORT_EMAIL = 'support@cryptohighway.app';
const COMPANY_ADDRESS = 'HALKALI MERKEZ MAH. HALKALI CAD. NO:281/24 İÇ KAPI NO: 53 KÜÇÜKÇEKMECE / İSTANBUL';
const LAST_UPDATED = '2026-01-23';

interface Section {
  number: string;
  title: string;
  content: string;
}

// ─────────────────────────────────────────────────────────────
// Privacy Policy — English (mirrors PrivacyPolicySheet.enSections)
// ─────────────────────────────────────────────────────────────
const PRIVACY_EN: Section[] = [
  {
    number: '1.',
    title: 'INTRODUCTION',
    content: `This Privacy Policy describes how ${COMPANY_DISPLAY_NAME} ("Company") collects and uses data within the CryptoHighway mobile app.`,
  },
  {
    number: '2.',
    title: 'DATA COLLECTED',
    content: `In line with our Data Safety declaration we collect:

A. Personal Information
• Name and Email Address: collected for Account Management and App Functionality.
• User Identifiers: unique identifiers tied to your account.
• Other Information: details you provide in your profile.

B. Device or Other Identifiers
• Device IDs: collected for App Functionality, security, and push notification delivery.`,
  },
  {
    number: '3.',
    title: 'PURPOSE OF DATA USE',
    content: `Collected data is processed for these primary purposes:
• App Functionality: providing core features, saving your progress, running the simulation.
• Account Management: verifying your identity, creating your account, managing preferences.
• Security: preventing fraud and cheating.`,
  },
  {
    number: '4.',
    title: 'DATA SHARING',
    content: `Your personal data is never sold to third parties. Data may be shared only with technical infrastructure providers (e.g. Firebase, Cloud Servers) required for App Functionality.`,
  },
  {
    number: '5.',
    title: 'DATA RETENTION AND DELETION',
    content: `Your data is stored for as long as you use the app. From the Settings menu, the "Delete Account" option lets you request deletion of your account and associated data. Upon request your data is permanently removed from our servers.`,
  },
  {
    number: '6.',
    title: 'SECURITY',
    content: `Industry-standard security measures (HTTPS/SSL encryption) are used to protect your data.`,
  },
  {
    number: '7.',
    title: 'CONTACT',
    content: `For privacy-related questions:

Company: ${COMPANY_LEGAL_NAME}
Email: ${SUPPORT_EMAIL}
Address: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// Privacy Policy — Turkish (mirrors PrivacyPolicySheet.trSections)
// ─────────────────────────────────────────────────────────────
const PRIVACY_TR: Section[] = [
  {
    number: '1.',
    title: 'GİRİŞ',
    content: `Bu Gizlilik Politikası, ${COMPANY_DISPLAY_NAME} ("Şirket") tarafından geliştirilen CryptoHighway mobil uygulamasında verilerin nasıl toplandığını ve kullanıldığını açıklar.`,
  },
  {
    number: '2.',
    title: 'TOPLANAN VERİLER',
    content: `Veri Güvenliği beyanımıza uygun olarak aşağıdaki veri türlerini toplamaktayız:

A. Kişisel Bilgiler
• Ad ve E-posta Adresi: Hesap Yönetimi ve Uygulama İşlevselliği için toplanır.
• Kullanıcı Kimlikleri: Hesabınızla ilişkilendirilen benzersiz tanımlayıcılar.
• Diğer Bilgiler: Profiliniz için sağladığınız ek bilgiler.

B. Cihaz veya Diğer Kimlikler
• Cihaz Kimlikleri: Uygulama İşlevselliği, güvenlik ve bildirim gönderimi için toplanır.`,
  },
  {
    number: '3.',
    title: 'VERİLERİN KULLANIM AMACI',
    content: `Toplanan veriler şu temel amaçlarla işlenmektedir:
• Uygulama İşlevselliği: Oyunun temel özelliklerini sunmak, ilerlemenizi kaydetmek ve simülasyonu çalıştırmak.
• Hesap Yönetimi: Kimliğinizi doğrulamak, hesabınızı oluşturmak ve tercihlerinizi yönetmek.
• Güvenlik: Hile ve dolandırıcılığı önlemek.`,
  },
  {
    number: '4.',
    title: 'VERİLERİN PAYLAŞIMI',
    content: `Kişisel verileriniz kesinlikle üçüncü taraflara satılmaz. Veriler, yalnızca Uygulama İşlevselliği için gerekli olan teknik altyapı sağlayıcıları (örn. Firebase, Bulut Sunucular) ile paylaşılabilir.`,
  },
  {
    number: '5.',
    title: 'VERİ SAKLAMA VE SİLME',
    content: `Verileriniz, uygulamayı kullandığınız süre boyunca saklanır. Ayarlar menüsündeki "Hesabı Sil" seçeneği ile hesabınızın ve ilişkili verilerin silinmesini talep edebilirsiniz. Talep üzerine verileriniz sunucularımızdan kalıcı olarak silinir.`,
  },
  {
    number: '6.',
    title: 'GÜVENLİK',
    content: `Verilerinizi korumak için endüstri standardı güvenlik önlemleri (HTTPS/SSL şifreleme) kullanılmaktadır.`,
  },
  {
    number: '7.',
    title: 'İLETİŞİM',
    content: `Gizlilik ile ilgili sorularınız için:

Şirket Ünvanı: ${COMPANY_LEGAL_NAME}
E-posta: ${SUPPORT_EMAIL}
Adres: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// Terms of Use — English (mirrors TermsOfUseSheet.enSections)
// ─────────────────────────────────────────────────────────────
const TERMS_EN: Section[] = [
  {
    number: '1.',
    title: 'INTRODUCTION AND PARTIES',
    content: `These Terms of Use ("Terms") govern the use of the CryptoHighway mobile app ("App" or "Service") developed and operated by ${COMPANY_LEGAL_NAME} ("Company").

By downloading the App, creating an account, or using it, you confirm that you have read, understood, and accepted these Terms and our Privacy Policy.`,
  },
  {
    number: '2.',
    title: 'SERVICE DESCRIPTION AND GAME STRUCTURE',
    content: `CryptoHighway is a mobile strategy game with various mini-games and activities. Players progress by making strategic decisions in a virtual environment.

The app uses two virtual units: "Gold" and "P1X". Users can earn these units through in-game activities or acquire them via in-app purchases. These units are used for in-game mechanics and to spend on in-game items.`,
  },
  {
    number: '3.',
    title: 'VIRTUAL ASSETS, VIRTUAL CURRENCY AND OWNERSHIP',
    content: `A. No Real-World Monetary Value
All "P1X", "Gold" and wallet balances inside the app are entirely fictional, in-game virtual values. These units have NO monetary equivalent or validity in the real world.

B. Crypto Market Data Display
Some sections of the app may display market data for Bitcoin (BTC) or other cryptocurrencies fetched from public APIs (e.g. CoinGecko). This data is for simulation and visual purposes only. The user acknowledges that this display does not give them ownership of any real Bitcoin or cryptocurrency, that the Company holds no real cryptocurrency on the user's behalf, and that no real trading occurs inside the app.

C. No Cash-Out
None of the Virtual Currency or Virtual Items earned or purchased inside the app can be converted into real money, real cryptocurrency, or any security. They cannot be transferred outside the app, refunded, or sold.

D. License Right
In-app purchases made by the user with real money grant the user only a limited, revocable, non-transferable license to use the relevant virtual content within the App. Ownership rights remain with the Company at all times.`,
  },
  {
    number: '4.',
    title: 'GAME MECHANICS AND VIRTUAL ECONOMY',
    content: `This app is a fully virtual gameplay experience. In-game currencies (P1X, Gold) and items hold no real-world value. In-game buy-and-sell mechanics are entirely part of the gameplay experience and are unrelated to real financial transactions.`,
  },
  {
    number: '5.',
    title: 'USER ACCOUNT AND PROHIBITED ACTIVITIES',
    content: `A. Account Security
The user is solely responsible for the security of their account information and for all transactions made through their account.

B. Prohibited Actions
Detection of the following actions may result in permanent account closure:
• Using app exploits, cheats, bots, or automation to gain unfair advantages.
• Attempting to sell in-app virtual units (Gold/P1X) to third parties for real money (Real World Trading).
• Manipulating the system to alter simulation data.`,
  },
  {
    number: '6.',
    title: 'WARRANTY DISCLAIMER AND LIABILITY LIMIT',
    content: `The app is provided "as-is". The Company does not warrant flawlessness regarding technical errors, server outages, or data losses (including virtual balance errors). To the extent permitted by law, the Company is not liable for any damages arising from the loss of in-game virtual assets.`,
  },
  {
    number: '7.',
    title: 'IN-APP PURCHASES AND REFUNDS',
    content: `In-app purchases are made through Apple App Store and Google Play Store payment systems. Refund requests are subject to the refund policy of the relevant store. The Company does not issue direct cash refunds at its own initiative.`,
  },
  {
    number: '8.',
    title: 'CHANGES AND TERMINATION',
    content: `The Company reserves the right to update these Terms at any time. If the user violates these Terms, the Company has the right to suspend or delete the user's account and seize their virtual assets without prior notice.`,
  },
  {
    number: '9.',
    title: 'GOVERNING JURISDICTION',
    content: `In the resolution of any disputes arising from these Terms, the laws of the Republic of Türkiye apply, and the courts and execution offices of Istanbul are competent.`,
  },
  {
    number: '10.',
    title: 'CONTACT',
    content: `For app-related support, suggestions, and complaints:

Company: ${COMPANY_LEGAL_NAME}
Email: ${SUPPORT_EMAIL}
Address: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// Terms of Use — Turkish (mirrors TermsOfUseSheet.trSections)
// ─────────────────────────────────────────────────────────────
const TERMS_TR: Section[] = [
  {
    number: '1.',
    title: 'GİRİŞ VE TARAFLAR',
    content: `Bu Kullanım Şartları ve Koşulları ("Şartlar"), ${COMPANY_LEGAL_NAME} ("Şirket") tarafından geliştirilen ve işletilen CryptoHighway mobil uygulamasının ("Uygulama" veya "Hizmet") kullanımını düzenler.

Uygulamayı indirerek, hesap oluşturarak veya kullanarak; bu Şartları ve Gizlilik Politikamızı okuduğunuzu, anladığınızı ve kabul ettiğinizi beyan edersiniz.`,
  },
  {
    number: '2.',
    title: 'HİZMETİN TANIMI VE OYUN YAPISI',
    content: `CryptoHighway, çeşitli mini oyunlar ve aktiviteler içeren bir mobil strateji oyunudur. Oyuncular sanal bir ortamda stratejik kararlar alarak ilerler.

Uygulama içerisinde iki temel sanal birim bulunmaktadır: "Gold" ve "P1X". Kullanıcılar bu birimleri oyun içi aktivitelerle kazanabilir veya uygulama içi satın alma yoluyla edinebilirler. Bu birimler, oyun içi mekaniklerde kullanılır ve oyun içi öğeler (Itemler) satın almak için harcanır.`,
  },
  {
    number: '3.',
    title: 'SANAL VARLIKLAR, SANAL PARA VE MÜLKİYET',
    content: `A. Gerçek Parasal Değeri Yoktur
Uygulama içindeki "P1X", "Gold" ve cüzdan bakiyesinde gösterilen tüm birimler tamamen kurgusal, oyun içi sanal değerlerdir. Bu birimlerin gerçek dünyada bir nakdi karşılığı veya herhangi bir geçerliliği YOKTUR.

B. Kripto Piyasa Verisi Gösterimi
Uygulamanın bazı bölümlerinde Bitcoin (BTC) veya diğer kripto para birimlerine ait kamuya açık API'lerden alınan piyasa verileri (CoinGecko gibi) gösterilebilir. Bu veriler yalnızca simülasyon ve görsel amaçlıdır. Kullanıcı, bu gösterimin kendisine gerçek bir Bitcoin veya kripto para mülkiyeti kazandırmadığını, Şirket'in kullanıcı adına herhangi bir gerçek kripto para saklamadığını ve Uygulama içinde gerçek bir trade işlemi yapılmadığını kabul eder.

C. Nakde Çevrilemez (No Cash-Out)
Uygulama içerisinde kazanılan veya satın alınan hiçbir Sanal Para veya Sanal Eşya; gerçek paraya, gerçek kripto paraya veya herhangi bir menkul kıymete dönüştürülemez. Uygulama dışına transfer edilemez, iade edilemez ve satılamaz.

D. Lisans Hakkı
Kullanıcının gerçek parayla yaptığı uygulama içi satın alımlar, kullanıcıya yalnızca ilgili sanal içerikleri Uygulama dahilinde kullanması için sınırlı, geri alınabilir ve devredilemez bir lisans hakkı sağlar. Mülkiyet hakları daima Şirket'e aittir.`,
  },
  {
    number: '4.',
    title: 'OYUN MEKANİKLERİ VE SANAL EKONOMİ',
    content: `Bu uygulama tamamen sanal bir oyun deneyimidir. Oyun içi para birimleri (P1X, Gold) ve item'lar gerçek dünyada herhangi bir değer taşımaz. Oyun içi alım-satım mekanikleri tamamen oyun deneyiminin bir parçasıdır ve gerçek finansal işlemlerle ilişkisi yoktur.`,
  },
  {
    number: '5.',
    title: 'KULLANICI HESABI VE YASAKLI FAALİYETLER',
    content: `A. Hesap Güvenliği
Kullanıcı, hesap bilgilerinin güvenliğinden ve hesabı üzerinden gerçekleşen tüm işlemlerden bizzat sorumludur.

B. Yasaklı Eylemler
Aşağıdaki eylemlerin tespiti halinde hesap kalıcı olarak kapatılabilir:
• Uygulama açıkları, hile (cheat), bot veya otomasyon yazılımları kullanarak haksız kazanç sağlamak.
• Uygulama içi sanal birimleri (Gold/P1X) gerçek para karşılığında üçüncü şahıslara satmaya çalışmak (Real World Trading).
• Sistemi manipüle ederek simülasyon verilerini değiştirmeye çalışmak.`,
  },
  {
    number: '6.',
    title: 'GARANTİDEN FERAGAT VE SORUMLULUK SINIRI',
    content: `Uygulama "olduğu gibi" sunulmaktadır. Şirket; teknik hatalar, sunucu kesintileri veya veri kayıpları (sanal bakiye hataları dahil) konusunda kusursuzluk garantisi vermez. Hukukun izin verdiği ölçüde Şirket, oyun içi sanal varlıkların kaybından doğabilecek hiçbir zarardan sorumlu tutulamaz.`,
  },
  {
    number: '7.',
    title: 'UYGULAMA İÇİ SATIN ALIMLAR VE İADELER',
    content: `Uygulama içi satın alımlar, Apple App Store ve Google Play Store ödeme sistemleri üzerinden gerçekleştirilir. İade talepleri, ilgili mağazanın (Store) iade politikalarına tabidir. Şirket, kendi inisiyatifiyle doğrudan nakit iadesi yapmaz.`,
  },
  {
    number: '8.',
    title: 'DEĞİŞİKLİKLER VE FESİH',
    content: `Şirket, bu şartları dilediği zaman güncelleme hakkını saklı tutar. Kullanıcının bu Şartları ihlal etmesi durumunda, Şirket önceden bildirimde bulunmaksızın kullanıcının hesabını askıya alma, silme ve sanal varlıklarına el koyma hakkına sahiptir.`,
  },
  {
    number: '9.',
    title: 'YETKİLİ MAHKEME',
    content: `Bu Şartlardan doğabilecek her türlü ihtilafın çözümünde, Türkiye Cumhuriyeti Kanunları geçerli olup, İstanbul Mahkemeleri ve İcra Daireleri yetkilidir.`,
  },
  {
    number: '10.',
    title: 'İLETİŞİM',
    content: `Uygulama ile ilgili destek, öneri ve şikayetleriniz için:

Şirket Ünvanı: ${COMPANY_LEGAL_NAME}
E-posta: ${SUPPORT_EMAIL}
Adres: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// HTML render
// ─────────────────────────────────────────────────────────────
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHtml(opts: {
  pageTitle: string;
  headerTitle: string;
  lastUpdatedLabel: string;
  sections: Section[];
  lang: 'en' | 'tr';
  altLangUrl: string;
  altLangLabel: string;
}): string {
  const sectionsHtml = opts.sections
    .map(
      (sec) => `
    <section class="section">
      <h2><span class="num">${escapeHtml(sec.number)}</span> ${escapeHtml(sec.title)}</h2>
      <p>${escapeHtml(sec.content).replace(/\n/g, '<br>')}</p>
    </section>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${opts.lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="index, follow">
<title>${escapeHtml(opts.pageTitle)} — CryptoHighway</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#0b1220;color:#e6e9ef;line-height:1.6;padding:32px 16px;max-width:760px;margin:0 auto}
  header{border-bottom:1px solid rgba(255,255,255,.12);padding-bottom:20px;margin-bottom:28px}
  h1{font-size:28px;font-weight:700;color:#fff;margin-bottom:6px}
  .meta{font-size:13px;color:#8a93a6}
  .lang-switch{display:inline-block;margin-top:12px;font-size:13px;color:#7ab8ff;text-decoration:none;border:1px solid rgba(122,184,255,.3);padding:6px 12px;border-radius:6px}
  .lang-switch:hover{background:rgba(122,184,255,.08)}
  .section{margin-bottom:24px}
  h2{font-size:16px;font-weight:600;color:#fff;margin-bottom:10px;display:flex;gap:8px}
  .num{color:#7ab8ff}
  p{font-size:14px;color:#c5cad6;white-space:normal}
  footer{margin-top:48px;padding-top:20px;border-top:1px solid rgba(255,255,255,.08);font-size:12px;color:#6b7180;text-align:center}
</style>
</head>
<body>
<header>
  <h1>${escapeHtml(opts.headerTitle)}</h1>
  <div class="meta">${escapeHtml(opts.lastUpdatedLabel)}</div>
  <a class="lang-switch" href="${opts.altLangUrl}">${escapeHtml(opts.altLangLabel)}</a>
</header>
${sectionsHtml}
<footer>
  © ${new Date().getFullYear()} ${escapeHtml(COMPANY_LEGAL_NAME)}
</footer>
</body>
</html>`;
}

function pickLang(req: Request): 'en' | 'tr' {
  const q = (req.query.lang as string | undefined)?.toLowerCase();
  return q === 'tr' ? 'tr' : 'en';
}

// ─────────────────────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────────────────────
router.get('/privacy', (req: Request, res: Response) => {
  const lang = pickLang(req);
  const html = lang === 'tr'
    ? renderHtml({
        pageTitle: 'Gizlilik Politikası',
        headerTitle: 'Gizlilik Politikası',
        lastUpdatedLabel: `Son Güncelleme: ${LAST_UPDATED}`,
        sections: PRIVACY_TR,
        lang: 'tr',
        altLangUrl: '/privacy',
        altLangLabel: 'English',
      })
    : renderHtml({
        pageTitle: 'Privacy Policy',
        headerTitle: 'Privacy Policy',
        lastUpdatedLabel: `Last Updated: ${LAST_UPDATED}`,
        sections: PRIVACY_EN,
        lang: 'en',
        altLangUrl: '/privacy?lang=tr',
        altLangLabel: 'Türkçe',
      });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(html);
});

router.get('/terms', (req: Request, res: Response) => {
  const lang = pickLang(req);
  const html = lang === 'tr'
    ? renderHtml({
        pageTitle: 'Kullanım Şartları',
        headerTitle: 'Kullanım Şartları ve Koşulları',
        lastUpdatedLabel: `Son Güncelleme: ${LAST_UPDATED}`,
        sections: TERMS_TR,
        lang: 'tr',
        altLangUrl: '/terms',
        altLangLabel: 'English',
      })
    : renderHtml({
        pageTitle: 'Terms of Use',
        headerTitle: 'Terms of Use',
        lastUpdatedLabel: `Last Updated: ${LAST_UPDATED}`,
        sections: TERMS_EN,
        lang: 'en',
        altLangUrl: '/terms?lang=tr',
        altLangLabel: 'Türkçe',
      });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(html);
});

export default router;
