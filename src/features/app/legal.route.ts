// src/features/app/legal.route.ts
//
// Apple App Store Connect form'una verilen public Privacy Policy + Terms URL'leri.
// Bu sayfalar submission'ın KANONİK public yasal metinleridir (Apple Review reviewer
// token olmadan erişir). iOS app içindeki PrivacyPolicySheet.swift +
// TermsOfUseSheet.swift bunların özet/uygulama-içi karşılığıdır ve bu metinlerle
// tutarlı tutulmalıdır. Default English (Apple primary storefront language);
// ?lang=tr query parametresi Türkçe sürümü döner.
//
// Mount:
//   GET /privacy        → English HTML
//   GET /privacy?lang=tr → Turkish HTML
//   GET /terms          → English HTML
//   GET /terms?lang=tr  → Turkish HTML
//   GET /terms?platform=android (ya da X-Client-Platform: android) → §4/§5/§6/§7 Android eşleriyle (Blok 482)
//
// Auth gerektirmez (Apple Review reviewer'lar token olmadan erişebilmeli).

import { Router, Request, Response } from 'express';
// TEK KAYNAK: `?lang=` ayrıştırması iki yerde ayrı yazılmıştı ve İKİSİ DE
// tekrarlı parametrede 500 üretiyordu. Artık tek yerden okunuyor.
import { langParam } from './site.shell';
import { istemciPlatformu, IstemciPlatform } from './disclaimer.config';

const router = Router();

// NOT: Şirketin Ticaret Sicil'deki tam tescilli adı kullanıcı tarafından teyit
// edilecek; teyit gelince yalnızca bu sabit güncellenir.
const COMPANY_LEGAL_NAME = 'PCS YAZILIM ORGANIZASYON LİMİTED ŞİRKETİ';
const COMPANY_DISPLAY_NAME = 'PCS Yazılım Organizasyon Limited Şirketi';
const SUPPORT_EMAIL = 'support@cryptohighway.app';
const COMPANY_ADDRESS = 'HALKALI MERKEZ MAH. HALKALI CAD. NO:281/24 İÇ KAPI NO: 53 KÜÇÜKÇEKMECE / İSTANBUL';
const APPLE_EULA_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
// 2026-08-06 — anonim tanı + ilk-oturum ölçümü + oturum bütünlüğü bölümü
// eklendi (iOS FunnelTelemetry.swift). Metin değişince bu tarih de değişir.
// 2026-08-09 — iade-tüketim beyanı bölümü (§4): Apple CONSUMPTION_REQUEST
// cevaplayıcısının rıza zemini. APPLE_CONSUMPTION_CONSENT=1 flip'i bu metnin
// yayında olmasına bağlıdır (consumption.service.ts DÜRÜSTLÜK KAPISI).
// ⚠ BELGE DEĞİŞİRSE BU TARİH DE DEĞİŞİR — bayat tarih, bayat sözleşme demektir
// ve reviewer iki farklı belge görürse hangisinin bağlayıcı olduğunu sormaz,
// reddeder. (2026-08-19: §3 pazar maddesi gerçeğe getirildi.)
/**
 * 🔴 POLİTİKA SÜRÜMÜ VE TAZELİĞİ (2026-08-21, envanter [94])
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * §11/§14 şunu taahhüt ediyor: *"When we make material changes, we will
 * update the 'Last Updated' date … and, where appropriate, notify you
 * within the App."* Ölçüldü (2026-08-21):
 *   · `POLICY_VERSION` / `policyVersion` → İKİ REPODA DA 0 isabet, yani
 *     istemci "değişti mi" sorusunu SORAMIYORDU; bildirim kurulamazdı.
 *   · `LAST_UPDATED` ELLE güncelleniyordu ve UNUTULDU: dosya 2026-08-21'de
 *     değişti (VERİ SAKLAMA bölümü genişletildi) ama tarih hâlâ 08-19'du.
 *     Taahhüdün BİRİNCİ yarısı canlı olarak ihlal ediliyordu.
 *
 * ═══ MEKANİZMA ═══════════════════════════════════════════════════════════
 * `POLICY_CONTENT_HASH` dört bölüm dizisinin (PRIVACY_EN/TR + TERMS_EN/TR)
 * içeriğinden türetilir. Nöbet (`tests/app/politika-surumu.test.ts`) onu
 * YENİDEN HESAPLAR: metin değişip hash güncellenmediyse süit KIRILIR ve
 * "sürüm/tarih gözden geçirilsin" der. Böylece unutmak İMKÂNSIZLAŞIR —
 * elle disipline güvenmek bu oturumda üç kez yetmedi.
 *
 * `POLICY_VERSION` otomatik ARTMAZ: "materyal değişiklik mi" bir insan
 * kararıdır (yazım düzeltmesi ≠ hak değişikliği). Nöbetin işi kararı
 * vermek değil, karar verilmeden değişikliğin SESSİZCE geçmesini önlemek.
 */
const LAST_UPDATED = '2026-11-27';

/**
 * İstemcinin karşılaştıracağı sürüm. ARTAN tamsayı.
 * v1 = bu mekanizmanın başlangıcı (2026-08-21). Önceki sürümler
 * numaralanmamıştı; bu yüzden istemci "bilinmeyen"i ARTIŞ saymaz —
 * ilk görüşte sessizce kaydeder (bkz. iOS tarafı).
 */
/**
 * ⬆ v1 → v2 (2026-08-31) — VE BU BİR İNSAN HÜKMÜDÜR, nöbetin çıktısı değil.
 *
 * Değişiklik: AC-1 ile anti-cheat işaretinin YANINA "onu hangi kural koydu"
 * bilgisi saklanmaya başlandı (7 gün, işaret kalkınca silinir). Bu bir yazım
 * düzeltmesi DEĞİL — **yeni bir saklanan veri kategorisi**, kullanıcıya bağlı
 * ve süreli. Saklanan yeni bir veri, oyuncunun BİLMESİ gereken bir şeydir
 * ⇒ MATERYAL ⇒ sürüm artar ve istemci bildirimi devreye girer.
 *
 * ⚠ Değişikliğin KENDİSİ oyuncunun lehine: sebep tam olarak *"neden did not
 * count?"* sorusunu cevaplamak için saklanıyor. Ama lehte olması onu
 * "sessizce geçebilir" yapmaz — bir gizlilik metni ancak SAYDIĞI kadar
 * doğrudur.
 */
