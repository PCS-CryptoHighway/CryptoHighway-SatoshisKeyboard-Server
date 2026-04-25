# App Review Information — Copy/Paste for ASC Submission

> **Hedef:** ASC → My Apps → CryptoHighway → iOS App → **App Review Information** sekmesi. Bu metni "Notes" alanına yapıştır. Demo credentials'ı kullanmak üzere sunucuda demo hesap oluşturulduktan sonra burayı güncelle.

---

## Notes (Reviewer için mesaj)

```
Thank you for reviewing CryptoHighway — Laser Focus Again (LFA).

=== CORE NATURE OF THE APP ===

LFA is a simulated sci-fi focus-training game. The primary gameplay is a biological action-per-second combo mechanic, culminating in a short "Omegatsu" boss phase. Players build streaks by completing one Omegatsu per day.

Important compliance notes for this review:

1. NO REAL MONEY: All in-game currencies (P1X, Gold) and items are entirely virtual. They have no real-world monetary value and cannot be exchanged for money, cryptocurrency, or any real asset.

2. P1X IS GAMEPLAY-ONLY (cannot be purchased): P1X is the primary in-game reward currency, earned exclusively through gameplay (Laser Focus Again combo loops and Omegatsu rewards). It is NOT sold in any IAP product. Subscriptions and Gold packs grant only Gold + virtual items + consumable scrolls — never P1X. New accounts receive a small starter P1X balance as a welcome bonus; all subsequent P1X must be earned by playing.

3. NO REAL TRADING OR CRYPTO TRANSFER: The app displays cryptocurrency names and public market prices (sourced from CoinGecko's public API) for simulated-gameplay context only. No real trading, transfer, custody, mining, or wallet operations take place. This aligns with App Store Guideline 3.1.5(a) and matches the precedent set by apps such as Cryptomania — Trading Simulator, Lebit, Trading Game — Stock Simulator, and TEFS.

4. SUBSCRIPTIONS ARE VIRTUAL CONTENT: Four auto-renewable subscription tiers (Basic, Premium, Pro, Ultimate) and one non-consumable Starter Pack grant in-game Gold + items + consumable scrolls with cosmetic passive effects that speed up gameplay. Three consumable Gold packs (1k / 5k / 25k Gold) are also available as one-time IAPs. Auto-renewal and cancellation terms are disclosed in each product description and in the first-launch disclaimer modal.

5. SIMULATED GAMBLING FLAG = YES: We have flagged the app as 17+ with "Frequent/Intense Simulated Gambling" enabled. LFA contains simulated drops and randomized item tiers; the in-game Quantum Forge upgrade system shows the exact success probability before each attempt and offers a deterministic 100% guaranteed upgrade path when the player commits the maximum resources (equal-level sacrifice + 5 Boost Scrolls). No real money gambling is present.

6. FIRST-LAUNCH DISCLAIMER: On initial launch the app shows a non-dismissible modal outlining all points above. The user must tap "I Understand" to continue. This text is also fetched from the backend at /app-disclaimer.

=== DEMO ACCOUNT ===

Email:    [REVIEWER_DEMO_EMAIL]
Password: [REVIEWER_DEMO_PASSWORD]

This account has been pre-seeded via an internal setup script and includes:
  • Active Basic subscription (early-adopter gift grant)
  • 100,000 Gold, 1,000 Refinement Boost Scrolls, 1,000 Copy Scrolls
  • Every equipment item at Standard / Paragon / Ancient levels (10 quantity each)
  • Sample LFA gameplay history

=== DEMO FLOW (3 min) ===

1. Launch → first-launch disclaimer appears → tap "I Understand".
2. Sign in with the demo credentials above.
3. Activity tab → tap the LFACore card repeatedly to build combo → tap the orange Ultimate button (appears after a few taps) → tap the purple Omegatsu button → watch the 3.7 s boss phase → receive a virtual item drop.
4. Streak tab (right-most) → shows "1 day streak" after the Omegatsu completes.
5. Terminal tab (middle) → Premium CTA is visible → tap → PurchaseScreen → Basic tier shows "ACTIVE — Early Supporter"; Premium / Pro / Ultimate subscriptions, three Gold packs, and a one-time Starter Pack are available for sandbox purchase. Try a sandbox Premium purchase — tier card updates to "ACTIVE" and inventory receives Gold + items + scrolls (no P1X is granted, by design).
6. Profile → Inventory → browse pre-seeded items at different rarity tiers.
7. Profile → Account → Delete Account is available with re-authentication (per Guideline 5.1.1(v)).

=== PRIVACY ===

  • Privacy Policy URL: https://[HOST]/privacy-policy
  • Data collected: email, Firebase Auth user ID, device push notification token, purchase history, LFA gameplay telemetry (combo / streak / anti-cheat signals).
  • Third-party services: Apple StoreKit, Apple Push Notification service, Firebase Authentication, Firebase Cloud Messaging, CoinGecko (one-way public price read).
  • No advertising or analytics SDKs. No cross-app tracking. App Tracking Transparency prompt is not shown because no tracking takes place.
  • Privacy Manifest (PrivacyInfo.xcprivacy) is included and declares all accessed API categories.

=== CONTACT ===

Business entity:  Pcs Yazılım Organizasyon Limited Şirketi
Support email:    [SUPPORT_EMAIL]
Region:           EU Trader Status is completed.

If any part of the review needs additional context (e.g., the simulated nature of market data or the role of virtual currencies), please reach out at [SUPPORT_EMAIL] — we will respond within one business day.

Thank you.
```

---

## Doldurulacak Placeholder'lar (launch build öncesi)

| Placeholder | Nereden | Notu |
|---|---|---|
| `[REVIEWER_DEMO_EMAIL]` | Sen belirleyeceksin (ör. `reviewer@cryptohighway.app`) | Bounce riski için iCloud değil, Gmail/şirket domain |
| `[REVIEWER_DEMO_PASSWORD]` | 1Password'de güvenli üret (16+ char mixed) | Sadece Review Notes'ta kalsın |
| `[HOST]` | Privacy Policy'yi host ettiğin yer | GitHub Pages ise `yusuf.github.io/cryptohighway-privacy` gibi |
| `[SUPPORT_EMAIL]` | Şirket iletişim | Pcs Yazılım domain veya Gmail |

---

## Submit Sırası

1. Yukarıdaki Notes'u temiz kopyala → ASC → App Review Information → Notes alanına yapıştır
2. Contact Information alanları (First Name, Last Name, Phone, Email) Pcs Yazılım iletişim bilgileri
3. Demo account fields (ASC'nin ayrı field'ı var):
   - Sign-in Required: YES
   - Username: `[REVIEWER_DEMO_EMAIL]`
   - Password: `[REVIEWER_DEMO_PASSWORD]`
4. Attachment: Opsiyonel — first-launch disclaimer modal'ın screenshot'ını ekle (reviewer compliance'ı hızlı doğrular)

## Güvenlik

- Bu dosyayı **git'e commit ETME** credentials ile doldurulduktan sonra. `.gitignore`'a ekle:
  ```
  docs/review-notes-filled.md
  ```
- Template olarak bu dosya (placeholder'larla) commit'te kalabilir.
- Dolu versiyonu 1Password vault'unda sakla, submit esnasında kopyala.
