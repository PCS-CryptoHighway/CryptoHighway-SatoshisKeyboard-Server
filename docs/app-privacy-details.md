# App Privacy Details — ASC Nutrition Label Form Guide

> **⚠️ BAYAT UYARISI (2026-08-09):** Bu rehber, 2026-08-06 tarihli
> `PrivacyInfo.xcprivacy` manifest genişlemesinden ÖNCE yazıldı ve artık
> binary gerçeğinin gerisinde. ASC App Privacy form cevapları manifest ile
> eşitlenecek — güncel hedef cevaplar:
>
> - **Email Address / Name / User ID / Purchase History / Product Interaction / Device ID** → Collected, **Linked to user**, tracking = **No**
> - **Other Diagnostic Data** → Collected, **NOT linked** to user, tracking = **No**
> - **"Data Used to Track You"** → boş (tracking = **No**)
>
> Aşağıdaki eski içerik referans için korunuyor; çelişkide manifest kazanır
> (`CryptoHighwayIOS/CryptoHighway/PrivacyInfo.xcprivacy`).

> **Hedef:** ASC → My Apps → CryptoHighway → **App Privacy** sekmesi.
> Bu doküman Apple'ın "App Privacy Details" formunu nasıl dolduracağının
> step-by-step rehberidir. Her data type için: collected? linked to
> user? used for tracking? amaç. iOS code grep'iyle doğrulanmış güncel
> durum (Plan §25.1 #15 + §2.2).
>
> **Doğrulama (2026-04-26 grep):**
> - Tracking SDK: **YOK** (no Mixpanel, AppsFlyer, Amplitude, Crashlytics,
>   Bugsnag, Sentry, FirebaseAnalytics) — `grep -r "Mixpanel\|AppsFlyer..." `
>   ile zero hit.
> - Used SDK'lar: `FirebaseAuth` (kimlik doğrulama), `FirebaseMessaging`
>   (push notifications). Hiçbiri tracking/analytics değil.

---

## 1. Master Toggle: "Do you or your third-party partners use data for tracking?"

**Answer: NO**

CryptoHighway uygulaması ne kendi kodu ne de bağlı SDK'lar üzerinden
cross-app/website tracking yapmaz. ATT (App Tracking Transparency) prompt
gerekmez; `NSUserTrackingUsageDescription` Info.plist'te yoktur.

---

## 2. Data Types Collected

Apple form'unda her bir kategori için: "Yes, we collect this data" / "No"
seçilir. Aşağıdaki tabloya göre işaretle:

### 2.1 Contact Info

| Sub-type | Collect? | Linked to User? | Used for Tracking? | Purposes |
|---|---|---|---|---|
| **Email Address** | YES | YES | NO | App Functionality, Account Management |
| Name | NO | — | — | — |
| Phone Number | NO | — | — | — |
| Physical Address | NO | — | — | — |
| Other User Contact Info | NO | — | — | — |

> Email Firebase Auth ile alınır; account creation, sign-in, ve
> reauthentication-on-deletion için kullanılır. Üçüncü taraflara
> paylaşılmaz.

### 2.2 Health & Fitness

Tümü NO. (Health/Fitness verisi toplanmaz.)

### 2.3 Financial Info

| Sub-type | Collect? | Linked to User? | Used for Tracking? | Purposes |
|---|---|---|---|---|
| Payment Info | NO | — | — | (StoreKit Apple tarafında işler; IAP token'ları teslimat doğrulama için backend'e gelir, kart bilgisi değil) |
| Credit Info | NO | — | — | — |
| Other Financial Info | NO | — | — | — |

### 2.4 Location

Tümü NO. (Konum verisi toplanmaz; `NSLocationWhenInUseUsageDescription`
Info.plist'te yok.)

### 2.5 Sensitive Info

Tümü NO.

### 2.6 Contacts

NO. (Telefon rehberi okunmaz.)

### 2.7 User Content

| Sub-type | Collect? | Linked to User? | Used for Tracking? | Purposes |
|---|---|---|---|---|
| Photos or Videos | NO | — | — | (Kullanıcı avatar'ı pre-defined image set'inden seçilir; kullanıcı yüklemez) |
| Customer Support | NO | — | — | (E-posta destek var ama içerik AI/ASC'ye toplu olarak gönderilmiyor) |
| Other User Content | NO | — | — | — |

### 2.8 Browsing History

NO.

### 2.9 Search History

NO.

### 2.10 Identifiers

| Sub-type | Collect? | Linked to User? | Used for Tracking? | Purposes |
|---|---|---|---|---|
| **User ID** | YES | YES | NO | App Functionality, Analytics (in-game stats only) |
| **Device ID** | YES | YES | NO | App Functionality (push notification token routing) |

> User ID = Firebase Auth UID + our backend `User.id` (UUID). Account
> kimliği için zorunlu.
>
> Device ID = APNs push token (FCM). Sadece bu cihaza notification
> gönderebilmek için saklanır. Cross-app tracking için kullanılmaz.

### 2.11 Purchases

| Sub-type | Collect? | Linked to User? | Used for Tracking? | Purposes |
|---|---|---|---|---|
| **Purchase History** | YES | YES | NO | App Functionality (subscription/IAP delivery), Account Management |

> StoreKit Transaction'ları + backend `UserSubscription` / `Purchase` /
> `SubscriptionGrantLog` kayıtları. Apple Guideline 3.1.1 zorunluluğu —
> reviewer'a "what did this user buy" açık.

### 2.12 Usage Data

| Sub-type | Collect? | Linked to User? | Used for Tracking? | Purposes |
|---|---|---|---|---|
| **Product Interaction** | YES | YES | NO | App Functionality (LFA gameplay state — combo/streak/Omegatsu progression) |
| Advertising Data | NO | — | — | — |
| Other Usage Data | NO | — | — | — |

> "Product Interaction" = LFA gameplay metrics: tap timestamps, combo
> values, peak APS (anti-cheat signal), Omegatsu boss phase results,
> chain count, daily streak. Kullanıcının cihazından sunucuya WS
> üzerinden iletilir. Üçüncü taraflara açılmaz; sadece oyunu
> oynatabilmek + leaderboard sıralayabilmek + anti-cheat flag için.

### 2.13 Diagnostics

| Sub-type | Collect? | Linked to User? | Used for Tracking? | Purposes |
|---|---|---|---|---|
| Crash Data | NO | — | — | (Apple'ın opt-in cihaz raporu var ama biz kendi Crashlytics/Sentry kullanmıyoruz) |
| Performance Data | NO | — | — | — |
| Other Diagnostic Data | NO | — | — | — |

### 2.14 Other Data

NO.

---

## 3. Purposes Mapping (Apple form'unun `Purposes` step'inde her data
type için seçilen)

Apple her "YES" işaretlenen data type için bir veya daha fazla amaç
seçtirir. Kullanılan amaç enumları:

- **App Functionality** — kullanıcı oyunu oynayabilsin diye zorunlu.
  Email/User ID/Device ID/Purchase History/Product Interaction tümünde
  seçilir.
- **Account Management** — Email + User ID için ek seçim.
- **Analytics** — sadece in-game leaderboard + UserStats için (User ID
  + Product Interaction). Üçüncü taraf analytics değil.
- **Developer's Advertising or Marketing** — KULLANILMIYOR
- **Third-Party Advertising** — KULLANILMIYOR
- **Personalization** — KULLANILMIYOR
- **Fraud Prevention, Security, and Compliance** — Product Interaction
  (anti-cheat APS flatline detection) için ek seçim.
- **Other Purposes** — KULLANILMIYOR

---

## 4. Linked to User? (Identity binding)

Tüm "YES" işaretlenen data types kullanıcının User ID ile linked'tir
(account-bound data). Anonim/aggregated kullanım yok.

---

## 5. Used for Tracking? (ATT scope)

**HEPSI: NO**

Apple'ın "tracking" tanımı: cross-app/website veri eşleştirme. Bizim
backend hiçbir veriyi başka uygulama / web sitesi verisiyle
ilişkilendirmiyor; üçüncü taraflara tracking için satılmıyor. ATT
prompt gerekmez.

---

## 6. Privacy Manifest (PrivacyInfo.xcprivacy) Cross-Reference

`CryptoHighway/PrivacyInfo.xcprivacy` dosyası ASC App Privacy
formundan ayrı (binary-level declaration). Şunları içermesi zorunlu:

| Required API Category | Reason Code | Why |
|---|---|---|
| `NSPrivacyAccessedAPICategoryUserDefaults` | `CA92.1` | App-restricted user prefs (`@AppStorage`) |
| `NSPrivacyAccessedAPICategoryFileTimestamp` | `C617.1` | File metadata read (image cache) |
| `NSPrivacyAccessedAPICategoryDiskSpace` | `E174.1` | Storage check |
| `NSPrivacyAccessedAPICategorySystemBootTime` | `35F9.1` | Anti-tamper / uptime for analytics |

`NSPrivacyTracking` = `false` (matches ATT decision above).
`NSPrivacyTrackingDomains` = `[]`.
`NSPrivacyCollectedDataTypes` = boş bırakılabilir (ASC form authoritative).

---

## 7. Submit Order

1. ASC → My Apps → CryptoHighway → App Privacy
2. **Privacy Choices**: "Edit" → tracking master toggle = NO (§1)
3. **Data Types**: "Edit" → Each Data Type'ı §2'deki tabloya göre işaretle
4. **Purposes**: her seçili data type için §3'teki amaç(lar)ı seç
5. **Linked**: tümü "Linked to the user" (§4)
6. **Used for tracking**: tümü "Not used for tracking" (§5)
7. Save → "Publish" — App Privacy section onaylandı

ASC form draft halinde "Save Draft" alır; binary submission'a kadar tek
tek revize edebilirsin.

---

## 8. Compliance Validation Checklist (launch öncesi)

- [ ] ASC App Privacy section published
- [ ] PrivacyInfo.xcprivacy binary'ye eklenmiş + 4 reason code listed
- [ ] Info.plist'te `NSUserTrackingUsageDescription` YOK (ATT olmadığını teyit et)
- [ ] Backend hiçbir analytics endpoint'i (Mixpanel, GA, etc) çağırmıyor —
  `grep -r "analytics\.send\|track(" src/` zero hit beklenir
- [ ] iOS hiçbir analytics SDK import etmiyor — `grep -r "import Mixpanel\|import Amplitude\|import Crashlytics" CryptoHighwayIOS/CryptoHighway` zero hit beklenir
- [ ] Privacy Policy URL ASC App Information sekmesinde set (ayrı doku §15.2)

---

## 9. Cross-Reference

- `docs/privacy-policy.md` — host edilecek user-facing privacy policy doc
- `docs/review-notes.md` — reviewer Notes alanına yapıştırılacak metin (Privacy bölümü §6 ile birebir tutarlı)
- Plan §11.1 ASC sekmesi field listesi
- Plan §15.6 Analytics/ATT doğrulaması