// v3 (2026-09-05, F20 · 20.17): MetricKit çöküşünde kendi ikilimizin ≤5 sayısal kod
// ofseti eklendi (sembol/dosya/sistem çerçevesi yok) — yeni bir tanı verisi sınıfı =
// materyal değişiklik; istemci yeniden-onay perdesini gösterir.
// 2026-09-10 · v4 — §2.G kurucu ön kayıt listesi açıklandı (toplanan veri ·
// amaç · rıza · saklama). Yeni bir veri kategorisinin açıklanması MATERYAL:
// istemci bildirimi devreye girer. (motor:eposta-riza-ve-gdpr-borcu)
// 2026-09-25 · v5 — ilk açılış uyarısı 2.0 diliyle yeniden yazıldı (Reader
// "olur"; `disclaimer.config.ts`): P1X → sanal $, "simülasyon" → canlı veri +
// sanal para, işlem kuralları "oyunun yayımlanmış kuralları + Kaynak İzi".
// Oyuncunun kabul ettiği metin değişti ⇒ MATERYAL: modal yeniden açılır.
// Gizlilik/şartlar bölümleri DEĞİŞMEDİ (içerik hash'i aynı).
// 2026-10-07 · v6 — canlı dil (plan §0.3 satır 31; Reader 2026-10-06 "Live Data -
// Virtual $"): Gizlilik + Şartlar EN/TR'de "simulated/simülasyon/simüle" 20 yerde
// ne olduğunu söyleyen dile geçti (Live Data · Virtual $ / Canlı veri · Sanal $;
// oyun içi; sanal parayla). Hiçbir hak, yükümlülük, veri kategorisi eklenmedi ya
// da düşmedi. Aynı turda ilk açılış uyarısının OFFLINE maddesi inkâr cümlesinden
// ("never a simulated or replayed price") olanı söyleyen cümleye geçti. v5 emsali:
// oyuncunun kabul ettiği metnin SÖZÜ değişti ⇒ yeni metin bir kez gösterilir,
// kabul edilen metin ile ekrandaki metin tek gerçek kalır. Ders gerekçesi
// `Server/DURUM.md` 2026-10-07 girdisinde (Strategic Marketing, tam yol).
// Aynı gün, v6 yayınlanmadan (Reader 2026-10-07 "Şartlar §2'yi düzelt"): Şartlar
// §3 "Virtual currencies" maddesi gerçeğe çekildi — P1X adı → sanal $ (h.34) ve
// "earned only through gameplay" yerine sanal $'ın gerçek ücretsiz kaynakları
// (hesap bağlama başlangıç tutarı · oynama ödülleri · ödüllü reklam). "Never sold"
// ölçüldü ve doğru (hiçbir ürün sanal $ vermiyor). Sürüm 6'da kalır, hash güncel.
// 2026-10-22 · v6 kalır — Şartlar TR §5 «Gold, ekipman ve eşya» → «Gold, teçhizat ve eşya»
// (DERSLER KARAR 118 a + ek m: EN equipment rolü her yüzeyde «teçhizat»; Reader 10-22 15:2x hukuki
// metni orkestraya verdi; Blok 377). Eş anlamlı tek söz: hiçbir hak, yükümlülük, veri kategorisi
// eklenmedi ya da düşmedi; EN değişmedi. v6'nın 10-07 §3 düzeltmesi gibi yazım sınıfı → sürüm
// artmaz, tarih ve hash günceldir. Aynı turda feragatte aynı söz + «eşit seviye kurban» →
// «aynı seviye feda» (KARAR 96 + 104 a); feragat hash'e girmez.
// 2026-10-24 · v6 kalır — Blok 448 (Reader 10-22 hukuki metni orkestraya verdi; orkestra «ilerle»):
// Gizlilik TR + Şartlar TR «combo/combolar» → «kombo/kombolar» (DERSLER KARAR 69 b + c; tr-kombo
// nöbetinin üç hukuki istisnası kalktı). Şartlar §5 EN+TR'ye Android eşi eklendi: ödeme Google Play
// hesabına, yönetim/iptal Google Play Store › Profil › Ödemeler ve abonelikler › Abonelikler. Tek
// kaynak her platformda doğru söyler (KARAR 16 dersi: `/Users/Shared/Masters/ai-automation/
// Live-Captions&Screens/AI Automation/5. Previous AI Awareness Cycles/AI Workshops/Weekly Workshop/
// AI Agents/02-ALTYAZI.md` [990–1020 sn] «have one source of truth … from any platform»). Apple
// maddeleri aynen; hiçbir hak, yükümlülük, veri kategorisi eklenmedi ya da düşmedi (Play'de iptal
// zaten mümkündü, metin yalnız yolunu söylüyor) → yazım/açıklama sınıfı, sürüm artmaz; tarih ve
// hash günceldir. Feragatte OFFLINE → ÇEVRİMDIŞI (KARAR 58 a); feragat hash'e girmez.
// 2026-10-24 · v6 kalır — onay 103 SOR-1 (DERSLER KARAR 92 eki; orkestra local_a8e036a3): Gizlilik TR +
// Şartlar TR hitabı «siz» → «sen» + 2. tekil emir (S6 Android maddesi dahil); başlık «GİZLİLİK HAKLARIN».
// Hukuki anlam, madde sırası, satır sayısı ve EN aynen; üçüncü şahıs tanım cümleleri («Kullanıcı …») ve
// gerçek çoğul yok/kalır. Hitap yazım sınıfı → sürüm artmaz; hash günceldir.
// 2026-10-26 · v6 kalır — Blok 474 (onay 117 Y-4): `/terms` §5 Android maddesini yalnız Android'e
// gösterir (`termsPlatformaGore`); iOS/varsayılan okuyucu Apple maddeleriyle aynı sayfayı görür.
// Kaynak dizi, hak ve yükümlülük aynen; hash aynı → sürüm artmaz, tarih dosya değiştiği için günceldir.
// 2026-10-26 · v6 kalır — Blok 476 (onay 117 Y-5): TR gövdede söz kuralı — «ticaret» → «işlem»
// (KARAR 95/103), «drop'lar, tier'lar» → «düşüşler, kademeler» (KARAR 110 b · 59 c), İngilizce cins
// isim + kesme + ek 0 («token'ı», «backend'imiz», «cascade'i»; KARAR 121 b). Veri kategorisi, hak ve
// yükümlülük aynen; EN aynen → söz/yazım sınıfı, sürüm artmaz; hash günceldir.
// Onay 121 (3 DÜZELT): §2D push token cümlesi EN yapısına döndü · TERMS §3 pazar yeri «takasın» →
// «işlemin» (KARAR 95/103 e) · §8 «(Real World Trading)» → «(gerçek dünya işlemi)» (103 a). Aynı sınıf → v6.
// 2026-10-26 · v6 kalır — Blok 482 (onay 125 Y-1 + Y-2): Şartlar §4/§6/§7'ye §5 kalıbında Android eşi
// (Google Play Billing · Android cihazlar + Google Play Hizmet Şartları · Google Play iade politikası);
// yalnız `?platform=android` çıktısında Apple satırının yerini alır, iOS/varsayılan çıktı aynen. Blok 448
// emsali: hak ve yükümlülük her platformda aynı, metin yalnız o platformun gerçek yolunu söyler → açıklama
// sınıfı, sürüm artmaz. §3 ad sözü «Pazar» / "Marketplace" (KARAR 78); TR sayfa başlığı tek ad «Kullanım
// Şartları» (§1 tanımı; hash'e girmez). Hash günceldir.
// 2026-10-26 · v6 kalır — Blok 485 (onay 126 Y-1): §5 Apple ödeme maddeleri Android çıktısında düşer;
// yenileme maddesine Google Play eşi («… shown on Google Play unless you cancel it»; süre iddiası yok).
// iOS/varsayılan çıktı aynen; 482 ile aynı sınıf → sürüm artmaz. Hash günceldir.
// 2026-11-27 · v7 — §5 VERİ SAKLAMA'ya yeni madde (Reader 2026-11-27 «C3 olur»; sk-orkestra #382 KARAR 183 +
// #533): silinen hesabın abonelik / satın alma mağaza referansı ve hesap kimliksiz işlem kaydı kötüye kullanımı
// önlemek için kalır. Silmeden sonra saklanan veri kategorisinin açıklanması v2/v4 emsaliyle MATERYAL → sürüm
// artar, istemci bildirimi devreye girer. TR metin bağımsız okumadan geçti (KARAR 88 c). Hash günceldir.
export const POLICY_VERSION = 7;

/** Bkz. yukarıdaki blok. Nöbet bu değeri yeniden hesaplayıp karşılaştırır. */
export const POLICY_CONTENT_HASH = 'a6b58de35f53dbbd';

export const POLICY_LAST_UPDATED = LAST_UPDATED;

interface Section {
  number: string;
  title: string;
  /** Android çıktısında `title` yerine (Blok 482: §6 Apple EULA başlığı Android'de geçmez). */
  androidTitle?: string;
  content: string;
}

