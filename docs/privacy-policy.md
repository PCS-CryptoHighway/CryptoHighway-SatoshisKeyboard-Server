# CryptoHighway — Privacy Policy

**Effective Date:** [TO BE SET AT LAUNCH]
**Last Updated:** [TO BE SET AT LAUNCH]

> **Draft notice.** This document is a compliance draft prepared for legal review. Do not publish until reviewed by qualified counsel familiar with KVKK (Turkey) and GDPR (EU).

---

## 1. Who We Are

CryptoHighway (the "App") and the "Laser Focus Again" game are operated by:

**PCS YAZILIM ORGANIZASYON LİMİTED ŞİRKETİ**
[Registered address — to be inserted]
[Commercial registry number — to be inserted]
[VAT / tax ID — to be inserted]
Contact: [support@cryptohighway.app — or official support email]

For the purposes of the Turkish Personal Data Protection Law No. 6698 ("KVKK") and the EU General Data Protection Regulation ("GDPR"), we are the **data controller** of the personal data processed through the App.

---

## 2. Scope

This policy explains what personal data we collect when you use the App, why we collect it, how we use it, with whom we share it, how long we keep it, and the rights you have over it.

The App is a simulated sci-fi focus-training game. All in-game currencies (P1X, Gold), items, and rewards are entirely virtual and have no real-world monetary value. No real trading, transfer, custody, or mining of cryptocurrency occurs in the App.

---

## 3. Information We Collect

We collect only the data needed to run the App and fulfil our contract with you.

### 3.1 Account Data

- Email address (provided at sign-up; via Apple Sign-In or Google Sign-In on iOS)
- Display name and avatar (chosen or auto-assigned)
- Authentication identifier issued by Firebase Authentication (a Google service we use to manage log-in)

### 3.2 Device & Technical Data

- Device push-notification token (Apple Push Notification service via Firebase Cloud Messaging) — only if you enable notifications
- Anonymous device identifier provided by the operating system (e.g. `identifierForVendor` on iOS) for account-recovery and abuse-prevention purposes
- Application version, operating system version, locale, and timezone (sent with API requests)
- Server-side request and error logs (IP address, endpoint, timestamp)

### 3.3 Purchase Data

- App Store transaction identifiers returned by Apple after you complete an in-app purchase or subscription
- Subscription status, tier, and renewal state (as reported by Apple)
- Virtual grant history (items and virtual currency credited to your account as a result of a purchase)

We never see your payment card or bank details. All payments are processed by Apple under Apple's own terms and privacy policy.

### 3.4 Gameplay Data

- Laser Focus Again progress (combo count, score, Omegatsu completions, streak, daily activity date)
- Inventory (virtual items and virtual currency balances in the game)
- Leaderboard entries (display name, score, peak APS)
- Anti-cheat signals (action-per-second history, macro-detection flags) kept for a short retention window to protect game integrity

### 3.5 Data We Do **Not** Collect

- We do **not** use advertising or marketing SDKs.
- We do **not** use third-party analytics or attribution SDKs (such as Mixpanel, Amplitude, AppsFlyer, Firebase Analytics, Adjust).
- We do **not** access your contacts, photos, microphone, camera, location, health data, motion data, or biometrics.
- We do **not** request App Tracking Transparency permission because we do not track you across other apps or websites.
- We do **not** collect any data about anyone under the minimum age specified in Section 8.

---

## 4. How We Use Your Data

We use your data only for the following purposes:

| Purpose | Categories of data used | Legal basis |
|---|---|---|
| Creating and managing your account, logging you in | Account data | Performance of a contract (GDPR Art. 6(1)(b); KVKK Art. 5(2)(c)) |
| Delivering the App's gameplay features (saving progress, inventory, leaderboards) | Gameplay data | Performance of a contract |
| Processing in-app purchases and subscriptions | Purchase data | Performance of a contract |
| Preventing fraud, cheating, and abuse | Gameplay, device, technical data | Legitimate interests (GDPR Art. 6(1)(f)); legitimate interest in service integrity (KVKK Art. 5(2)(f)) |
| Sending you push notifications you have enabled | Push token, account data | Consent (GDPR Art. 6(1)(a)); withdrawable at any time |
| Debugging errors and improving reliability | Technical logs | Legitimate interests |
| Complying with legal obligations (tax, consumer protection) | Account and purchase data | Legal obligation (GDPR Art. 6(1)(c)) |

We do not use your data for automated decision-making that produces legal or similarly significant effects on you.

---

## 5. Third-Party Services

We only share data with the third parties strictly needed to operate the App.

| Service | Data shared | Purpose |
|---|---|---|
| Apple (App Store, Sign in with Apple, StoreKit, APNs) | Purchase transactions, notification tokens | Payments, authentication, notifications |
| Firebase Authentication (Google LLC) | Email, authentication identifier | Secure log-in |
| Firebase Cloud Messaging (Google LLC) | Push notification token, message content | Delivering notifications |
| Cloud hosting provider (AWS, ireland/europe region) | All server-side data listed above | Hosting, database, logging |
| CoinGecko | No personal data — we fetch public market prices one-way | Displaying simulated market data |

