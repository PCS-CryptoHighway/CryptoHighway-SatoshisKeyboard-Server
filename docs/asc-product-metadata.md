# ASC In-App Purchase Metadata — Copy/Paste Ready

> **Hedef:** App Store Connect → Monetization → In-App Purchases (veya Subscriptions) sekmesine **11 ürün** ekle, aşağıdaki alanları kopyala-yapıştır.
>
> **Karakter sınırları (Apple):**
> - Display Name: 30 char
> - Subtitle: 45 char (auto-renewable subscription için opsiyonel)
> - Description: 4000 char
>
> **Price Tier ↔ USD (Apple klasik tier tablosu — tek gerçek hedef USD'dir):**
> Tier 1 = $0.99 · Tier 2 = $1.99 · Tier 5 = $4.99 · Tier 9 = $8.99 · Tier 10 = $9.99 · Tier 45 = $44.99.
> ASC girişinde ürünün fiyatını bu dosyadaki USD değeriyle karşılaştırarak doğrula.
>
> **Zorunlu compliance notu (her description içinde):** Virtual content + no real-world value + auto-renewal disclosure (sub'lar).

> ---
>
> 🔴 **GOLD SAYILARI TEK KAYNAKTAN GELİR — ELLE YAZILMAZ (2026-09-17 · hüküm 21.275).**
> Bu belge ASC'ye **elle kopyalanan** bir rehberdir; yani buradaki her sayı bir gün
> mağazada oyuncunun önüne çıkar. 2026-08-17'de Gold merdiveni düz hizmete çevrildi
> (Basic 1.500 · Premium 4.000 · Pro 22.500 · Ultimate 225.000; **ilk ay = sonraki
> aylar**) ve iOS metni ile sunucu aynı turda hizalandı — **ama bu belge hizalanmadı
> ve 2026-08-12'de donmuş kaldı.** Sonuç: buradan kopyalayan biri Ultimate için
> **10.000.000 Gold** vaat edecekti; sunucu 225.000 veriyor — **44 kat** yanlış beyan.
> Canlı mağazaya çıkmamış olması iyi şanstı, mekanizma değil.
>
> Tek gerçek: `src/features/subscription/grant/tier-grant.config.ts` → `TIER_GRANTS`.
> Nöbet: `tests/subscription/store-promise-parity.test.ts` → **"ASC BELGESİ"** bloğu
> bu dosyayı okur ve sunucuyla karşılaştırır; ayrışırlarsa süit kırılır.
> Merdiven değişirse ÜÇ yüzey aynı turda değişir: sunucu · iOS metni · bu belge.

---

## 1. `com.cryptohighway.sub.basic` — Auto-Renewable Subscription

- **Reference Name:** Basic Monthly Sub
- **Product ID:** `com.cryptohighway.sub.basic`
- **Subscription Group:** LFA Tiers (yeni group; 4 tier burada)
- **Duration:** 1 Month
- **Price Tier:** Tier 1 (~$0.99)
- **Free Trial:** (opsiyonel) 7 Days

### English (en-US)

**Display Name:** `LFA Basic`

**Subtitle:** `Monthly starter bundle for focus training`

**Description:**
```
Begin your Laser Focus Again (LFA) journey with the Basic tier.

First month:
• 1,500 Gold (virtual in-game currency)
• 3 Boost Scrolls (+5% each on equipment, 100% on keyboards)
• 3 Copy Scrolls (replace the sacrifice: every step on keyboards, up to +9 on equipment)
• Your first equipment item, ready to reforge

Every month after:
• 1,500 Gold
• 2 Boost Scrolls + 1 Copy Scroll

All items are virtual and stay inside the game. They have no real-world value and cannot be exchanged for money, cryptocurrency, or any real asset.

Your subscription auto-renews monthly at the price shown unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in Settings → Apple ID → Subscriptions.
```

### Türkçe (tr)

**Display Name:** `LFA Basic`

**Subtitle:** `Odak antrenmanı için aylık başlangıç paketi`

**Description:**
```
Laser Focus Again (LFA) yolculuğuna Basic paketi ile başla.

İlk ay:
• 1.500 Gold (oyun içi sanal para birimi)
• 3 Boost Scroll (teçhizatta her biri +%5, klavyede %100 başarı)
• 3 Copy Scroll (feda yerine geçer: klavyede her adım, teçhizatta +9'a kadar)
• Reforge'a hazır ilk teçhizat eşyan

Sonraki her ay:
• 1.500 Gold
• 2 Boost Scroll + 1 Copy Scroll

Tüm içerikler sanaldır, oyun içinde kalır. Gerçek dünyada parasal değerleri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.

Aboneliğin her ay otomatik yenilenir, mevcut dönem bitiminden en az 24 saat önce iptal etmezsen görünen ücretle yenileme yapılır. İstediğin zaman Ayarlar → Apple Kimliği → Abonelikler üzerinden yönet veya iptal et.
```

---

## 2. `com.cryptohighway.sub.premium` — Auto-Renewable Subscription

- **Reference Name:** Premium Monthly Sub
- **Product ID:** `com.cryptohighway.sub.premium`
- **Subscription Group:** LFA Tiers
- **Duration:** 1 Month
- **Price Tier:** Tier 2 (~$1.99)
- **Free Trial:** (opsiyonel) 7 Days

### English (en-US)

**Display Name:** `LFA Premium`

**Subtitle:** `Full base equipment set + monthly Gold pack`

**Description:**
```
Commander's Legacy — the Premium tier delivers the full LFA base equipment set every month.

First month:
• 4,000 Gold (virtual in-game currency)
• 10 Boost Scrolls + 5 Copy Scrolls
• One copy of every base equipment item at Standard level
• One APS Master item at Standard level

Every month after:
• 4,000 Gold
• 5 Boost Scrolls + 3 Copy Scrolls
• One copy of every base equipment item at Standard level

Virtual $ (the primary in-game currency) is NOT included in any subscription and cannot be purchased — it is earned exclusively through gameplay (Laser Focus Again combos).

All content is virtual and exists only inside the game. It has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.

Your subscription auto-renews monthly at the price shown unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in Settings → Apple ID → Subscriptions.
```

### Türkçe (tr)

**Display Name:** `LFA Premium`

**Subtitle:** `Tüm taban teçhizat seti + aylık Gold paketi`

**Description:**
```
Commander's Legacy — Premium paketi LFA'nın eksiksiz taban teçhizat setini her ay teslim eder.

İlk ay:
• 4.000 Gold (oyun içi sanal para birimi)
• 10 Boost Scroll + 5 Copy Scroll
• Her taban teçhizat eşyasından 1 adet (Standard seviye)
• Standard seviyesinde 1 APS Master eşyası

Sonraki her ay:
• 4.000 Gold
• 5 Boost Scroll + 3 Copy Scroll
• Her taban teçhizat eşyasından 1 adet (Standard seviye)

Sanal $ (oyunun ana para birimi) hiçbir abonelikte yer almaz ve satın alınamaz — yalnızca oynanış (Laser Focus Again komboları) ile kazanılır.

Tüm içerikler sanaldır ve yalnızca oyun içinde var olur. Gerçek dünyada parasal değerleri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.

Aboneliğin her ay otomatik yenilenir, mevcut dönem bitiminden en az 24 saat önce iptal etmezsen görünen ücretle yenileme yapılır. İstediğin zaman Ayarlar → Apple Kimliği → Abonelikler üzerinden yönet veya iptal et.
```

---

## 3. `com.cryptohighway.sub.pro` — Auto-Renewable Subscription

- **Reference Name:** Pro Monthly Sub
- **Product ID:** `com.cryptohighway.sub.pro`
- **Subscription Group:** LFA Tiers
- **Duration:** 1 Month
- **Price Tier:** Tier 9 (~$8.99)
- **Free Trial:** (opsiyonel) 7 Days

### English (en-US)

**Display Name:** `LFA Pro`

**Subtitle:** `Paragon set on join, monthly resupply`

**Description:**
```
Market Founder — the Pro tier unlocks Paragon-level content for serious operators.

First month:
• 22,500 Gold (virtual in-game currency)
• 15 Boost Scrolls + 8 Copy Scrolls
• Every base and function equipment item at Paragon +0
• APS Master + Omegatsu Master items at Paragon level

Every month after:
• 22,500 Gold
• 8 Boost Scrolls + 5 Copy Scrolls
• Every base equipment item at Standard level
• One APS Master item at Standard level

Virtual $ (the primary in-game currency) is NOT included in any subscription and cannot be purchased — it is earned exclusively through gameplay (Laser Focus Again combos).

All items, currencies, and levels are virtual and stay inside Laser Focus Again. They have no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.

Your subscription auto-renews monthly at the price shown unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in Settings → Apple ID → Subscriptions.
```

### Türkçe (tr)

**Display Name:** `LFA Pro`

**Subtitle:** `Girişte Paragon set, aylık ikmal`

**Description:**
```
Market Founder — Pro paketi ciddi oyuncular için Paragon seviyesi içeriklerin kilidini açar.

İlk ay:
• 22.500 Gold (oyun içi sanal para birimi)
• 15 Boost Scroll + 8 Copy Scroll
• Her taban ve işlev teçhizat eşyası Paragon +0 seviyesinde
• Paragon seviyesinde APS Master + Omegatsu Master eşyaları

Sonraki her ay:
• 22.500 Gold
• 8 Boost Scroll + 5 Copy Scroll
• Her taban teçhizat eşyası Standard seviyede
• Standard seviyede 1 APS Master eşyası

Sanal $ (oyunun ana para birimi) hiçbir abonelikte yer almaz ve satın alınamaz — yalnızca oynanış (Laser Focus Again komboları) ile kazanılır.

Tüm içerikler, para birimleri ve seviyeler sanaldır ve yalnızca Laser Focus Again içinde kalır. Gerçek dünyada parasal değerleri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.

Aboneliğin her ay otomatik yenilenir, mevcut dönem bitiminden en az 24 saat önce iptal etmezsen görünen ücretle yenileme yapılır. İstediğin zaman Ayarlar → Apple Kimliği → Abonelikler üzerinden yönet veya iptal et.
```

---

## 4. `com.cryptohighway.sub.ultimate` — Auto-Renewable Subscription

- **Reference Name:** Ultimate Monthly Sub
- **Product ID:** `com.cryptohighway.sub.ultimate`
- **Subscription Group:** LFA Tiers
- **Duration:** 1 Month
- **Price Tier:** Tier 45 (~$44.99)
- **Free Trial:** (opsiyonel) 7 Days

### English (en-US)

**Display Name:** `LFA Ultimate`

**Subtitle:** `Endgame — full arsenal on day one`

**Description:**
```
Satoshi's Sword — the Ultimate tier is the endgame experience.

First month:
• 225,000 Gold (virtual in-game currency)
• 20 Boost Scrolls + 10 Copy Scrolls
• Every base and function equipment item at Paragon +0
• APS Master + Fire Master + Omegatsu Master + Ultimate Master items at Paragon level

Every month after:
• 225,000 Gold
• 15 Boost Scrolls + 10 Copy Scrolls
• Every base and function equipment item at Paragon +0
• APS Master + Fire Master items at Paragon level

Virtual $ (the primary in-game currency) is NOT included in any subscription and cannot be purchased — it is earned exclusively through gameplay (Laser Focus Again combos).

Designed for players who want the complete arsenal on day one. Nothing in this bundle has real-world monetary value. All items and currencies are virtual and remain inside Laser Focus Again — they cannot be exchanged for real money, cryptocurrency, or any real asset.

Your subscription auto-renews monthly at the price shown unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in Settings → Apple ID → Subscriptions.
```

### Türkçe (tr)

**Display Name:** `LFA Ultimate`

**Subtitle:** `Endgame — ilk günden tam cephanelik`

**Description:**
```
Satoshi's Sword — Ultimate paketi endgame deneyimidir.

İlk ay:
• 225.000 Gold (oyun içi sanal para birimi)
• 20 Boost Scroll + 10 Copy Scroll
• Her taban ve işlev teçhizat eşyası Paragon +0 seviyesinde
• Paragon seviyesinde APS Master + Fire Master + Omegatsu Master + Ultimate Master eşyaları

Sonraki her ay:
• 225.000 Gold
• 15 Boost Scroll + 10 Copy Scroll
• Her taban ve işlev teçhizat eşyası Paragon +0 seviyesinde
• Paragon seviyesinde APS Master + Fire Master eşyaları

Sanal $ (oyunun ana para birimi) hiçbir abonelikte yer almaz ve satın alınamaz — yalnızca oynanış (Laser Focus Again komboları) ile kazanılır.

İlk günden itibaren tam cephaneliği isteyen oyuncular için tasarlandı. Bu pakette hiçbir şeyin gerçek dünyada parasal değeri yoktur. Tüm içerikler ve para birimleri sanaldır ve yalnızca Laser Focus Again içinde kalır — gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.

Aboneliğin her ay otomatik yenilenir, mevcut dönem bitiminden en az 24 saat önce iptal etmezsen görünen ücretle yenileme yapılır. İstediğin zaman Ayarlar → Apple Kimliği → Abonelikler üzerinden yönet veya iptal et.
```

---

## 5. `com.cryptohighway.gold_tier_1` — Consumable (Gold Pack)

- **Reference Name:** Gold Tier 1 (1,000)
- **Product ID:** `com.cryptohighway.gold_tier_1`
- **Type:** Consumable (one-time, stackable, restore-able değil — tüketilir)
- **Price Tier:** Tier 1 (~$0.99)

### English (en-US)

**Display Name:** `1,000 Gold`

**Subtitle:** `Starter Gold pack for Quantum Reforge`

**Description:**
```
Add 1,000 Gold to your inventory.

Gold is a virtual in-game currency used for:
• Quantum Reforge upgrade cost (combined with virtual $)
• Peer-to-peer marketplace trading

With equal-level sacrifice + 5 Boost Scrolls, you reach a guaranteed 100% upgrade success rate at every tier. The app shows the exact success probability before each upgrade attempt, so you always make an informed decision.

Gold is virtual and remains inside the game. It has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.

This is a consumable pack — each purchase adds Gold to your balance.
```

### Türkçe (tr)

**Display Name:** `1.000 Gold`

**Subtitle:** `Quantum Reforge için başlangıç Gold paketi`

**Description:**
```
Envanterine 1.000 Gold ekle.

Gold, oyun içi sanal para birimidir; şunlar için kullanılır:
• Quantum Reforge yükseltme bedeli (sanal $ ile birlikte)
• Oyuncu pazarında ticaret

Aynı seviye feda + 5 Boost Scroll ile her kademede %100 garantili yükseltmeye ulaşırsın. Uygulama, her yükseltme denemesinden önce kesin başarı olasılığını gösterir — böylece her zaman bilinçli karar verirsin.

Gold sanaldır ve oyun içinde kalır. Gerçek dünyada parasal değeri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.

Bu tek seferlik tüketilebilir bir pakettir — her satın alım bakiyene Gold ekler.
```

---

## 6. `com.cryptohighway.gold_tier2` — Consumable (Gold Pack)

- **Reference Name:** Gold Tier 2 (7,500)
- **Product ID:** `com.cryptohighway.gold_tier2`
- **Type:** Consumable
- **Price Tier:** Tier 5 (~$4.99)

### English (en-US)

**Display Name:** `7,500 Gold`

**Subtitle:** `7,500 Gold for Quantum Reforge`

**Description:**
```
Add 7,500 Gold to your inventory.

Gold is a virtual in-game currency used for:
• Quantum Reforge upgrade cost (combined with virtual $)
• Peer-to-peer marketplace trading

With equal-level sacrifice + 5 Boost Scrolls, you reach a guaranteed 100% upgrade success rate at every tier. The app shows the exact success probability before each upgrade attempt, so you always make an informed decision.

Gold is virtual and remains inside the game. It has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.

This is a consumable pack — each purchase adds Gold to your balance.
```

### Türkçe (tr)

**Display Name:** `7.500 Gold`

**Subtitle:** `Quantum Reforge için 7.500 Gold`

**Description:**
```
Envanterine 7.500 Gold ekle.

Gold, oyun içi sanal para birimidir; şunlar için kullanılır:
• Quantum Reforge yükseltme bedeli (sanal $ ile birlikte)
• Oyuncu pazarında ticaret

Aynı seviye feda + 5 Boost Scroll ile her kademede %100 garantili yükseltmeye ulaşırsın. Uygulama, her yükseltme denemesinden önce kesin başarı olasılığını gösterir — böylece her zaman bilinçli karar verirsin.

Gold sanaldır ve oyun içinde kalır. Gerçek dünyada parasal değeri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.

Bu tek seferlik tüketilebilir bir pakettir — her satın alım bakiyene Gold ekler.
```

---

## 7. `com.cryptohighway.gold_tier3` — Consumable (Gold Pack)

- **Reference Name:** Gold Tier 3 (25,000)
- **Product ID:** `com.cryptohighway.gold_tier3`
- **Type:** Consumable
- **Price Tier:** Tier 10 (~$9.99)

### English (en-US)

**Display Name:** `25,000 Gold`

**Subtitle:** `25,000 Gold — best rate of the three`

**Description:**
```
Add 25,000 Gold to your inventory — our best-value pack.

Gold is a virtual in-game currency used for:
• Quantum Reforge upgrade cost (combined with virtual $)
• Peer-to-peer marketplace trading

With equal-level sacrifice + 5 Boost Scrolls, you reach a guaranteed 100% upgrade success rate at every tier. The app shows the exact success probability before each upgrade attempt, so you always make an informed decision.

Gold is virtual and remains inside the game. It has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.

This is a consumable pack — each purchase adds Gold to your balance.
```

### Türkçe (tr)

**Display Name:** `25.000 Gold`

**Subtitle:** `25.000 Gold — üç paketin en iyi oranı`

**Description:**
```
Envanterine 25.000 Gold ekle — en iyi değer paketimiz.

Gold, oyun içi sanal para birimidir; şunlar için kullanılır:
• Quantum Reforge yükseltme bedeli (sanal $ ile birlikte)
• Oyuncu pazarında ticaret

Aynı seviye feda + 5 Boost Scroll ile her kademede %100 garantili yükseltmeye ulaşırsın. Uygulama, her yükseltme denemesinden önce kesin başarı olasılığını gösterir — böylece her zaman bilinçli karar verirsin.

Gold sanaldır ve oyun içinde kalır. Gerçek dünyada parasal değeri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.

Bu tek seferlik tüketilebilir bir pakettir — her satın alım bakiyene Gold ekler.
```

---

## 8. `com.cryptohighway.pack.starter` — Non-Consumable

- **Reference Name:** Starter Pack
- **Product ID:** `com.cryptohighway.pack.starter`
- **Type:** Non-Consumable (one-time, restore-able)
- **Price Tier:** Tier 5 (~$4.99)
- Backend gerçeği (PackDefinition `starter_499`, prod — kaynak `scripts/seed-starter-pack-499.ts`): **Gold 0** + Chaos Blade (`ITM_001`) ×1 + Boost Scroll ×3 + Copy Scroll ×3. Gold YOK — description Gold vaat edemez (eski `tier-grant.config.ts` STARTER_PACK grant'ı söküldü; ekranda yazan verilir, yazmayan verilmez).

### English (en-US)

**Display Name:** `Starter Pack`

**Subtitle:** `One-time head start for new operators`

**Description:**
```
A one-time boost to kickstart your Laser Focus Again journey.

Included:
• One Chaos Blade equipment item, ready to reforge
• 3 Boost Scrolls (+5% each on equipment, 100% on keyboards)
• 3 Copy Scrolls (sacrifice replacements)

This is a one-time purchase. You can restore it on any device where you are signed in with the same Apple ID.

All content is virtual and remains inside the game. It has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.
```

### Türkçe (tr)

**Display Name:** `Başlangıç Paketi`

**Subtitle:** `Yeni operatörler için tek seferlik ön adım`

**Description:**
```
Laser Focus Again yolculuğuna hızlı başlangıç yapman için tek seferlik destek.

İçerik:
• Reforge'a hazır bir Chaos Blade teçhizat eşyası
• 3 Boost Scroll (teçhizatta her biri +%5, klavyede %100 başarı)
• 3 Copy Scroll (feda yerine geçer)

Bu tek seferlik bir satın almadır. Aynı Apple Kimliği ile giriş yaptığın her cihazda geri yükleyebilirsin.

Tüm içerikler sanaldır ve oyun içinde kalır. Gerçek dünyada parasal değerleri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.
```

---

## 9. `com.cryptohighway.pack.starter099` — Non-Consumable (T0-2)

- **Reference Name:** First Step Pack
- **Product ID:** `com.cryptohighway.pack.starter099`
- **Type:** Non-Consumable (one-time, restore-able)
- **Price Tier:** Tier 1 (~$0.99)
- Backend gerçeği (PackDefinition `starter_099`, prod'da hazır/inactive): **500 Gold + 1 Boost Scroll**

### English (en-US)

**Display Name:** `First Step Pack`

**Subtitle:** `Your first step on the highway`

**Description:**
```
Your first step on the highway — a small boost to begin the climb.

Included:
• 500 Gold (virtual in-game currency)
• 1 Boost Scroll

This is a one-time purchase. You can restore it on any device where you are signed in with the same Apple ID.

All content is virtual and remains inside the game. It has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.
```

### Türkçe (tr)

**Display Name:** `İlk Adım Paketi`

**Subtitle:** `Otoyoldaki ilk adımın`

**Description:**
```
Otoyoldaki ilk adımın — tırmanışa başlamak için küçük bir destek.

İçerik:
• 500 Gold (oyun içi sanal para birimi)
• 1 Boost Scroll

Tek seferlik satın almadır. Aynı Apple Kimliği ile giriş yaptığın her cihazda geri yükleyebilirsin.

Tüm içerik sanaldır ve oyunun içinde kalır. Gerçek dünyada parasal değeri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.
```

---

## 10. `com.cryptohighway.pack.hpremium.s1` — Non-Consumable (T0-1)

- **Reference Name:** Highway Pass Premium S1
- **ID DEĞİŞTİ (2026-08-10):** eski `com.cryptohighway.pack.season1_premium_pass` ASC'de yanlış tiple (Consumable) yaratıldı; taslak silindi ama **Apple bir Product ID'yi asla geri vermez** — bu yüzden kanonik ID artık `com.cryptohighway.pack.hpremium.s1`. Eski ID hiçbir yerde KULLANILMAZ.
- **Product ID:** `com.cryptohighway.pack.hpremium.s1`
- **Type:** **Non-Consumable — ZORUNLU, DEĞİŞTİRİLEMEZ KARAR.** Gerekçe (2026-08-10, yanlış bir ASC taslağı yüzünden bir kez sapıldı, geri alındı): Consumable yapılırsa App Store aynı pass'i İKİNCİ KEZ satmaya izin verir; sunucu grant'i idempotenttir (`grantSeasonPremiumByPackKey` premium zaten açıksa no-op) → oyuncu ikinci kez ÖDER, hiçbir şey almaz = iade/şikâyet sınıfı. Non-Consumable'da App Store "already purchased" der ve ikinci tahsilat imkânsızdır; ayrıca restore hakkı doğar. ASC'de yanlışlıkla Consumable yaratıldıysa o taslak SİLİNİR ve Non-Consumable olarak yeniden yaratılır.
- **Price Tier:** Tier 5 (~$4.99)
- Backend gerçeği (PackDefinition `season_launch_1__premium_pass`, prod'da hazır/inactive): premium ödül şeridinin kilidini açar (`grantSeasonPremiumByPackKey` köprüsü idempotent; P1X vermez — ödüller oyunda claim edilir)

### English (en-US)

**Display Name:** `Premium Pass (Season 1)`

**Subtitle:** `Unlock the premium reward track`

**Description:**
```
Unlocks the premium reward track for Season 1.

Season rewards are earned by playing: your Highway XP progress stays the same — the premium track adds a second row of rewards to claim as you climb.

This is a one-time purchase for Season 1. You can restore it on any device where you are signed in with the same Apple ID.

All rewards are virtual items and in-game currency. They have no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.
```

### Türkçe (tr)

**Display Name:** `Premium Pass (Sezon 1)`

**Subtitle:** `Premium ödül şeridinin kilidini aç`

**Description:**
```
Sezon 1 premium ödül şeridinin kilidini açar.

Sezon ödülleri oynayarak kazanılır: Highway XP ilerleyişin aynı kalır — premium şerit, tırmandıkça alacağın ikinci bir ödül sırası ekler.

Sezon 1 için tek seferlik satın almadır. Aynı Apple Kimliği ile giriş yaptığın her cihazda geri yükleyebilirsin.

Tüm ödüller sanal eşya ve oyun içi para birimidir. Gerçek dünyada parasal değerleri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.
```

---

## 11. `com.cryptohighway.pack.founder` — Non-Consumable (Genesis Founder)

- **Reference Name:** Genesis Founder Pack
- **Product ID:** `com.cryptohighway.pack.founder`
- **Type:** Non-Consumable (one-time, restore-able)
- **Price Tier:** Tier 5 (~$4.99)
- Backend gerçeği (PackDefinition `genesis_founder`, prod'da hazır/inactive — kaynak `scripts/seed-founder-pack.ts`): **5.000 Gold + Fire Master ×1 + Boost Scroll ×5**; `founderWindowHours: 72` — teklif yalnız hesabın oluşturulmasından sonraki ilk 72 saat penceresinde sunulur (`store-offer.service.ts`: `user.createdAt + founderWindowHours`, server saati). Çift karanlık: `pack.active=false` + OFFERS_ENABLED bağımlılığı; ürün ASC'de "Approved/Ready" olmadan `active=true` YAPMA (iOS kartı ölü buton üretir).

### English (en-US)

**Display Name:** `Genesis Founder Pack`

**Subtitle:** `One-time genesis bundle, first 72 hours`

**Description:**
```
A one-time genesis bundle for the first travelers of the Highway. It is offered only during the first 72 hours after your account is created.

Included:
• 5,000 Gold (virtual in-game currency)
• One Fire Master equipment item
• 5 Boost Scrolls (+5% each on equipment, 100% on keyboards)

This is a one-time purchase. You can restore it on any device where you are signed in with the same Apple ID.

All content is virtual and remains inside the game. It has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.
```

### Türkçe (tr)

**Display Name:** `Genesis Kurucu Paketi`

**Subtitle:** `Tek seferlik genesis paketi, ilk 72 saat`

**Description:**
```
Otoyolun ilk yolcuları için tek seferlik genesis paketi. Yalnızca hesabın oluşturulmasından sonraki ilk 72 saat boyunca sunulur.

İçerik:
• 5.000 Gold (oyun içi sanal para birimi)
• 1 Fire Master teçhizat eşyası
• 5 Boost Scroll (teçhizatta her biri +%5, klavyede %100 başarı)

Tek seferlik satın almadır. Aynı Apple Kimliği ile giriş yaptığın her cihazda geri yükleyebilirsin.

Tüm içerik sanaldır ve oyunun içinde kalır. Gerçek dünyada parasal değeri yoktur; gerçek paraya, kripto paraya veya herhangi bir gerçek varlığa dönüştürülemez.
```

---

## ASC Kurulum Adımları

1. ASC → Monetization → **Subscriptions**'a gir
2. "+ Subscription Group" → adı: **LFA Tiers**
3. Grup içine sırayla 4 subscription ekle (Basic, Premium, Pro, Ultimate):
   - Reference Name, Product ID, Duration, Price Tier
   - Localization → English (U.S.) → display name + description (yukarıdan kopyala)
   - Localization → Turkish → tr metinleri
   - Review Information → screenshot (herhangi bir PurchaseScreen screenshot'ı) + review note: "Virtual game content, no real-world value. See app-level Review Notes for demo flow."
4. Monetization → **In-App Purchases** → Consumable ekle (3 Gold tier):
   - `com.cryptohighway.gold_tier_1` ($0.99 — Tier 1)
   - `com.cryptohighway.gold_tier2` ($4.99 — Tier 5)
   - `com.cryptohighway.gold_tier3` ($9.99 — Tier 10)
5. Monetization → **In-App Purchases** → Non-Consumable ekle: Starter Pack (`com.cryptohighway.pack.starter`)
6. **T0-2**: Non-Consumable ekle: First Step Pack (`com.cryptohighway.pack.starter099`, Tier 1) — §9'dan kopyala
7. **T0-1**: Non-Consumable ekle: Highway Pass Premium S1 (`com.cryptohighway.pack.hpremium.s1`, Tier 5) — §10'dan kopyala
8. **FAZ-1**: Non-Consumable ekle: Genesis Founder Pack (`com.cryptohighway.pack.founder`, Tier 5) — §11'den kopyala
9. Hepsi için "Ready to Submit" → app binary ile birlikte gönderilecek (toplam **11 ürün**)
10. T0-1/2 ve founder ürünleri ASC'de göründüğü an haber ver: StoreProduct satırları + PackDefinition.active=true aktivasyonu + kalkan 0-ihlal doğrulaması Claude'un adımı (founder için ayrıca `.storekit` test config'lerine ekleme gerekir — iki config'de de bugün yok)

## Compliance Doğrulama

Her description satırı şu 3 zorunlu notu içermeli (Apple review scanner için):

1. **Virtual-only** — "virtual in-game currency" / "virtual items" / "no real-world monetary value"
2. **No exchange** — "cannot be exchanged for real money, cryptocurrency, or any real asset"
3. **Auto-renewal (subs only)** — "auto-renews monthly at the price shown unless cancelled..." + cancel path

Grep ile doğrula:
```bash
grep -c "virtual" docs/asc-product-metadata.md      # >= 10 beklenir
grep -c "auto-renew" docs/asc-product-metadata.md   # >= 4 beklenir (4 sub için)
grep -c "real money\|cryptocurrency\|real asset" docs/asc-product-metadata.md   # >= 10
```