// ─────────────────────────────────────────────────────────────
// Privacy Policy — English
// ─────────────────────────────────────────────────────────────
export const PRIVACY_EN: Section[] = [
  {
    number: '1.',
    title: 'INTRODUCTION',
    content: `CryptoHighway is a crypto-trading-THEMED mobile game — not a real exchange and not a real-money service. All trading inside the app runs on live market data with virtual in-game currency only (Live Data · Virtual $). There is no real money, no real cryptocurrency, no cash-out, and no real-money trading between users. Real coin tickers (such as BTC, ETH, SOL) and live prices may be displayed for an authentic feel, but every transaction in the game is virtual. Nothing in the app is financial advice.

This Privacy Policy explains how ${COMPANY_DISPLAY_NAME} ("Company", "we", "us") collects, uses, shares, and protects information when you use the CryptoHighway mobile app (bundle id com.pcs.cryptohighway, the "App"). By using the App you agree to the practices described here.`,
  },
  {
    number: '2.',
    title: 'DATA WE COLLECT',
    content: `We collect only the data needed to operate the game, save your progress, and process in-app purchases.

A. Account identity
• Email address and a unique user identifier (UID) used to create and manage your account and sign you in.
• Profile details you choose to provide, such as a display name.

B. Gameplay data
• Your in-game progress, including LFA (Laser Focus Again) scores, combos, drops, tiers, streaks, and leaderboard standing.
• Your in-game trading activity and virtual in-game currency balance. These figures represent virtual game state only and have no real-world monetary value.
• In-app settings and preferences.

C. Purchase records
• Records of in-app purchases, such as which product was bought and the corresponding virtual benefit granted. In-app purchases are processed by Apple through StoreKit; we never receive or store your full payment-card details.

D. Device and push token
• A device push notification token and related device identifiers, used to deliver push notifications and support app functionality and security.

E. Usage analytics (first-party only)
• In-app usage events — such as which screens you view, which game features you use, session identifiers, app version, and platform — linked to your user identifier.
• These events are sent only to our own servers and are used to understand how the game is played, balance the in-game economy, improve features, and fix problems.
• We use no third-party analytics, advertising, or tracking SDKs. Your usage data is never sold, shared with data brokers, or used to track you across other companies' apps or websites.

F. Anonymous diagnostics, first-session measurement, and app stability
• When creating an account or signing in fails, the App sends a short technical record to our own servers: the step that failed, a fixed error code, the HTTP status, the app and iOS version, and your language setting.
• The App also sends short anonymous records of progress, not only failure: that the App was opened, which step of the sign-in funnel was entered and passed, which onboarding page was reached, that the disclaimer was shown and accepted, which tutorial step was reached, that the game screen was reached, and a summary of a focus (LFA) session — its length in seconds, the number of taps, and the highest combo.
• These records also carry whether the previous session closed cleanly. If it did not, the App sends the last step it had reached and, for Objective-C exceptions, the exception class name only — never the error text and never a stack trace. When iOS's own MetricKit reports a crash, the App additionally sends up to five numeric code offsets within our own app binary (numbers only — no symbols, no file names, no frames from the system or other apps) so we can locate the crashing line; these offsets identify code, not you. This is how we measure app stability without any third-party crash-reporting SDK.
• None of these records carry an account identifier and none are linked to you. They never contain your email address, password, name, verification code, in-game balance, purchase amount, or any text returned by the server.
• They include a random installation identifier generated on your device and deleted when you delete the App. It is not an advertising identifier and not a hardware device identifier.
• Purpose: so that a sign-up which fails on your phone is visible to us and can be fixed, and so we can see where a new player gets stuck in their first session. These records are sent only to our own servers.

G. Founder pre-registration list (website form)
• If you enter your email address in the founder pre-registration form on our website, we store that address, the time you confirmed it, and the channel the page was opened from (for example "social" or "direct"), so that your founder seat can be counted on the server.
• The address is used only for this: one confirmation email, and then messages about the founder seat and the launch itself. We do not use it for newsletters, promotions, or any other purpose, and we never sell or share it.
• Your confirmation of the email (clicking the link we send) is your consent. You may withdraw it at any time by writing to the contact address below; we then delete the record. Records that are never confirmed expire on their own.
• The list is kept until the founder benefit has been delivered at launch, or until you ask us to delete your record — whichever comes first.

We do not collect precise location, contacts, photos, or health data, and we do not use third-party advertising or tracking SDKs.`,
  },
  {
    number: '3.',
    title: 'HOW WE USE YOUR DATA',
    content: `• First-party analytics: understanding how features are used, balancing the in-game economy, and improving stability — processed only on our own servers.
• App functionality: providing core game features, running the game, and saving your progress across sessions and devices.
• Account management: creating your account, authenticating you, and managing preferences.
• Purchases: validating in-app purchases and granting the corresponding in-game virtual benefits and subscription entitlements.
• Notifications: sending push notifications related to gameplay and your account.
• Security and integrity: protecting the game, preventing cheating and abuse, and keeping leaderboards fair.
• Support: responding to your requests and important service messages.

We do not sell your personal data.`,
  },
  {
    number: '4.',
    title: 'THIRD PARTIES AND DATA SHARING',
    content: `We share data only with the technical service providers required to run the App:
• Google Firebase — account authentication and push notification delivery (https://policies.google.com/privacy).
• Apple — processes all in-app purchases and subscriptions through StoreKit and the App Store (https://www.apple.com/legal/privacy/).
• Hosting / database infrastructure — our backend (including a PostgreSQL database) stores your account and gameplay data so the game can function.
• jsDelivr (content delivery network) — the App loads coin icon images directly from this public CDN. No account data is sent; as with any web request, your device's IP address is visible to the provider (https://www.jsdelivr.com/terms/privacy-policy-jsdelivr-net).

These providers process data on our behalf to deliver the service. We may also disclose data if required by law or to protect our rights, users, or the integrity of the App. We do not sell personal data and we do not share it with advertising networks.

Refund requests: when you request a refund for an in-app purchase, Apple may ask us whether the purchased content was delivered. In that case we share limited purchase-related information with Apple — delivery status of the purchased item, the approximate age bracket of your account, and account standing — to help Apple decide the refund request. We never share your gameplay content, messages, or any payment card details (we never have those), and we do not misrepresent this information. The refund decision is always made by Apple, not by us.`,
  },
  {
    number: '5.',
    title: 'DATA RETENTION',
    content: `We retain your account and gameplay data for as long as your account remains active and as needed to provide the App. When you delete your account, your personal data is permanently removed from our servers, except where we are required to retain certain limited records to comply with legal, tax, or accounting obligations (for example, summary records of purchases processed by Apple), or to resolve disputes and enforce our agreements.

Specifically:
• Account deletion takes effect immediately. There is no waiting period and it cannot be undone.
• Purchase records are kept without your account identifier — only the store's own transaction reference, the amount and the date remain. That is enough to match a refund from Apple; it is not enough to trace the purchase back to you.
• If your account had a subscription or an in-app purchase, these also stay after you delete it: the store's own reference for that purchase or subscription (for example Apple's original transaction ID), and a record of the store transactions we processed for it, without your account identifier. We use them only to prevent abuse: we do not grant the first-purchase pack again to an account that was deleted and opened again, and the same store account can still restore a subscription it has already paid for.
• If a purchase was charged but the item was not delivered, we keep that record open until it is resolved. Your account identifier is removed from it when you delete your account; the store transaction reference stays so the charge can still be reconciled.
• Net-worth snapshots used to draw your progress charts are deleted after 90 days.
• Gameplay logs and first-party analytics live only as long as your account does — deleting your account deletes them with it.
• An anti-cheat flag on an account is not time-limited. It stays until it is lifted or the account is deleted.
• Alongside the flag we store which rule raised it, so the App can tell you why a run was not ranked. That reason is kept for 7 days, and it is cleared the moment the flag is lifted.`,
  },
  {
    number: '6.',
    title: 'ACCOUNT DELETION',
    content: `You can delete your account at any time directly inside the App:
• Open Profile → Account Info → "Sign out / Delete account", then choose "Delete Account", confirm, and re-authenticate.
• Confirming this permanently removes your account and the associated personal and gameplay data from our servers.
• One exception, stated in section 5: a summary of your purchases (transaction identifiers issued by Apple, amount, date) is kept for accounting and refund obligations. It is stripped of any link to you — your account id is not stored with it and cannot be derived from it.

If you cannot access the App, you can also request deletion by emailing ${SUPPORT_EMAIL} from the email address linked to your account.

Note: in-app subscriptions are managed through your Apple ID. Deleting your account does not automatically cancel an active subscription — please manage or cancel subscriptions in your device's App Store settings.`,
  },
  {
    number: '7.',
    title: 'CHILDREN AND AGE RATING',
    content: `CryptoHighway is rated 17+ because of its virtual-money trading / gambling-style theme. The App is not directed to children under 13, and we do not knowingly collect personal data from children under 13. If you believe a child under 13 has provided us with personal data, please contact us at ${SUPPORT_EMAIL} and we will delete it.`,
  },
  {
    number: '8.',
    title: 'INTERNATIONAL DATA TRANSFERS',
    content: `We are based in Türkiye, and our service providers (including Google Firebase and Apple) may process and store data on servers located in other countries. As a result, your data may be transferred to, stored in, and processed in countries whose data-protection laws may differ from those in your country. Where required, we rely on appropriate safeguards for such transfers.`,
  },
  {
    number: '9.',
    title: 'SECURITY',
    content: `We use industry-standard security measures, including encrypted transport (HTTPS/TLS) for data in transit, together with access controls and authentication safeguards for data stored on our servers. However, no method of transmission or storage is completely secure, and we cannot guarantee absolute security. Please keep your account credentials confidential.`,
  },
  {
    number: '10.',
    title: 'YOUR PRIVACY RIGHTS',
    content: `Depending on where you live, you may have the right to:
• Access the personal data we hold about you and request a copy;
• Correct inaccurate or incomplete data;
• Delete your data (see Account Deletion above);
• Object to or restrict certain processing;
• Request portability of the data you provided to us;
• Withdraw consent where processing is based on consent; and
• Lodge a complaint with your local data-protection authority (in Türkiye, the Personal Data Protection Authority, KVKK Kurumu).

To exercise any of these rights, contact us at ${SUPPORT_EMAIL}. We will respond within the timeframe required by applicable law.`,
  },
  {
    number: '11.',
    title: 'CHANGES TO THIS POLICY',
    content: `We may update this Privacy Policy from time to time. When we make material changes, we will update the "Last Updated" date at the top of this page and, where appropriate, notify you within the App. Your continued use of the App after an update means you accept the revised policy.`,
  },
  {
    number: '12.',
    title: 'CONTACT',
    content: `For privacy-related questions:

Company: ${COMPANY_LEGAL_NAME}
Email: ${SUPPORT_EMAIL}
Address: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// Privacy Policy — Turkish
// ─────────────────────────────────────────────────────────────
export const PRIVACY_TR: Section[] = [
  {
    number: '1.',
    title: 'GİRİŞ',
    content: `CryptoHighway, kripto-işlem TEMALI bir mobil oyundur — gerçek bir borsa değildir ve gerçek para içermez. Uygulama içindeki tüm işlemler canlı piyasa verisiyle ve yalnızca sanal oyun-içi para birimiyle yapılır (Canlı veri · Sanal $). Gerçek para, gerçek kripto para, nakite çevirme ve kullanıcılar arası gerçek para ile işlem YOKTUR. Gerçek coin sembolleri (BTC, ETH, SOL gibi) ve canlı fiyatlar otantik bir his için gösterilebilir; ancak oyundaki her işlem sanaldır. Uygulamadaki hiçbir şey finansal tavsiye değildir.

Bu Gizlilik Politikası, ${COMPANY_DISPLAY_NAME} ("Şirket") tarafından geliştirilen CryptoHighway mobil uygulamasında (paket kimliği com.pcs.cryptohighway, "Uygulama") verilerin nasıl toplandığını, kullanıldığını, paylaşıldığını ve korunduğunu açıklar. Uygulamayı kullanarak burada açıklanan uygulamaları kabul edersin.`,
  },
  {
    number: '2.',
    title: 'TOPLANAN VERİLER',
    content: `Yalnızca oyunu çalıştırmak, ilerlemeni kaydetmek ve uygulama-içi satın almaları işlemek için gereken verileri toplarız.

A. Hesap Kimliği
• E-posta adresi ve hesabını oluşturup yönetmek ve giriş yapman için kullanılan benzersiz kullanıcı kimliği (UID).
• Profilin için sağladığın görünen ad gibi bilgiler.

B. Oynanış Verileri
• LFA (Laser Focus Again) skorları, kombolar, düşüşler, kademeler, seriler ve lider tablosu sıralaması dahil oyun-içi ilerlemen.
• Oyun içi işlemlerin ve sanal oyun-içi para bakiyen. Bu değerler yalnızca sanal oyun durumunu temsil eder ve gerçek dünyada parasal değeri yoktur.
• Uygulama-içi ayarlar ve tercihler.

C. Satın Alma Kayıtları
• Hangi ürünün alındığı ve karşılığında verilen sanal fayda gibi uygulama-içi satın alma kayıtları. Satın almalar Apple tarafından StoreKit üzerinden işlenir; tam ödeme-kart bilgilerini asla almaz veya saklamayız.

D. Cihaz ve Push Token
• Bildirim göndermek ve uygulama işlevselliği ile güvenliği desteklemek için kullanılan push token ve ilgili cihaz tanımlayıcıları.

E. Kullanım Analitiği (yalnızca birinci-parti)
• Hangi ekranları görüntülediğin, hangi oyun özelliklerini kullandığın, oturum tanımlayıcıları, uygulama sürümü ve platform gibi uygulama-içi kullanım olayları — kullanıcı kimliğinle bağlantılı olarak.
• Bu olaylar yalnızca kendi sunucularımıza gönderilir; oyunun nasıl oynandığını anlamak, oyun-içi ekonomiyi dengelemek, özellikleri geliştirmek ve sorunları düzeltmek için kullanılır.
• Üçüncü taraf analitik, reklam veya izleme SDK'sı kullanmayız. Kullanım verilerin asla satılmaz, veri simsarlarıyla paylaşılmaz ve seni başka şirketlerin uygulamaları veya siteleri üzerinden izlemek için kullanılmaz.

F. Anonim Tanı Kayıtları, İlk Oturum Ölçümü ve Uygulama Kararlılığı
• Kayıt ya da giriş başarısız olduğunda uygulama kendi sunucumuza kısa bir teknik kayıt gönderir: hangi adımın başarısız olduğu, sabit bir hata kodu, HTTP durumu, uygulama ve iOS sürümü, dil.
• Uygulama yalnız başarısızlığı değil, ilerlemeyi de kısa ve anonim kayıtlarla bildirir: uygulamanın açıldığı, giriş hunisinin hangi adımına girilip hangisinin geçildiği, tanıtım akışında kaçıncı sayfaya gelindiği, yasal uyarının gösterildiği ve kabul edildiği, rehberli turun kaçıncı adımına gelindiği, oyun ekranına ulaşıldığı ve bir odak (LFA) seansının özeti — kaç saniye sürdüğü, kaç dokunuş yapıldığı, en yüksek kombo.
• Bu kayıtlar ayrıca bir önceki oturumun temiz kapanıp kapanmadığını taşır. Temiz kapanmadıysa uygulama, ulaşılmış son adımı ve Objective-C istisnaları için yalnızca istisnanın sınıf adını gönderir — hata metnini ve yığın izini asla göndermez. iOS'un kendi MetricKit'i bir çöküş bildirdiğinde uygulama ayrıca, çöken satırı bulabilmemiz için kendi uygulama ikilimiz içindeki en fazla beş sayısal kod ofsetini gönderir (yalnızca sayılar — sembol yok, dosya adı yok, sistemden ya da başka uygulamalardan çerçeve yok); bu ofsetler kodu tanımlar, seni değil. Uygulama kararlılığını üçüncü taraf bir çöküş raporlama SDK'sı olmadan bu şekilde ölçüyoruz.
• Bu kayıtların hiçbiri hesap kimliği taşımaz ve hiçbiri sana bağlanmaz. E-posta adresini, şifreni, adını, doğrulama kodunu, oyun-içi bakiyeni, satın alma tutarını ya da sunucudan gelen metni asla içermez.
• İçlerinde cihazında üretilen ve uygulamayı sildiğinde kaybolan rastgele bir kurulum kimliği bulunur. Reklam kimliği değildir, donanım cihaz kimliği değildir.
• Amacı: telefonunda başarısız olan bir kaydın bizim tarafımızdan görülebilmesi ve düzeltilebilmesi; ayrıca yeni bir oyuncunun ilk oturumda nerede takıldığını görebilmemiz. Bu kayıtlar yalnızca kendi sunucularımıza gönderilir.

G. Kurucu ön kayıt listesi (web sitesi formu)
• Web sitemizdeki kurucu ön kayıt formuna e-posta adresini yazarsan, kurucu koltuğunun sunucuda sayılabilmesi için o adresi, adresi doğruladığın anı ve sayfanın hangi kanaldan açıldığını (örneğin "social" ya da "direct") saklarız.
• Adres yalnızca şunun için kullanılır: bir doğrulama e-postası ve ardından kurucu koltuğu ile lansmanın kendisine ilişkin iletiler. Bülten, tanıtım ya da başka hiçbir amaçla kullanmayız; asla satmayız, paylaşmayız.
• E-postayı doğrulaman (gönderdiğimiz bağlantıya tıklaman) rızandır. Rızanı istediğin an aşağıdaki iletişim adresine yazarak geri çekebilirsin; kaydı sileriz. Hiç doğrulanmayan kayıtlar kendiliğinden sona erer.
• Liste, kurucu hakkı lansmanda teslim edilene ya da sen kaydının silinmesini isteyene kadar tutulur — hangisi önce gelirse.

Kesin konum, rehber, fotoğraf veya sağlık verisi toplamayız ve üçüncü taraf reklam/izleme SDK'ları kullanmayız.`,
  },
  {
    number: '3.',
    title: 'VERİLERİN KULLANIM AMACI',
    content: `• Birinci-Parti Analitik: özelliklerin nasıl kullanıldığını anlamak, oyun-içi ekonomiyi dengelemek ve kararlılığı artırmak — yalnızca kendi sunucularımızda işlenir.
• Uygulama İşlevselliği: temel oyun özelliklerini sunmak, oyunu çalıştırmak ve ilerlemeni oturumlar/cihazlar arasında kaydetmek.
• Hesap Yönetimi: hesabını oluşturmak, kimliğini doğrulamak ve tercihlerini yönetmek.
• Satın Almalar: uygulama-içi satın almaları doğrulamak ve ilgili sanal fayda ile abonelik haklarını vermek.
• Bildirimler: oynanış ve hesabınla ilgili push bildirimleri göndermek.
• Güvenlik ve Bütünlük: oyunu korumak, hile ve istismarı önlemek, lider tablolarını adil tutmak.
• Destek: taleplerine ve önemli servis mesajlarına yanıt vermek.

Kişisel verilerini satmıyoruz.`,
  },
  {
    number: '4.',
    title: 'ÜÇÜNCÜ TARAFLAR VE VERİ PAYLAŞIMI',
    content: `Verileri yalnızca Uygulamayı çalıştırmak için gerekli teknik hizmet sağlayıcılarla paylaşırız:
• Google Firebase — hesap kimlik doğrulama ve push bildirim teslimi (https://policies.google.com/privacy).
• Apple — tüm uygulama-içi satın almaları ve abonelikleri StoreKit ve App Store üzerinden işler (https://www.apple.com/legal/privacy/).
• Barındırma / veritabanı altyapısı — sunucularımız (PostgreSQL veritabanı dahil) oyunun çalışması için hesap ve oynanış verilerini saklar.
• jsDelivr (içerik dağıtım ağı) — Uygulama, coin ikon görsellerini doğrudan bu açık CDN'den yükler. Hesap verisi gönderilmez; her web isteğinde olduğu gibi cihazının IP adresi sağlayıcıya görünür (https://www.jsdelivr.com/terms/privacy-policy-jsdelivr-net).

Bu sağlayıcılar hizmeti sunmak için verileri bizim adımıza işler. Ayrıca yasa gerektirdiğinde veya haklarımızı, kullanıcıları ya da Uygulamanın bütünlüğünü korumak için veri açıklayabiliriz. Kişisel veriyi satmaz ve reklam ağlarıyla paylaşmayız.

İade talepleri: bir uygulama-içi satın alma için iade talep ettiğinde, Apple bize satın alınan içeriğin teslim edilip edilmediğini sorabilir. Bu durumda, iade kararına yardımcı olması için Apple ile sınırlı satın-alma bilgisi paylaşırız — satın alınan öğenin teslim durumu, hesabının yaklaşık yaş aralığı ve hesap durumu. Oynanış içeriğini, mesajlarını veya herhangi bir ödeme kartı bilgisini (bunlar hiçbir zaman elimizde olmaz) asla paylaşmayız ve bu bilgiyi çarpıtmayız. İade kararını her zaman Apple verir, biz değil.`,
  },
  {
    number: '5.',
    title: 'VERİ SAKLAMA',
    content: `Hesap ve oynanış verilerini, hesabın aktif kaldığı sürece ve Uygulamayı sunmak için gerektiği kadar saklarız. Hesabını sildiğinde, kişisel verilerin sunucularımızdan kalıcı olarak silinir; yasal, vergisel veya muhasebe yükümlülüklerine uymak için tutmamız gereken sınırlı kayıtlar (örn. Apple tarafından işlenen satın alma özetleri) ile anlaşmazlıkların çözümü ve sözleşmelerin uygulanması için gerekenler hariç.

Ayrıntılı olarak:
• Hesap silme ANINDA geçerli olur. Bekleme süresi yoktur ve geri alınamaz.
• Satın alma kayıtları hesap kimliğin OLMADAN tutulur — yalnızca mağazanın kendi işlem referansı, tutar ve tarih kalır. Bu, Apple'dan gelen bir iadeyi eşleştirmeye yeter; satın almayı sana geri götürmeye yetmez.
• Hesabında bir abonelik ya da uygulama içi satın alma varsa, hesabını sildikten sonra şunlar da kalır: mağazanın o satın alma ya da abonelik için verdiği kendi referansı (örneğin Apple'ın orijinal işlem kimliği) ve bunun için işlediğimiz mağaza işlemlerinin hesap kimliğin olmadan tutulan kaydı. Bunları yalnızca kötüye kullanımı önlemek için kullanırız: silinip yeniden açılan bir hesaba ilk satın alma paketini ikinci kez vermeyiz; aynı mağaza hesabı ise ücretini ödediği bir aboneliği yine geri yükleyebilir.
• Bir satın almadan ücret alındığı hâlde ürün teslim edilmediyse, o kaydı çözülene kadar açık tutarız. Hesabını sildiğinde kimliğin o kayıttan çıkarılır; mağaza işlem referansı, ücretin mutabakatı yapılabilsin diye kalır.
• İlerleme grafiklerini çizmek için kullanılan net değer anlık görüntüleri 90 gün sonra silinir.
• Oynanış günlükleri ve kendi analitiğimiz yalnızca hesabın yaşadığı sürece durur — hesabını silmek onları da siler.
• Bir hesaptaki anti-cheat işareti süreli DEĞİLDİR. Kaldırılana ya da hesap silinene kadar durur.
• İşaretin yanında onu hangi kuralın koyduğu da saklanır; uygulama bir koşunun neden sıralamaya girmediğini bu sayede söyleyebiliyor. Bu sebep 7 gün tutulur ve işaret kalktığı anda silinir.`,
  },
  {
    number: '6.',
    title: 'HESAP SİLME',
    content: `Hesabını istediğin zaman doğrudan Uygulama içinden silebilirsin:
• Profil → Hesap Bilgisi → "Çıkış yap / Hesabı sil" yolunu aç, ardından "Hesabı Sil"i seç, onayla ve yeniden kimlik doğrula.
• Bunu onaylamak, hesabını ve ilişkili kişisel/oynanış verilerini sunucularımızdan kalıcı olarak siler.
• 5. bölümde belirtilen tek istisna: satın almalarının özeti (Apple tarafından verilen işlem kimlikleri, tutar, tarih) muhasebe ve iade yükümlülükleri için saklanır. Bu kayıt seninle olan bağından ARINDIRILIR — hesap kimliğin onunla birlikte saklanmaz ve ondan türetilemez.

Uygulamaya erişemiyorsan, hesabına bağlı e-posta adresinden ${SUPPORT_EMAIL} adresine yazarak da silme talep edebilirsin.

Not: uygulama-içi abonelikler Apple Kimliğin üzerinden yönetilir. Hesabını silmek aktif bir aboneliği otomatik iptal etmez — abonelikleri cihazının App Store ayarlarından yönet veya iptal et.`,
  },
  {
    number: '7.',
    title: 'ÇOCUKLAR VE YAŞ SINIRI',
    content: `CryptoHighway, sanal parayla işlem / kumar-benzeri teması nedeniyle 17+ olarak derecelendirilmiştir. Uygulama 13 yaş altındaki çocuklara yönelik değildir ve 13 yaş altı çocuklardan bilerek kişisel veri toplamayız. 13 yaş altı bir çocuğun bize kişisel veri sağladığını düşünüyorsan ${SUPPORT_EMAIL} adresinden bize ulaş, sileceğiz.`,
  },
  {
    number: '8.',
    title: 'ULUSLARARASI VERİ AKTARIMLARI',
    content: `Türkiye merkezliyiz ve hizmet sağlayıcılarımız (Google Firebase ve Apple dahil) verileri başka ülkelerdeki sunucularda işleyip saklayabilir. Bunun sonucunda verilerin, veri-koruma yasaları kendi ülkeninkinden farklı olabilecek ülkelere aktarılabilir, oralarda saklanıp işlenebilir. Gerektiğinde bu tür aktarımlar için uygun güvenceler uygularız.`,
  },
  {
    number: '9.',
    title: 'GÜVENLİK',
    content: `Verilerini korumak için, aktarım sırasında şifreli iletim (HTTPS/TLS) ile birlikte sunucularımızda saklanan veriler için erişim kontrolleri ve kimlik doğrulama önlemleri dahil endüstri standardı güvenlik önlemleri kullanırız. Ancak hiçbir iletim veya saklama yöntemi tamamen güvenli değildir ve mutlak güvenliği garanti edemeyiz. Lütfen hesap bilgilerini gizli tut.`,
  },
  {
    number: '10.',
    title: 'GİZLİLİK HAKLARIN',
    content: `Yaşadığın yere bağlı olarak şu haklara sahip olabilirsin:
• Senin hakkında tuttuğumuz kişisel verilere erişmek ve bir kopyasını istemek;
• Yanlış veya eksik verileri düzeltmek;
• Verilerini silmek (yukarıdaki Hesap Silme'ye bak);
• Belirli işlemelere itiraz etmek veya kısıtlamak;
• Bize sağladığın verilerin taşınabilirliğini istemek;
• İşleme rızaya dayalıysa rızanı geri çekmek; ve
• Yerel veri-koruma otoritene şikayette bulunmak (Türkiye'de Kişisel Verileri Koruma Kurumu, KVKK Kurumu).

Bu haklardan herhangi birini kullanmak için ${SUPPORT_EMAIL} adresinden bize ulaş. İlgili mevzuatın gerektirdiği süre içinde yanıt veririz.`,
  },
  {
    number: '11.',
    title: 'POLİTİKA DEĞİŞİKLİKLERİ',
    content: `Bu Gizlilik Politikasını zaman zaman güncelleyebiliriz. Önemli değişiklikler yaptığımızda, bu sayfanın üstündeki "Son Güncelleme" tarihini güncelleriz ve uygun olduğunda Uygulama içinde seni bilgilendiririz. Güncelleme sonrası Uygulamayı kullanmaya devam etmen, revize edilmiş politikayı kabul ettiğin anlamına gelir.`,
  },
  {
    number: '12.',
    title: 'İLETİŞİM',
    content: `Gizlilik ile ilgili soruların için:

Şirket Ünvanı: ${COMPANY_LEGAL_NAME}
E-posta: ${SUPPORT_EMAIL}
Adres: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// Terms of Use — English
// ─────────────────────────────────────────────────────────────
export const TERMS_EN: Section[] = [
  {
    number: '1.',
    title: 'ACCEPTANCE AND PARTIES',
    content: `These Terms of Use (the "Terms") form a binding agreement between you and ${COMPANY_LEGAL_NAME} (the "Company", "we", "us"), the developer and operator of the CryptoHighway mobile app (the "App" or "Service"). By downloading, installing, creating an account, or otherwise using the App, you confirm that you have read, understood, and agreed to these Terms and our Privacy Policy.

On first launch, the App also presents a mandatory in-app disclaimer (in English and Turkish) which you must accept before playing. These Terms incorporate and are consistent with that disclaimer. If you do not agree, do not use the App.`,
  },
  {
    number: '2.',
    title: 'ELIGIBILITY (17+)',
    content: `The App is rated 17+ because of its virtual-money trading and gambling-themed content. You must be at least 17 years old to use the App. By using the App you represent that you are 17 or older and legally permitted to enter into these Terms. If you use the App in a jurisdiction where such use is restricted, you are responsible for compliance with applicable local laws.`,
  },
  {
    number: '3.',
    title: 'SERVICE DESCRIPTION (LIVE DATA · VIRTUAL $)',
    content: `CryptoHighway is a mobile strategy and focus game. Its heart is "LFA" (Laser Focus Again), a focus, patience, and skill tapping game with combos, drops, tiers, and a leaderboard. The crypto-trading theme is a wrapper around this gameplay.

• Live data, virtual money. All trading mechanics inside the App are virtual. There is no real money, no real cryptocurrency, no real trades, and no deposits or withdrawals.
• Virtual currencies and items. The App uses in-game units, virtual dollars (virtual $) and Gold, together with virtual items. Virtual $ is the primary in-game currency. It is never sold and is not included in any purchase or subscription; you receive it only free of charge: a one-time starter amount when you connect your account with Apple or Google, rewards for playing, and rewarded ads where offered. Gold is a secondary currency that can be earned through gameplay or acquired as virtual content via in-app purchase.
• No real-world value. All virtual currencies, balances, and items are entirely fictional in-game values. They have no monetary equivalent in the real world, cannot be exchanged for real money, real cryptocurrency, or any real-world asset, and cannot be transferred outside the App.
• Market data is for context only. Real cryptocurrency names and live price data (such as BTC, ETH, SOL) are sourced from public market data feeds (e.g. Binance) and shown only as live context for in-game play with virtual money. Displaying this data gives you no ownership of any real cryptocurrency, and the Company holds no real cryptocurrency on your behalf.
• Marketplace. The App includes an in-game marketplace where players may list, buy, and sell virtual items using in-game currency only. Listings, bids, and settlements happen entirely inside the App. No real money is involved on either side of a trade, nothing bought or sold there can leave the App, and no virtual item can be exchanged for real money, real cryptocurrency, or any real-world asset.`,
  },
  {
    number: '4.',
    title: 'VIRTUAL GOODS AND IN-APP PURCHASES',
    content: `The App offers optional in-app purchases processed by Apple through the App Store using StoreKit. All purchases grant in-game virtual benefits only. They never grant real money, real cryptocurrency, securities, or any real-world asset. Virtual goods have no real-world monetary value, are non-transferable, cannot be cashed out, and cannot be sold or exchanged outside the App.
On Android, the App offers optional in-app purchases processed by Google through Google Play Billing. All purchases grant in-game virtual benefits only. They never grant real money, real cryptocurrency, securities, or any real-world asset. Virtual goods have no real-world monetary value, are non-transferable, cannot be cashed out, and cannot be sold or exchanged outside the App.

Types of purchases:
• Consumable virtual Gold — one-time purchases of in-game Gold (offered in several tiers) spent on in-game mechanics and items.
• Starter Pack — a one-time, non-consumable bundle of virtual in-game content.
• Auto-renewable subscriptions — Basic, Premium, Pro, and Ultimate tiers (see Section 5).

An in-app purchase grants only a limited, revocable, non-transferable license to access the relevant virtual content within the App. All rights in the App and its virtual content remain with the Company. We may modify, manage, or discontinue virtual items and the in-game economy as part of normal game operation, to the extent permitted by law.`,
  },
  {
    number: '5.',
    title: 'AUTO-RENEWABLE SUBSCRIPTIONS',
    content: `The App offers auto-renewable subscriptions (Basic, Premium, Pro, Ultimate) that grant in-game virtual content such as Gold, equipment, and items, together with ongoing passive in-game bonuses that remain active for as long as the subscription is in effect. All such content is virtual and has no real-world monetary value. The following disclosure applies:

• Payment is charged to your Apple Account at confirmation of purchase.
• The subscription automatically renews at the price and interval shown on the App Store unless auto-renew is turned off at least 24 hours before the end of the current period.
• On Android, the subscription automatically renews at the price and interval shown on Google Play unless you cancel it.
• Your Apple Account is charged for renewal within 24 hours prior to the end of the current period, at the then-current subscription price.
• You can manage or cancel your subscription, and turn off auto-renewal, at any time in your device's Settings → Apple Account → Subscriptions. Cancellation takes effect at the end of the current billing period.
• On Android, payment is charged to your Google Play account. You can manage or cancel your subscription, and turn off auto-renewal, at any time in the Google Play Store app → Profile → Payments & subscriptions → Subscriptions. Cancellation takes effect at the end of the current billing period.
• Subscription benefits are virtual in-game content only and have no real-world monetary value. Virtual $ is never included in any subscription.`,
  },
  {
    number: '6.',
    title: 'LICENSE AND APPLE STANDARD EULA',
    androidTitle: 'LICENSE',
    content: `Subject to these Terms, the Company grants you a limited, personal, non-exclusive, non-transferable, revocable license to download and use the App on Apple-branded devices you own or control, solely for your own personal, non-commercial entertainment. You may not copy, modify, reverse-engineer, distribute, or create derivative works of the App except as permitted by applicable law.
On Android, subject to these Terms, the Company grants you a limited, personal, non-exclusive, non-transferable, revocable license to download and use the App on Android devices you own or control, solely for your own personal, non-commercial entertainment. You may not copy, modify, reverse-engineer, distribute, or create derivative works of the App except as permitted by applicable law.

This App is licensed, not sold, to you. In addition to these Terms, your use of the App is governed by Apple's Licensed Application End User License Agreement (Standard EULA), available at ${APPLE_EULA_URL}. Where these Terms and the Apple Standard EULA both apply, these Terms supplement the Apple Standard EULA; in case of conflict regarding the items addressed by the Apple Standard EULA, the Apple Standard EULA governs. You acknowledge that Apple is not a party to these Terms and is not responsible for the App or its content, and that Apple is a third-party beneficiary of these Terms entitled to enforce them.
On Android, this App is licensed, not sold, to you. Your use of Google Play to download the App and make purchases is also subject to the Google Play Terms of Service.`,
  },
  {
    number: '7.',
    title: 'REFUNDS',
    content: `All in-app purchases and subscriptions are processed by Apple. Refunds are handled solely by Apple in accordance with Apple's App Store refund policy. The Company does not directly process payments and does not issue separate cash refunds on its own initiative. To request a refund, use Apple's "Report a Problem" page at https://reportaproblem.apple.com or contact Apple Support.
On Android, all in-app purchases and subscriptions are processed by Google Play. Refunds are handled in accordance with Google Play's refund policy. The Company does not directly process payments and does not issue separate cash refunds on its own initiative. To request a refund, follow Google Play's refund process or contact Google Play Help.`,
  },
  {
    number: '8.',
    title: 'ACCEPTABLE USE',
    content: `You agree to use the App only for its intended entertainment and focus-training purposes, and you are responsible for the security of your account credentials and for activity through your account. You agree that you will not:
• Use exploits, cheats, bots, scripts, or automation to gain an unfair advantage or interfere with normal gameplay;
• Manipulate, tamper with, or attempt to alter game data, balances, or the in-game economy;
• Attempt to buy, sell, or exchange in-game virtual currency or items (such as Gold or virtual $) for real money or real-world value with any third party (Real World Trading);
• Reverse-engineer, decompile, or attempt to extract source code from the App, except as permitted by law;
• Access the App through unauthorized means, disrupt our servers, or attempt to gain unauthorized access to other accounts or systems;
• Use the App for any unlawful purpose or in violation of these Terms or applicable law.`,
  },
  {
    number: '9.',
    title: 'ACCOUNT SUSPENSION AND TERMINATION',
    content: `To protect the integrity of the game and its community, we may suspend, restrict, or terminate your access to the App or specific features if we reasonably determine that you have violated these Terms or engaged in conduct that harms other players or the Service. Where a violation is detected, we may suspend the account and remove or revoke access to affected in-game items.

Because all in-game items are virtual, licensed (not owned), and carry no real-world monetary value, any such suspension or removal does not entitle you to compensation. You may also stop using and delete your account at any time (see Section 10). Provisions that by their nature should survive termination — including disclaimers, limitation of liability, and governing law — will survive.`,
  },
  {
    number: '10.',
    title: 'ACCOUNT DELETION',
    content: `You can permanently delete your account from within the App at any time, via Profile → Account Info → "Sign out / Delete account" → "Delete Account". Account deletion triggers a full data cascade that removes your associated account and gameplay data from our active systems, subject to limited records we are required to retain for legal, accounting, security, or fraud-prevention purposes, and to backups cleared on a routine cycle. Deleting your account ends your access to the App and to any virtual currency or items associated with it, which (as virtual content with no real-world value) are not refundable or recoverable.`,
  },
  {
    number: '11.',
    title: 'DISCLAIMERS',
    content: `Not financial advice; not a real exchange. CryptoHighway is a game intended for entertainment and focus-training purposes only. It is not a real cryptocurrency exchange, broker, wallet, or financial service. Nothing in the App constitutes financial, investment, trading, tax, or legal advice, an offer, a solicitation, or a recommendation, and nothing in the App guarantees any real-world trading or investment outcome. Real price data shown in the App is provided "as is" as live context for in-game play and may be delayed, inaccurate, or interrupted.

"As is." To the maximum extent permitted by law, the App is provided on an "as is" and "as available" basis without warranties of any kind, whether express or implied, including implied warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not warrant that the App will be uninterrupted, error-free, or secure, or that virtual balances and data will always be preserved without error.`,
  },
  {
    number: '12.',
    title: 'LIMITATION OF LIABILITY',
    content: `To the maximum extent permitted by applicable law, the Company and its officers, employees, and affiliates will not be liable for any indirect, incidental, special, consequential, exemplary, or punitive damages, or for any loss of data, loss of virtual currency or virtual items, loss of profits, or loss of goodwill, arising out of or relating to your use of (or inability to use) the App. Because virtual currencies and items have no real-world monetary value, you acknowledge that any loss, removal, or corruption of virtual content has no monetary value. Nothing in these Terms excludes or limits liability that cannot be excluded or limited under applicable law.`,
  },
  {
    number: '13.',
    title: 'GOVERNING LAW',
    content: `These Terms are governed by and construed in accordance with the laws of the Republic of Türkiye. For the resolution of disputes arising out of or relating to these Terms or the App, the courts and execution offices of Istanbul, Türkiye shall have jurisdiction, without prejudice to any mandatory consumer-protection rights you may have under the laws of your country of residence.`,
  },
  {
    number: '14.',
    title: 'CHANGES TO THESE TERMS',
    content: `We may update these Terms from time to time to reflect changes to the App, our practices, or legal requirements. When we make material changes, we will update the "Last Updated" date above and, where appropriate, provide notice within the App. Your continued use of the App after changes take effect constitutes acceptance of the revised Terms. If you do not agree to the changes, please stop using the App and delete your account.`,
  },
  {
    number: '15.',
    title: 'CONTACT',
    content: `For support, questions, or complaints regarding the App or these Terms:

Company: ${COMPANY_LEGAL_NAME}
Email: ${SUPPORT_EMAIL}
Website: https://cryptohighway.app
Address: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// Terms of Use — Turkish
// ─────────────────────────────────────────────────────────────
export const TERMS_TR: Section[] = [
  {
    number: '1.',
    title: 'KABUL VE TARAFLAR',
    content: `Bu Kullanım Şartları ("Şartlar"), seninle ${COMPANY_LEGAL_NAME} ("Şirket") arasında, CryptoHighway mobil uygulamasının ("Uygulama" veya "Hizmet") geliştiricisi ve işletmecisi olarak bağlayıcı bir anlaşma oluşturur. Uygulamayı indirerek, kurarak, hesap oluşturarak veya başka şekilde kullanarak; bu Şartları ve Gizlilik Politikamızı okuduğunu, anladığını ve kabul ettiğini beyan edersin.

İlk açılışta Uygulama ayrıca, oynamadan önce kabul etmen gereken zorunlu bir uygulama-içi bildirim (İngilizce ve Türkçe) sunar. Bu Şartlar o bildirimi kapsar ve onunla tutarlıdır. Kabul etmiyorsan Uygulamayı kullanma.`,
  },
  {
    number: '2.',
    title: 'UYGUNLUK (17+)',
    content: `Uygulama, sanal parayla işlem ve kumar-temalı içeriği nedeniyle 17+ olarak derecelendirilmiştir. Uygulamayı kullanmak için en az 17 yaşında olmalısın. Uygulamayı kullanarak 17 yaş veya üzeri olduğunu ve bu Şartlara girmeye yasal olarak yetkili olduğunu beyan edersin. Uygulamayı bu tür kullanımın kısıtlandığı bir yargı bölgesinde kullanıyorsan, geçerli yerel yasalara uymaktan sen sorumlusun.`,
  },
  {
    number: '3.',
    title: 'HİZMETİN TANIMI (CANLI VERİ · SANAL $)',
    content: `CryptoHighway bir mobil strateji ve odak oyunudur. Kalbi "LFA"dır (Laser Focus Again); kombolar, düşüşler, kademeler ve lider tablosu olan bir odak, sabır ve beceri oyunu. Kripto-işlem teması bu oynanışın etrafındaki bir sarmaldır.

• Canlı veri, sanal para. Uygulama içindeki tüm işlem mekanikleri sanaldır. Gerçek para, gerçek kripto para, gerçek işlem, para yatırma veya çekme YOKTUR.
• Sanal para birimleri ve eşyalar. Uygulama sanal dolar (sanal $) ve Gold oyun-içi birimleriyle birlikte sanal eşyalar kullanır. Sanal $ birincil oyun-içi para birimidir. Asla satılmaz ve hiçbir satın alma veya aboneliğe dahil değildir; yalnızca ücretsiz edinilir: Apple veya Google ile hesabını bağladığında bir kerelik başlangıç tutarı, oynama ödülleri ve sunulduğu yerde ödüllü reklamlar. Gold ise oyun-içi kazanılabilen veya uygulama-içi satın alma ile sanal içerik olarak edinilebilen ikincil para birimidir.
• Gerçek dünya değeri yoktur. Tüm sanal para birimleri, bakiyeler ve eşyalar tamamen kurgusal oyun-içi değerlerdir. Gerçek dünyada parasal karşılığı yoktur, gerçek paraya, gerçek kripto paraya veya herhangi bir gerçek varlığa çevrilemez ve Uygulama dışına aktarılamaz.
• Piyasa verisi yalnızca bağlam içindir. Gerçek kripto para isimleri ve canlı fiyat verileri (BTC, ETH, SOL gibi) kamuya açık piyasa veri kaynaklarından (örn. Binance) alınır ve yalnızca sanal parayla oynanan oyun için canlı bağlam olarak gösterilir. Bu verinin gösterilmesi sana gerçek bir kripto para mülkiyeti kazandırmaz ve Şirket senin adına gerçek kripto para tutmaz.
• Pazar. Uygulama, oyuncuların sanal eşyaları YALNIZCA oyun-içi para birimiyle listeleyip alıp satabildiği bir oyun-içi pazar içerir. Listeleme, teklif ve sonuçlanma tamamen Uygulama içinde gerçekleşir. Bir işlemin hiçbir tarafında gerçek para yoktur, orada alınan veya satılan hiçbir şey Uygulamadan çıkamaz ve hiçbir sanal eşya gerçek paraya, gerçek kripto paraya veya herhangi bir gerçek varlığa çevrilemez.`,
  },
  {
    number: '4.',
    title: 'SANAL ÜRÜNLER VE UYGULAMA-İÇİ SATIN ALMALAR',
    content: `Uygulama, Apple tarafından App Store üzerinden StoreKit ile işlenen isteğe bağlı uygulama-içi satın almalar sunar. Tüm satın almalar yalnızca oyun-içi sanal fayda sağlar. Asla gerçek para, gerçek kripto para, menkul kıymet veya herhangi bir gerçek varlık vermez. Sanal ürünlerin gerçek dünya parasal değeri yoktur, devredilemez, nakite çevrilemez ve Uygulama dışında satılamaz veya takas edilemez.
Android'de Uygulama, Google tarafından Google Play Billing ile işlenen isteğe bağlı uygulama-içi satın almalar sunar. Tüm satın almalar yalnızca oyun-içi sanal fayda sağlar. Asla gerçek para, gerçek kripto para, menkul kıymet veya herhangi bir gerçek varlık vermez. Sanal ürünlerin gerçek dünya parasal değeri yoktur, devredilemez, nakite çevrilemez ve Uygulama dışında satılamaz veya takas edilemez.

Satın alma türleri:
• Tüketilebilir sanal Gold — oyun-içi mekanikler ve eşyalar için harcanan tek seferlik oyun-içi Gold satın almaları (çeşitli kademelerde).
• Başlangıç Paketi — tek seferlik, tüketilmeyen bir sanal oyun-içi içerik paketi.
• Auto-renewable abonelikler — Basic, Premium, Pro ve Ultimate kademeleri (bkz. Bölüm 5).

Bir uygulama-içi satın alma, yalnızca ilgili sanal içeriğe Uygulama dahilinde erişmek için sınırlı, geri alınabilir ve devredilemez bir lisans sağlar. Uygulamadaki ve sanal içeriğindeki tüm haklar Şirket'e aittir. Normal oyun işletimi kapsamında, yasanın izin verdiği ölçüde sanal eşyaları ve oyun-içi ekonomiyi değiştirebilir, yönetebilir veya sonlandırabiliriz.`,
  },
  {
    number: '5.',
    title: 'AUTO-RENEWABLE (OTOMATİK YENİLENEN) ABONELİKLER',
    content: `Uygulama; oyun-içi Gold, teçhizat ve eşya gibi sanal içerik ile birlikte abonelik geçerli olduğu sürece aktif kalan sürekli pasif oyun-içi bonuslar sağlayan otomatik yenilenen abonelikler (Basic, Premium, Pro, Ultimate) sunar. Bu içeriğin tamamı sanaldır ve gerçek dünya parasal değeri yoktur. Aşağıdaki açıklama geçerlidir:

• Ödeme, satın alma onayında Apple Hesabına tahsil edilir.
• Abonelik, mevcut dönemin bitiminden en az 24 saat önce otomatik yenileme kapatılmadıkça, App Store'da gösterilen fiyat ve dönemde otomatik yenilenir.
• Android'de abonelik, iptal etmedikçe Google Play'de gösterilen fiyat ve dönemde otomatik yenilenir.
• Apple Hesabın, mevcut dönemin bitiminden önceki 24 saat içinde, o anki abonelik fiyatından yenileme için tahsil edilir.
• Aboneliğini ve otomatik yenilemeyi istediğin zaman cihazının Ayarlar → Apple Hesabı → Abonelikler bölümünden yönetebilir veya iptal edebilirsin. İptal, mevcut faturalandırma döneminin sonunda yürürlüğe girer.
• Android'de ödeme Google Play hesabına tahsil edilir. Aboneliğini ve otomatik yenilemeyi istediğin zaman Google Play Store uygulamasında Profil → Ödemeler ve abonelikler → Abonelikler bölümünden yönetebilir veya iptal edebilirsin. İptal, mevcut faturalandırma döneminin sonunda yürürlüğe girer.
• Abonelik faydaları yalnızca sanal oyun-içi içeriktir ve gerçek dünya parasal değeri yoktur. Sanal $ hiçbir aboneliğe dahil değildir.`,
  },
  {
    number: '6.',
    title: 'LİSANS VE APPLE STANDART EULA',
    androidTitle: 'LİSANS',
    content: `Bu Şartlara tabi olarak Şirket; sana, sahip olduğun veya kontrol ettiğin Apple markalı cihazlarda, yalnızca kişisel, ticari olmayan eğlence amacıyla Uygulamayı indirip kullanman için sınırlı, kişisel, münhasır olmayan, devredilemez ve geri alınabilir bir lisans verir. Yasanın izin verdiği haller dışında Uygulamayı kopyalayamaz, değiştiremez, tersine mühendislik yapamaz, dağıtamaz veya türev çalışmalar oluşturamazsın.
Android'de bu Şartlara tabi olarak Şirket; sana, sahip olduğun veya kontrol ettiğin Android cihazlarda, yalnızca kişisel, ticari olmayan eğlence amacıyla Uygulamayı indirip kullanman için sınırlı, kişisel, münhasır olmayan, devredilemez ve geri alınabilir bir lisans verir. Yasanın izin verdiği haller dışında Uygulamayı kopyalayamaz, değiştiremez, tersine mühendislik yapamaz, dağıtamaz veya türev çalışmalar oluşturamazsın.

Bu Uygulama sana satılmaz, lisanslanır. Bu Şartlara ek olarak, Uygulamayı kullanımın Apple'ın Lisanslı Uygulama Son Kullanıcı Lisans Sözleşmesi'ne (Standart EULA) tabidir: ${APPLE_EULA_URL}. Bu Şartlar ile Apple Standart EULA'nın birlikte geçerli olduğu durumlarda bu Şartlar Apple Standart EULA'yı tamamlar; Apple Standart EULA'nın ele aldığı konularda çelişki olursa Apple Standart EULA geçerlidir. Apple'ın bu Şartların tarafı olmadığını, Uygulamadan veya içeriğinden sorumlu olmadığını ve Apple'ın bu Şartları uygulama hakkına sahip üçüncü taraf lehdarı olduğunu kabul edersin.
Android'de bu Uygulama sana satılmaz, lisanslanır. Uygulamayı indirmek ve satın alma yapmak için Google Play'i kullanman ayrıca Google Play Hizmet Şartları'na tabidir.`,
  },
  {
    number: '7.',
    title: 'İADELER',
    content: `Tüm uygulama-içi satın almalar ve abonelikler Apple tarafından işlenir. İadeler yalnızca Apple tarafından, Apple'ın App Store iade politikasına göre yürütülür. Şirket ödemeleri doğrudan işlemez ve kendi inisiyatifiyle ayrı nakit iadesi yapmaz. İade talep etmek için Apple'ın "Report a Problem" sayfasını (https://reportaproblem.apple.com) kullan veya Apple Destek'e başvur.
Android'de tüm uygulama-içi satın almalar ve abonelikler Google Play tarafından işlenir. İadeler Google Play'in iade politikasına göre yürütülür. Şirket ödemeleri doğrudan işlemez ve kendi inisiyatifiyle ayrı nakit iadesi yapmaz. İade talep etmek için Google Play'in iade sürecini izle veya Google Play Yardım'a başvur.`,
  },
  {
    number: '8.',
    title: 'KABUL EDİLEBİLİR KULLANIM',
    content: `Uygulamayı yalnızca amaçlanan eğlence ve odak-antrenman amaçlarıyla kullanmayı kabul edersin; hesap bilgilerinin güvenliğinden ve hesabın üzerinden yapılan işlemlerden sen sorumlusun. Şunları yapmayacağını kabul edersin:
• Haksız avantaj sağlamak veya normal oynanışı bozmak için açık, hile, bot, script veya otomasyon kullanmak;
• Oyun verilerini, bakiyeleri veya oyun-içi ekonomiyi manipüle etmek, kurcalamak veya değiştirmeye çalışmak;
• Oyun-içi sanal para veya eşyaları (Gold veya sanal $ gibi) üçüncü şahıslara gerçek para veya gerçek değer karşılığı almaya, satmaya veya takas etmeye çalışmak (gerçek dünya işlemi);
• Yasanın izin verdiği haller dışında Uygulamayı tersine mühendislemek, kaynak kodunu çıkarmaya çalışmak;
• Uygulamaya yetkisiz yollarla erişmek, sunucularımızı aksatmak veya başka hesap/sistemlere yetkisiz erişmeye çalışmak;
• Uygulamayı herhangi bir yasa dışı amaçla veya bu Şartlara ya da geçerli yasaya aykırı kullanmak.`,
  },
  {
    number: '9.',
    title: 'HESABIN ASKIYA ALINMASI VE FESİH',
    content: `Oyunun ve topluluğunun bütünlüğünü korumak için; bu Şartları ihlal ettiğini veya diğer oyunculara ya da Hizmete zarar veren bir davranışta bulunduğunu makul şekilde tespit edersek, Uygulamaya veya belirli özelliklere erişimini askıya alabilir, kısıtlayabilir veya sonlandırabiliriz. Bir ihlal tespit edildiğinde, hesabı askıya alabilir ve etkilenen oyun-içi eşyalara erişimi kaldırabilir veya iptal edebiliriz.

Tüm oyun-içi eşyalar sanal, lisanslı (mülkiyet değil) ve gerçek dünya parasal değeri taşımadığından, bu tür bir askıya alma veya kaldırma sana tazminat hakkı vermez. Ayrıca istediğin zaman Uygulamayı kullanmayı bırakıp hesabını silebilirsin (bkz. Bölüm 10). Nitelikleri gereği fesihten sonra geçerli kalması gereken hükümler — feragatler, sorumluluk sınırı ve uygulanacak hukuk dahil — geçerliliğini sürdürür.`,
  },
  {
    number: '10.',
    title: 'HESAP SİLME',
    content: `Hesabını istediğin zaman Uygulama içinden, Profil → Hesap Bilgisi → "Çıkış yap / Hesabı sil" → "Hesabı Sil" yoluyla kalıcı olarak silebilirsin. Hesap silme; yasal, muhasebe, güvenlik veya dolandırıcılık-önleme amaçlarıyla tutmamız gereken sınırlı kayıtlar ile rutin döngüde temizlenen yedekler hariç, ilişkili hesap ve oynanış verilerini aktif sistemlerimizden kaldıran tam bir zincirleme veri silmesi tetikler. Hesabını silmek, Uygulamaya ve onunla ilişkili sanal para veya eşyalara erişimini sonlandırır; bunlar (gerçek dünya değeri olmayan sanal içerik olarak) iade veya kurtarma kapsamında değildir.`,
  },
  {
    number: '11.',
    title: 'FERAGATLER',
    content: `Finansal tavsiye değildir; gerçek borsa değildir. CryptoHighway yalnızca eğlence ve odak-antrenman amaçlı bir oyundur. Gerçek bir kripto para borsası, aracı, cüzdan veya finansal hizmet değildir. Uygulamadaki hiçbir şey finansal, yatırım, işlem, vergi veya hukuki tavsiye, teklif, davet veya öneri teşkil etmez ve hiçbir şey gerçek dünya işlem veya yatırım sonucu garanti etmez. Uygulamada gösterilen gerçek fiyat verisi, oyun içi canlı bağlam olarak "olduğu gibi" sağlanır; gecikmeli, hatalı veya kesintili olabilir.

"Olduğu gibi." Yasanın izin verdiği azami ölçüde Uygulama, satılabilirlik, belirli bir amaca uygunluk ve ihlal-etmeme zımni garantileri dahil olmak üzere açık ya da zımni hiçbir garanti olmaksızın "olduğu gibi" ve "mevcut olduğu şekilde" sunulur. Uygulamanın kesintisiz, hatasız veya güvenli olacağını ya da sanal bakiye ve verilerin her zaman hatasız korunacağını garanti etmeyiz.`,
  },
  {
    number: '12.',
    title: 'SORUMLULUĞUN SINIRLANDIRILMASI',
    content: `Geçerli yasanın izin verdiği azami ölçüde Şirket ile yöneticileri, çalışanları ve bağlı kuruluşları; Uygulamayı kullanmandan (veya kullanamamandan) doğan ya da bununla ilgili dolaylı, arızi, özel, sonuçsal, cezai veya örnek nitelikte zararlardan ya da veri kaybı, sanal para veya sanal eşya kaybı, kâr kaybı veya itibar kaybından sorumlu olmayacaktır. Sanal para birimleri ve eşyalar gerçek dünya parasal değeri taşımadığından, sanal içeriğin kaybı, kaldırılması veya bozulmasının parasal değeri olmadığını kabul edersin. Bu Şartlardaki hiçbir hüküm, geçerli yasa uyarınca hariç tutulamayan veya sınırlandırılamayan sorumluluğu hariç tutmaz veya sınırlamaz.`,
  },
  {
    number: '13.',
    title: 'UYGULANACAK HUKUK',
    content: `Bu Şartlar, Türkiye Cumhuriyeti yasalarına tabidir ve bunlara göre yorumlanır. Bu Şartlardan veya Uygulamadan doğan ya da bunlarla ilgili anlaşmazlıkların çözümünde, ikamet ettiğin ülkenin yasaları uyarınca sahip olabileceğin zorunlu tüketici-koruma haklarına halel gelmeksizin, Türkiye'nin İstanbul Mahkemeleri ve İcra Daireleri yetkilidir.`,
  },
  {
    number: '14.',
    title: 'ŞARTLARDAKİ DEĞİŞİKLİKLER',
    content: `Uygulamadaki değişiklikleri, uygulamalarımızı veya yasal gereklilikleri yansıtmak için bu Şartları zaman zaman güncelleyebiliriz. Önemli değişiklikler yaptığımızda yukarıdaki "Son Güncelleme" tarihini güncelleriz ve uygun olduğunda Uygulama içinde bildirim sağlarız. Değişiklikler yürürlüğe girdikten sonra Uygulamayı kullanmaya devam etmen, revize edilmiş Şartları kabul ettiğin anlamına gelir. Değişiklikleri kabul etmiyorsan lütfen Uygulamayı kullanmayı bırak ve hesabını sil.`,
  },
  {
    number: '15.',
    title: 'İLETİŞİM',
    content: `Uygulama veya bu Şartlarla ilgili destek, soru ve şikayetlerin için:

Şirket Ünvanı: ${COMPANY_LEGAL_NAME}
E-posta: ${SUPPORT_EMAIL}
Web sitesi: https://cryptohighway.app
Adres: ${COMPANY_ADDRESS}`,
  },
];

// ─────────────────────────────────────────────────────────────
// Şartlar platforma göre (Blok 474 · onay 117 Y-4, 2026-10-26)
// ─────────────────────────────────────────────────────────────
// App Store EULA URL'si bu sayfa. Feragatteki kural (Blok 448, Apple Guideline
// 2.3.10 emsali; `disclaimer.config.ts` › `platformaGore`) burada da geçerli:
// platform bilgisi yoksa Apple-only, `?platform=android` ya da
// `X-Client-Platform: android` §5'in Android maddesini gösterir. Madde yeni
// bayt değildir: onaylı `TERMS_EN/TR` satırının kendisi seçilir (kaynak, sürüm
// ve hash aynen).
function androidMaddesi(sections: Section[], onek: string): string {
  const satir = sections.find((s) => s.number === '5.')?.content.split('\n').find((l) => l.startsWith(onek));
  if (!satir) throw new Error(`Şartlar §5 Android maddesi bulunamadı (${onek})`);
  return satir;
}

export const TERMS_ANDROID_MADDESI: Record<'en' | 'tr', string> = {
  en: androidMaddesi(TERMS_EN, '• On Android, payment'),
  tr: androidMaddesi(TERMS_TR, "• Android'de ödeme"),
};

// Blok 482 (onay 125 Y-1): §4/§6/§7'nin Apple-only satırları (StoreKit · Apple
// markalı cihaz · Apple EULA · yalnız Apple iadesi) Android oyuncuya da gidiyordu.
// §5 kalıbı genişledi: her Android eşi kaynakta eşi olan Apple satırının hemen
// altında durur. Apple çıktısı Android eşini, Android çıktısı eşin Apple satırını
// çıkarır (tam satır eşitliği). Tek kaynak her platformda doğru söyler (KARAR 16 ·
// AI Agents [990–1020 sn]).
// Blok 485 (onay 126 Y-1): §5'in Apple ödeme maddeleri de Android'de düşer. Yenileme
// maddesinin Google Play eşi var; ödeme/iptal maddesinin eşi 448'in Android maddesi;
// «Apple Account'a tahsil» ve «24 saat içinde yenileme tahsilatı» maddelerinin eşi
// yok (`android: null`): ödeme hesabını Android maddesi zaten söyler, Google'a süre
// iddiası yazılmaz.
interface AndroidEsi {
  bolum: string;
  /** Android çıktısında düşen Apple satırı. */
  apple: string;
  /** Apple çıktısında düşen Android satırı; `null` → eşsiz düşüş. */
  android: string | null;
}

function esler(sections: Section[], androidOnek: string): AndroidEsi[] {
  return sections.flatMap((s) => {
    const satirlar = s.content.split('\n');
    return satirlar.flatMap((l, i): AndroidEsi[] => {
      if (!l.startsWith(androidOnek)) return [];
      if (i === 0) throw new Error(`Şartlar §${s.number} Android eşinin üstünde Apple satırı yok`);
      return [{ bolum: s.number, apple: satirlar[i - 1], android: l }];
    });
  });
}

function essizler(sections: Section[], appleOnekleri: string[]): AndroidEsi[] {
  const bes = sections.find((s) => s.number === '5.')!.content.split('\n');
  return appleOnekleri.map((onek) => {
    const satir = bes.find((l) => l.startsWith(onek));
    if (!satir) throw new Error(`Şartlar §5 Apple maddesi bulunamadı (${onek})`);
    return { bolum: '5.', apple: satir, android: null };
  });
}

const sirala = (e: AndroidEsi[]) => e.sort((a, b) => parseInt(a.bolum) - parseInt(b.bolum));

export const TERMS_ANDROID_ESLERI: Record<'en' | 'tr', AndroidEsi[]> = {
  en: sirala([
    ...esler(TERMS_EN, 'On Android,'),
    ...esler(TERMS_EN, '• On Android,'),
    ...essizler(TERMS_EN, ['• Payment is charged to your Apple Account', '• Your Apple Account is charged for renewal']),
  ]),
  tr: sirala([
    ...esler(TERMS_TR, "Android'de"),
    ...esler(TERMS_TR, "• Android'de"),
    ...essizler(TERMS_TR, ['• Ödeme, satın alma onayında Apple Hesabına', '• Apple Hesabın, mevcut dönemin']),
  ]),
};

/** Android dışında Android eşlerini çıkarır; Android'de Apple satırlarını çıkarır, §6 başlığını seçer. */
export function termsPlatformaGore(sections: Section[], lang: 'en' | 'tr', platform: IstemciPlatform | undefined): Section[] {
  const android = platform === 'android';
  const dusen = new Set(
    TERMS_ANDROID_ESLERI[lang].flatMap((e) => (android ? [e.apple] : e.android === null ? [] : [e.android])),
  );
  return sections.map(({ androidTitle, ...s }) => ({
    ...s,
    title: android && androidTitle ? androidTitle : s.title,
    content: s.content.split('\n').filter((l) => !dusen.has(l)).join('\n'),
  }));
}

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
  // Y-09 (2026-08-14) — açık ?lang= seçimi HER ZAMAN kazanır (sayfadaki
  // dil düğmeleri buna dayanır); parametre yoksa uygulamanın beyan ettiği
  // dil (Accept-Language → resolveLocale) kullanılır. Eskiden başlık hiç
  // okunmuyordu: TR telefondan açılan sözleşme İngilizce geliyordu.
  // ⚠ İKİZ: aynı kusur `site.shell.ts`te de vardı ve orada düzeltildi.
  // Tekrarlı `?lang=` Express'te DİZİ olur; cast onu gizliyordu → 500.
  // Ayrıştırma tek kaynaktan okunur ki bir daha ayrışmasın.
  const q = langParam(req.query.lang);
  if (q === 'tr' || q === 'en') return q;
  return req.locale ?? 'en';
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
  // Blok 476: dil Accept-Language'dan seçilir → önbellek dile göre ayrışır.
  res.vary('Accept-Language');
  res.send(html);
});