Each of these providers acts as a processor on our behalf (except Apple, which is an independent controller for App Store and payment data under Apple's own terms). All providers are bound by data-processing agreements or equivalent commitments.

We do **not** sell your personal data. We do **not** share your personal data for advertising.

---

## 6. International Data Transfers

Our cloud hosting is located in the European Union. When personal data is transferred outside the European Economic Area (for example to Google's Firebase infrastructure or Apple's servers), we rely on European Commission adequacy decisions or Standard Contractual Clauses approved by the European Commission.

---

## 7. How Long We Keep Your Data

| Data | Retention |
|---|---|
| Active account data | For as long as your account exists |
| Deleted account data | Removed within 30 days of account deletion, except where law requires longer retention (e.g. tax records for purchases) |
| Purchase records | 10 years after the purchase (Turkish commercial-law retention requirement) |
| Anti-cheat signals | 90 days from event |
| Server error logs | 30 days |
| Support correspondence | 2 years after your last contact with us |

---

## 8. Children

The App is rated 17+ on the App Store. We do not knowingly collect data from anyone under 17. If you believe a child has created an account, please contact us at [support email] and we will delete the account and its data.

---

## 9. Your Rights

Under KVKK (Article 11) and GDPR (Articles 15–22) you have the right to:

- **Access** the personal data we hold about you
- **Rectify** inaccurate personal data
- **Erase** your personal data ("right to be forgotten")
- **Restrict** or **object** to processing of your personal data
- **Portability** — receive your personal data in a structured, commonly used machine-readable format
- **Withdraw consent** at any time (this does not affect the lawfulness of processing before withdrawal)
- **Lodge a complaint** with your local data-protection authority — in Turkey, the Personal Data Protection Authority (KVKK Kurumu); in the EU, your national supervisory authority

### 9.1 How to exercise your rights

**Account deletion is available directly in the App**: Settings → Account → Delete Account. Once you confirm, we begin the deletion process described in Section 7.

For any other request, email us at [support email]. We respond within 30 days (GDPR) / 30 days (KVKK Art. 13 — extendable once by 30 days with notice).

---

## 10. Security

We implement appropriate technical and organisational measures to protect your data:

- Transport-layer security (HTTPS / TLS) for all data in transit
- Database encryption at rest (provided by our hosting provider)
- Access controls and least-privilege principles for our staff
- Independent verification of Apple in-app purchase receipts using Apple's App Store Server Library and certificate-chain validation
- Password hashing via industry-standard algorithms through Firebase Authentication

No system is perfectly secure. If a data breach occurs that is likely to result in a risk to your rights and freedoms, we will notify the relevant data-protection authority within 72 hours as required by GDPR Article 33, and affected users without undue delay.

---

## 11. Automated Decision-Making

The App uses automated systems to detect cheating and unusual play patterns (for example, impossibly high action-per-second rates). A flagged account may have its leaderboard entries or streak excluded. This does not result in account termination without human review and does not affect your legal rights.

---

## 12. Changes to This Policy

We may update this policy from time to time. When we do, we will update the "Last Updated" date at the top. If changes are material, we will notify you in the App before they take effect. Continued use of the App after changes take effect means you accept the updated policy.

---

## 13. Contact

**Data Controller:** PCS YAZILIM ORGANIZASYON LİMİTED ŞİRKETİ
**Email:** [support email]
**Postal address:** [registered address]

For KVKK-specific requests, you may also contact us via the methods listed in Article 13 of KVKK (notary, registered mail, secure email).

---

## Appendix A — Supplementary Notices

### A.1 California Residents (CCPA/CPRA)
We do not sell or share personal data for cross-context behavioural advertising. California residents have the right to know, delete, correct, and limit use — the same access/deletion methods in Section 9 apply.

### A.2 UK Residents (UK GDPR)
Your rights under UK GDPR mirror those in Section 9. Complaints may be submitted to the Information Commissioner's Office (ICO).

### A.3 Simulated Content Reminder
All market data (e.g. BTC, ETH prices) displayed in the App is sourced from CoinGecko for simulation purposes. The App does not facilitate real trading, transfer, custody, or mining of any cryptocurrency or financial instrument. Virtual currencies (P1X, Gold) and items cannot be exchanged for real-world money or assets.

### A.4 Simulated Gambling and the Quantum Forge
The App is rated 17+ on the App Store and carries Apple's "Frequent/Intense Simulated Gambling" flag because the Omegatsu boss-phase reward roll uses a randomized item-tier drop table. No real money is wagered or received at any point.

For its in-game upgrade system ("Quantum Forge"), the App **always** displays the exact success probability before the player commits any resources, and provides a deterministic 100%-guaranteed upgrade path: committing maximum resources (an equal-level sacrifice item plus 5 Boost Scrolls) always succeeds. There is therefore an explicit, non-random progression route that does not depend on chance.

P1X — the App's primary in-game reward currency — is earned exclusively through gameplay (Laser Focus Again combos and Omegatsu rewards). P1X is never sold, never traded, and is not included in any subscription or in-app purchase.

### A.5 Currency-Specific Disclosure
| Currency | Earned in-game? | Purchasable as IAP? | Real-world value? |
|---|---|---|---|
| **P1X** | Yes (gameplay only) | **No** — never sold | None |
| **Gold** | Yes (LFA drops, marketplace earnings) | Yes (Gold packs, virtual content) | None |

Items, equipment levels, and forge upgrades are virtual content tied to your account and have no real-world value. They cannot be cashed out, transferred outside the App, or exchanged for cryptocurrency.