router.get('/terms', (req: Request, res: Response) => {
  const lang = pickLang(req);
  // Blok 474: abonelik maddesi platforma göre (iOS'ta Google Play/Android geçmez).
  const platform = istemciPlatformu(req.query, req.headers);
  const androidEki = platform === 'android' ? 'platform=android' : '';
  const html = lang === 'tr'
    ? renderHtml({
        pageTitle: 'Kullanım Şartları',
        headerTitle: 'Kullanım Şartları',
        lastUpdatedLabel: `Son Güncelleme: ${LAST_UPDATED}`,
        sections: termsPlatformaGore(TERMS_TR, 'tr', platform),
        lang: 'tr',
        altLangUrl: androidEki ? `/terms?${androidEki}` : '/terms',
        altLangLabel: 'English',
      })
    : renderHtml({
        pageTitle: 'Terms of Use',
        headerTitle: 'Terms of Use',
        lastUpdatedLabel: `Last Updated: ${LAST_UPDATED}`,
        sections: termsPlatformaGore(TERMS_EN, 'en', platform),
        lang: 'en',
        altLangUrl: androidEki ? `/terms?lang=tr&amp;${androidEki}` : '/terms?lang=tr',
        altLangLabel: 'Türkçe',
      });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.vary('Accept-Language');
  res.vary('X-Client-Platform');
  res.send(html);
});

export default router;
