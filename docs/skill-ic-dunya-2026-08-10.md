<!-- ÜRETİM: strategic-marketing v21 (SKILL.md + referans/24 oyun-içi plan + referans/13 eşikler + referans/04 kaldıraçlar) — 6 yüzey grubu × (işleme + hasım denetim) + sentez. 13 ajan, 817 araç çağrısı, 2026-08-10. -->

# OYUNUN İÇ DÜNYASI + SATILAN İÇERİKLER — SKILL KOŞUSU

> **Motorun tek cümlelik hükmü:** *"Oyunun metinleri iyi, kanonu sağlam, zinciri kopuk ve parası ölçümsüz."*
>
> 13 kopmanın en pahalısı **Ödenmiş Şerit** — beş halkası da kırıktı, parası alınmıştı, dokuz gün ömrü kalmıştı.
> En pahalı cümle **disclaimer'ın abonelik maddesi**. En pahalı düğüm **bildirim izni**.
> Ve altı grubun hiçbirinin görmediği: **hangisinin düzeldiğini ölçecek ortak anahtar yok** — o da tek satırlık iş.

**Altı grubun altısı da ŞARTLI ONAY aldı.** Hasım denetçiler tasarım ajanlarının
"bugün şöyle yazıyor" iddialarını kodda tek tek doğruladı; uydurulmuş ya da kaymış
alıntıları düşürdü, kaçırılan ekranları ekledi. Aşağıdaki listelerde **yalnız
denetimden GEÇEN** kalemler var.

**İşaretler:** 🔴 submission bloklayıcı · 🟡 eşik hareketi · Ⓤ ürün/kod kararı gerektirir
· P0 yalan/compliance · P1 zincir kopması · P2 dil/lock-step · P3 cila

---


# GRUP · GİRİŞ ZİNCİRİ + TUTORIAL

**1) HÜKÜM: **ŞARTLI ONAY****

# 4) NİHAİ UYGULANABİLİR LİSTE — yalnız denetimden GEÇEN kalemler

> **Mekanik ön koşul (14 kalemi bağlar):** Onboarding / Coachmark / VerifyEmail / CreateName / CreatePassword / AvatarSelection metinleri çıplak literaldir ve **anahtarın kendisidir**. Her değişiklik **üç yeri birlikte** taşır: Swift literali + `en.lproj` satırı + `tr.lproj` satırı. Biri kalırsa TR cihaz İngilizceye düşer.
> Öncelik: **P0** = yalan/compliance · **P1** = zincir kopması · **P2** = dil/lock-step · **P3** = cila.

| # | P | dosya:satır | YENİ EN | YENİ TR | Eşik | Gerekçe / `[KANIT]` |
|---|---|---|---|---|---|---|
| **A1** | **P0** | `src/features/app/disclaimer.config.ts` gövde (`:33`↔`:34` arası) | *"Binance is a trademark of its owner. CryptoHighway is not affiliated with, endorsed by, sponsored by, or licensed by Binance. We only read their publicly available market data."* | (TR fallback `DisclaimerViewModel.swift:139`'da mevcut) | GÜVEN ↑ | **YENİ — rapor kaçırdı.** Backend gövdesi 10 paragraf, iOS fallback 11; eksik olan madde bu. `DisclaimerViewModel.swift:31,36` backend'i tercih ediyor → EN cihazda cümle **hiç render edilmiyor**. Dosyanın kendi yorumu `:100-102` lock-step şart koşuyor |
| **A2** | **P0** | `disclaimer.config.ts:37` + `DisclaimerViewModel.swift:116` + `:143` | "Subscriptions unlock in-game content — Gold, equipment and items — some of which carry ongoing in-game effects. P1X is never included. Subscriptions auto-renew at the price and interval shown in the App Store unless cancelled at least 24 hours before the end of the current period. You can cancel anytime in Settings → Apple Account → Subscriptions." | "Abonelikler oyun-içi içeriğin kilidini açar — Gold, ekipman ve eşyalar; bir kısmı süregelen oyun-içi etkiler taşır. P1X asla dahil değildir. Mevcut dönem bitmeden en az 24 saat önce iptal edilmezse App Store'da gösterilen fiyat ve aralıkta otomatik yenilenir. İstediğin zaman Ayarlar → Apple Hesabı → Abonelikler'den iptal edebilirsin." | KESİNLİK ↑ GÜVEN ↑ | **YENİ — grubun en pahalı cümlesi.** Backend "ongoing passive bonuses" ≠ iOS "cosmetic passive effects", ve "cosmetic" **yanlış**: `tier-grant.config.ts:141,165-167,190-195` → `lfa.redis.ts:116-123` `comboMultiplier`. Katalog Kova-1/#3 inince cümle yine doğru kalır |
| **1** | **P0** | `Onboarding.swift:326` + `en:1052` + `tr:1124` | "Wear a doctrine and the whole world answers. The gild on it is earned in play — never bought." | "Bir doktrin kuşan, bütün dünya cevap versin. Üzerindeki yaldız oyunda kazanılır — asla satın alınmaz." | GÜVEN ↑ | `seed-bushido-line.ts:38,45,52,59,66` (25k-120k Gold) vs `identity-mastery.service.ts:19,23-33,43-45` (yaldız satılamaz). Katalog §5/S2 |
| **2** | **P0** | `en:86` + `tr:86` (`start_description`, `StartView.swift:85`) | "Nothing here is real money.\nP1X is earned in play — never bought." | "Burada gerçek para yok.\nP1X oyunda kazanılır — asla satın alınmaz." | KESİNLİK ↑ GÜVEN ↑ | Kataloğun kaçırdığı **ikinci** kanon yalanı. `tier-grant.config.ts` sekiz grant kaleminde `p1x:'0'` |
| **3** | **P0** | `en:997` + `tr:1069` (`carousel.tempo.body`) | "Nothing here is given for showing up once. Miss a day and the streak is zero. That is not a punishment — it is why the number means something when it is finally yours." | "Burada bir kez uğradığın için hiçbir şey verilmez. Bir gün kaçırırsan streak sıfırdır. Bu bir ceza değil — sayı sonunda senin olduğunda bir anlam taşımasının sebebi bu." | ARZU ↑ GÜVEN ↑ | Hüküm 4 (`tier-grant.config.ts:121` Basic `masters:[]`) + §6 zincir kuralı 1 + katalog Kova-1/#3 |
| **3b** | **P0** | `en:996` + `tr:1068` | "It is going to hurt more." | "Daha çok acıyacak." | ARZU ↑ | Konum cümlesi; `SetCompletionHost.swift:58` TETSU ile aynı ses |
| **3c** | **P0** | `WelcomeCarouselHost.swift:282` → **yeni anahtar** `carousel.tempo.eyebrow` | "◇  THE BARGAIN  ◇" | "◇  ANLAŞMA  ◇" | — | **DÜZELTİLDİ:** bugün çıplak literal, TR yolu yok → yeni anahtar şart (hüküm 8). Tutarlılık için `:255`/`:266` de anahtarlanır |
| **3d** | **P0** | `WelcomeCarouselHost.swift:184-196` | **"SEE PLANS" bloğu kaldırılır** (`carousel.cta.plans` anahtarı kalır) | — | GÜVEN ↑, karar yükü 2→1 | §6 zincir kuralı 4; hedef ekran `PurchaseScreen.swift:580,612,646,698` hüküm 1/4 ihlalli |
| **4′** | **P0** | `Onboarding.swift:381` | **`Text("EARN")` satırı silinir**; `:380` `lock.fill` ikonu ve kapsül kalır | — | GÜVEN ↑ | **DÜZELTİLDİ (RET-5):** "SEALED" yeni yalandı — parçalar 25k-120k Gold'a satılık, drop-havuzu dayanağı yok. `referans/04`: iddia edilmeyen şey çürütülemez |
| **5** | **P0** | `DisclaimerViewModel.swift:106` + `:133` + `disclaimer.config.ts:28` | "Welcome to CryptoHighway" | "CryptoHighway'e Hoş Geldin" | KESİNLİK ↑ | §7 iç tutarlılık; zincir 7 kez "CryptoHighway" diyor, gövdenin 1. maddesi LFA'yı zaten tanıtıyor. *(Atıf düzeltmesi: App Store adı için kanonik dosya `CryptoHighwayIOS/AppStoreSubmission/app-store-metadata.md`; rapor "BAYAT — KULLANMA" damgalı dosyayı alıntılamıştı)* |
| **6′** | **P1** | `StartView.swift:365-395` + `MainTabView.swift:764` | fonksiyon **kalır**, gövdesi `getNotificationSettings`'e çevrilir; `onSignedIn()` + `track("signup")` + `.heavy` **her dalda korunur**; `MainTabView:764` **kaldırılır**; izin ilk Omegatsu sonrası primer'la sorulur | aynı | ARZU ↑ GÜVEN ↑ | **DÜZELTİLDİ (RET-3):** raporun reçetesi `onSignedIn()`'i öldürüp perdeyi kilitliyordu (`:213-217` + `:352-364` watchdog). `MainTabView:764` gating olmadan diyalog daha erken açılıyordu (`NotificationsDevicesViewModel:31-33`) |
| **6b′** | **P1** | (yeni primer yüzeyi, celebration host) | eyebrow "◇ DAY ONE ◇" · başlık "Your streak starts now." · gövde "One chain a day keeps it alive. Miss a day and it is zero. Turn this on and the streak can call you before midnight. Everything else you can switch off in Settings." · butonlar "Let it call" / "Stay silent" | "◇ BİRİNCİ GÜN ◇" · "Streak'in şimdi başladı." · "Günde bir zincir onu canlı tutar. Bir gün kaçırırsan sıfır olur. Bunu açarsan streak seni gece yarısından önce arayabilir. Gerisini Ayarlar'dan kapatabilirsin." · "Arasın" / "Sessiz kalsın" | ARZU ↑ | **DÜZELTİLDİ (RET-4):** "bir kez" iddiası düştü — `schema.prisma:1031` `@default([… MARKETING …])`, `:1086` `includeTopics @default([MARKETING])` → her yeni kullanıcı MARKETING'e açık. `Onboarding:240`'ın sözünü kapatıyor |
| **7** | **P1** | `MainTabView.swift:947-955` | retry bütçesi coachmark `complete()`'e (`CoachmarkEngine.swift:471-480`) bağlanır | — | ARZU ↑ | Bugün 10×1,5s=15s + `quietForAutoPresent` (`CelebrationExclusion.swift:85-86`) `coachmarkActive` bloklu; 180sn bütçeli tur (`CoachmarkEngine:430`) **her zaman kazanıyor**. Desen mevcut: `WelcomeCarouselHost.swift:56-62` |
| **8′** | **P1** | `MainTabView.swift:961-963` | heroText "FOUNDER" (korunur) · subtitle "3,000 GOLD · KEYBOARD · TWO MASTERS" *(klavye takılı değilse "3,000 GOLD · TWO MASTERS")* · header korunur | "KURUCU" · "3.000 GOLD · KLAVYE · İKİ MASTER" / "3.000 GOLD · İKİ MASTER" · "◇ İLK ON BİN ◇" | ARZU ↑ KESİNLİK ↑ | `early-user-reward.service.ts:35,36,44`. Hüküm 3 uyumlu (`FounderPeakCardHost.swift:259` "CLAIM GENESIS" ✓) |
| **8b′** | **P1** | `MainTabView.swift:983-995` | **ikinci vuruş tamamen kaldırılır** | — | — | **DÜZELTİLDİ (RET-6):** "BASIC — YOURS FOR LIFE" katalog §2.4'te kapanacak SKU'ya bağlı yazılı borç (hüküm 4). Kutlama clutter kuralı da tek vuruşu istiyor |
| **9** | **P1** | `AuthOptions.swift:147-157` | nokta göstergesi `:137`'nin hemen altına taşınır | — | KESİNLİK ↑ | S5: tetikleyici adımın yanında olmalı. Jest `:107-123`'te, göstergeler ~380pt aşağıda → üç doktrin satırı bugün erişilemez |
| **10** | **P1** | `CoachmarkEngine.swift:189` + `:102` | "After Ultimate, the right button glows — tap to enter the boss phase. Outside it, Onegetsu trades 1M P1X for +10 combo — P1X you earned." | "Ultimate'tan sonra sağ buton parlar — boss fazına girmek için dokun. Dışındayken Onegetsu 1M P1X karşılığı +10 combo verir — kazandığın P1X." | GÜVEN ↑ | Hüküm 1 ("instant"/"anında") + hüküm 2 pekiştirmesi. Sayılar donuk |
| **10b** | **P1** | `LFATutorialView.swift:88` + `tr:968` (yeniden yazılır) · `en:422` + `tr:421` **silinir** | "Right tap outside boss phase — 1M P1X for +10 combo. P1X you earned." | "Boss fazı dışında sağ tuş — 1M P1X karşılığı +10 combo. Kazandığın P1X." | GÜVEN ↑ | **YENİ — raporun D6'sı kapandı.** `tr:968` anahtar metni `:88` literaliyle eşleşmiyor → TR cihaz bugün İngilizce okuyor. `en:422`/`tr:421` yetim (tek Swift eşleşmesi `CoachmarkEngine:189`) |
| **11** | **P1** | `CoachmarkEngine.swift:179` + `:100` | "Center button. One press, one count. The chamber does not applaud — it just counts." | "Ortadaki buton. Bir basış, bir sayı. Oda alkışlamaz — yalnızca sayar." | ARZU ↑ | `referans/24 §3.3` |
| **11b** | **P2** | `LFATutorialView.swift:70` | "One press, one count. The chamber does not applaud — it just counts." | "Bir basış, bir sayı. Oda alkışlamaz — yalnızca sayar." | ARZU ↑ | **YENİ** — #11 ile tek ses; aynı hata 401 satırlık dosyada tedavisizdi |
| **12** | **P1** | `CoachmarkEngine.swift:184` + `:101` | "When the left button burns, your combo is worth spending. Firing it costs everything you built." | "Sol buton yandığında combo'n harcanmaya değer. Ateşlemek, inşa ettiğin her şeye mal olur." | ARZU ↑ | aynı |
| **13** | **P1** | `CoachmarkScreen.lfaPlay` (`:165-197`) | ilk oturum **2 adım** (`lfa.game`, `lfa.tap`); 3-4-5 anına taşınır. Ucuz alternatif: `:653` son etiket → "Start counting" / "Saymaya başla" | aynı | ARZU ↑↑ | **GÜÇLENEREK KABUL:** kesilen içeriğin emniyet ağı `LFATutorialView.swift:79-81,89-90`'da **zaten var** (rapor bilmiyordu). Tetikler `lfaStore` durumundan okunur, dokunuştan değil (hüküm 7). **Reader kararı**, kod işi M |
| **14** | **P1** | `Onboarding.swift:252-294` + `:21` | Panel 4 **ilk oturumdan çıkar** (`totalPages` 5→4) | aynı | ARZU ↑ | §6 zincir kuralı 2; içerik `CoachmarkEngine.swift:296-298` (`forge.guide`) + `LFATutorialView.swift:134-136`'da **iki ayrı yerde** yaşıyor → taşıma, silme değil |
| **15** | **P1** | `AuthOptions.swift:15` | "Create your account" | "Hesabını oluştur" | KESİNLİK ↑ | "Register" tekrarının 1. halkası (gerçekte ×2, ×3 değil) |
| **16′** | **P1** | `CreateAccount.swift:25`; `:21` **silinir** | "Send my code" | "Kodumu gönder" | KESİNLİK ↑ | **DÜZELTİLDİ (RET-1):** butonun okuduğu property `createYourAccount` (`:187`), bugünkü metin "Create Your Account". `createNewAccount` ölü kod. In-flight `"Sending code…"` TR'si `tr:876`'da **mevcut** |
| **17** | **P1** | `VerifyEmail.swift:117` | "Take the name you carry" | "Taşıyacağın ismi al" | KESİNLİK ↑ | `pushCreateName()` (`:118`), hedef kapı adı `ThresholdBackdrop.swift:79`. Ayrıca #16′ ile birlikte "Create your account" **iki kez** demeyi bitirir |
| **18** | **P1** | `CreateName.swift:83` (normal yol) | "Continue" | "Devam" | KESİNLİK ↑ | Son "Register" halkası (`tr` karşılığı mevcut) |
| **19** | **P2** | `CreateName.swift:34-35` (normal yol) | "Your name" | "İsmin" | KESİNLİK ↑ | Üç ekranda aynı başlık |
| **20** | **P2** | `Onboarding.swift:150` (+ üç yer) | "A simulated sci-fi focus-training game.\nNothing here is real money. Everything here costs attention." | "Simüle bilim-kurgu temalı bir odak-antrenman oyunu.\nBurada gerçek para yok. Buradaki her şeyin bedeli dikkat." | ARZU ↑ | "just deep play" önemsizleştirmesi konum kararının tersi |
| **21** | **P2** | `Onboarding.swift:188` (+ üç yer) | "You will not be told the count. You will feel it." | "Sayıyı sana kimse söylemeyecek. Onu hissedeceksin." | ARZU ↑ | `:179` ile birebir mükerrer cümleyi kesiyor; `CoachmarkEngine:174` ile tek ses |
| **22** | **P2** | `Onboarding.swift:196` (+ üç yer) | "Finish an Omegatsu — the room pays you back" | "Bir Omegatsu tamamla — oda karşılığını verir" | ARZU ↑ | mekanizma dili |
| **23** | **P2** | `Onboarding.swift:240` (+ üç yer) | "Miss a day — back to zero. It is going to hurt more." | "Bir gün kaçır — sıfıra dön. Daha çok acıyacak." | ARZU ↑ | `AuthOptions.swift:27` + `SetCompletionHost.swift:58` ile ritim |
| **24** | **P2** | `Onboarding.swift:306` | "THREE PATHS · ONE IS YOURS" | "ÜÇ YOL · BİRİ SENİN" | GÜVEN ↑ | #1/#4′ ile lock-step; "EARN" iddiası kalkıyor. *(Mono eyebrow EN-only politikası `ThresholdBackdrop.swift:70-73`'te yazılı → TR anahtarı opsiyonel, karar Reader'ın)* |
| **24b** | **P2** | `Onboarding.swift:310` (+ **yeni** `en`/`tr` satırları) | "Choose who you'll become." (korunur) | "Kim olacağına karar ver." | GÜVEN ↑ | **YENİ — rapor kaçırdı.** Oath panelinin H1'i TR cihazda bugün İngilizce (`grep` → en=0 tr=0) |
| **24c** | **P2** | `Onboarding.swift:74` (+ **yeni** satırlar) | "Next" (korunur) | "İleri" | — | **YENİ — rapor kaçırdı.** Onboarding CTA'sı TR cihazda İngilizce; `carousel.next` var, bu yok |
| **25** | **P2** | `CreatePassword.swift:87` (+ üç yer) | "Numbers, letters, symbols — mix all three." | "Rakam, harf, sembol — üçünü karıştır." | KESİNLİK ↑ | bozuk EN ("texts") + didaktik numaralandırma "FORGE YOUR KEY" tonuyla çelişiyor |
| **26** | **P2** | `CreatePassword.swift:91` (+ üç yer) | "Skip your birthday and your name. They're the first two guesses." | "Doğum gününü ve adını kullanma. İlk iki tahmin onlar." | KESİNLİK ↑ | aynı |
| **27** | **P2** | `AvatarSelection.swift:173` (+ **yeni** satırlar) | "Wear this face" | "Bu yüzü kuşan" | ARZU ↑ | kapı adıyla aynı fiil (`ThresholdBackdrop.swift:82`). TR anahtarı **gerçekten yok** ✓ |
| **28** | **P2** | `AvatarSelection.swift:28` | "Your face" | "Yüzün" | — | eyebrow ile çakışma |
| **29′** | **P2** | **gerçek 5 açık:** `CreateUsername:134` · `AvatarSelection:187` · `:151` · `:124` · `StartView:214` | (EN korunur) | "Bakılıyor…" · "Yüzünü istediğin zaman değiştirebilirsin." · "Bu sette yüz yok. Başka bir set dene ya da Sonra ile devam et." · "YÜZLER ÇAĞRILIYOR" · "SİCİLİN DÖVÜLÜYOR" | KESİNLİK ↑ | **DÜZELTİLDİ (RET-2):** raporun 11 iddiasının 6'sı uydurmaydı; TR karşılıkları `tr:529,531,532,876,881,882,886`'da duruyor. `StartView:214` **kod işi ister** — `ReaderLoadingView.swift:74` `Text(note)` lokalize etmiyor → `Text(LocalizedStringKey(note))` |
| **30** | **P3** | `DisclaimerModal.swift:91-101` | alt kenara 24pt **statik** fade maskesi | aynı | KESİNLİK ↑ | `showsIndicators: false` + 420pt tavan + 10-11 madde → "kaydırma var" affordance'ı yok. Animasyon yok → performans bütçesi temassız |
| **30b** | **P3** | `DisclaimerViewModel.swift:79-82` | modal açıkken `disclaimerData` yazımı ertelenir | — | GÜVEN ↑ | **YENİ.** `:71-73` yorumu metnin okuma sırasında takas edilebildiğini söylüyor → oyuncu başladığından farklı bir metni kabul edebiliyor |
| **31** | **P3** | `CreatePassword.swift:67-75` | `AuthGuardLine(.fault, …)` grameri | aynı | — | Zincirdeki tek `AuthGuardLine` kullanmayan hata yüzeyi (emsal `CreateUsername.swift:110`) |
| **32′** | **P0** *(grup dışı, bayrak devri)* | `PurchaseScreen.swift:580, 612, 629, 646, 664, **698**` | — (katalog Kova-1/#2'de yeniden yazılır; referans dili `LFATutorialView.swift:136` "Grinding Works / No purchase required") | — | GÜVEN ↓↓ (bugün) | **DÜZELTİLDİ:** rapor **dört** ihlal saydı, **altı** var — `:698` `"MAX LFA buff from day one"` ve `:664` de listede. #3d kapıyı ilk oturumdan kapatıyor, ekran canlı kalıyor |
| **33** | **P0** *(grup dışı)* | `CaravanSection.swift:431, 436` | "Sealed." + dürüst boş durum | "Mühürlü." | GÜVEN ↑ | Hüküm 5, hâlâ canlı ✓ doğrulandı. *(Emsal: `guest.entry.disabledBody` bu kelimeyi zaten doğru kullanıyor)* |
| **34** | **P2** | `ThresholdBackdrop.swift:74-84` + `GuestEntryView.swift:38` | `case guest = "GUEST PASSAGE"` eklenir, `ThresholdEyebrow(.guest)` kullanılır | — | KESİNLİK ↑ | **YENİ.** Zincirin tek-kaynak kapı-adı enum'unun dışında kalan tek kapı |

### Kalan `[ARAŞTIRILMADI]` — daralmış liste
Raporun D1 (huni sayıları), D2 (oyuncu görüşmesi), D3 (OAuth kohortu D1), D5 (`sub.basic` göç kararı), D7 (disclaimer madde sırası), D8 (`welcomeCarouselPending` cihaz-kapsamı), D9 (üst oyuncu envanteri) **ayakta ve doğru**. **D4 ve D6 kapandı** (yukarıda). **Yeni açılan tek soru:** misafir kohortu ile e-posta kohortunun D1 tutması — `GuestEntryView` yolu raporun tören zincirinin tamamını atlıyor ve kurucu hediyesini almıyor (`early-user-reward.service.ts:52-54` e-posta çapası); iki kohortun ayrı okunması gerekir, aynı `FunnelEvent` sorgusuyla çıkar.

---


# GRUP · NAVİGATÖRLER + GERİ DÖNÜŞ + BİLDİRİM

**1) HÜKÜM: **ŞARTLI ONAY****

# 4) NİHAİ UYGULANABİLİR LİSTE — yalnız denetimden GEÇEN kalemler

> Sıra bağlayıcıdır: **A-11 → A-30** ve **A-32 → A-33/A-34** ön koşuldur.
> `[H]` = doğrulanmış hüküm dayanağı · `[K]` = kodda doğrulanmış `[KANIT]`

## A. NAVİGATÖRLER

| # | Dosya:satır | Yeni EN | Yeni TR | Eşik | Gerekçe |
|---|---|---|---|---|---|
| A-1 | `HeaderView.swift:66` | `"LINKING"` *(koşul: `isSocketConnected && online == 0`)* | `"BAĞ KURULUYOR"` | güven ↑ | `[K]` Bağlıyken 0 basmak uydurmadır. **Gerekçe düzeltildi:** soğuk açılış değil, presence-gecikmesi penceresi (`RealTimeService.swift:264` `.disconnected` replay eder → açılışta zaten "RECONNECTING"). §D-6 ölçümü ön koşul. |
| A-2 | `HeaderView.swift:100` | `"\(title), \(liveSegment.lowercased()), \(ZeroLaw.daysVoice(streak)), opens menu"` | aynı yapı + `"menüyü açar"` | güven ↑ | `[K]` `:66` görsel dürüst, `:100` koşulsuz `"\(online) online"` okuyor. Aynı satırda iki gerçek olamaz. |
| A-3 | `HeaderView.swift:70` **+ `TopNavigatorBar.swift:231`** | *(metin yok)* `pushLeaderBoard` **her iki bardan** sökülür | — | kesinlik ↑↑ | `[K]` Kodun kendi itirafı (`TopNavigatorBar.swift:225-230`): *"kullanıcı sidebar'ı kapatınca leaderboard'a düşer."* İptal jesti onaya çevrilemez. Leaderboards zaten `SideMenuView.swift:147`'de. **Rapor tam barı atlamıştı.** |
| A-4 | `HeaderView.swift` (sağ kenar) | statik `chevron.down` | — | kesinlik ↑ | `[K]` `TopNavigatorBar.swift:100`'de var, 36 ekranda yok. Overlay — layout kaymaz. |
| A-5 | `TopNavigatorBar.swift:80` | `"\(online) ONLINE · SYNCED \(ago)"` | `"\(online) ÇEVRİMİÇİ · EŞLENDİ \(ago)"` | kesinlik ↑ | `[K]` `"LIVE"`, `:75 SyncPulseDot`'un tekrarı. 9pt'de üç iddia okunmaz. `[H]` 6 |
| A-6 | `TopNavigatorBar.swift:123` | `online > 0 ? "\(online)" : "—"` | — | güven ↑ | `[K]` A-1 ile aynı |
| A-7 | `SideMenuView.swift:117-133` **+ `:436-442`** | Activity-Hub akordiyonu kalkar, satır kategorisiz en üstte; `sectionTitle(for:)` `.activityHub` dalı da ele alınır | — | arzu ↑ | `[H]` 6 — 1 varış için 2 tap. **Şart:** oto-açılış eşlemesi düzeltilmezse claim sinyali sessizce kopar. |
| A-8 | `SideMenuView.swift:264-277` | `vipVM.available` iken `"Membership"`; değilken tek SEALED satıra katlanır | `"ÜYELİK"` | kesinlik ↑ | `[K]` `:271` VIP koşullu; karanlıkken tek görünür satır `:276` SEALED. **Ön koşul:** `glossary_naming` kontrolü. |
| A-9 | `SideMenuView.swift:188` | `Pro` satırı `Trade-Forge`a taşınır | — | kesinlik ↑ | `[K]` Pro bir eğitim değil, en derin test yüzeyi. Ad = içerik. |
| A-10 | `SideMenuView.swift:210-219` | Fun-Games → tek SEALED satır | — | arzu ↑ | `[K]` `:216-218` üçü de kilitli. Dönüştür-silme korunur. `[H]` 5, 6 |
| A-11 | `SideMenuView.swift:164` + `:170-193` | `reforgeTrial` sinyali ilgili **çocuk satıra** bağlanır | — | güven ↑↑ | `[K]` **Doğrulandı:** kategoriye `pulseCount` veriliyor, altı satırın hiçbirine verilmiyor. Kodun kendi yasası (`:421`): *"Görülemeyen rozet bozuk bir vaattir."* Grubun en net drawer bulgusu. |
| A-12 | `SideMenuView.swift:540-543` altına yeni satır | `"Two roads to a line. Both are long."` — **tapı** `navigateToTerminal(.item)` (yalnız `activeLine == nil`) | `"Bir hatta iki yol var. İkisi de uzun."` | arzu ↑ · ⭐ tetikleyici | `[K]` katalog §K5 (hat başına 335.000 Gold **ya da** drop). `[H]` 1'i aktif savunur. **`"A line is worn, not bought."` varyantı RET** — katalog §K5'e göre yanlış (hatlar Gold'la alınır). **Satır/chevron tapı `pushProfile` olarak KALIR** (RET-2). |
| A-13 | `SideMenuView.swift:74` | `"BUSHIDO · 2/5 WORN"` | `"BUSHIDO · 2/5 KUŞANILDI"` | kesinlik ↑ | `[K]` `[H]` 9 — bağlamsız kesir iddia değildir |
| A-14 | `SideMenuView.swift:396-407` | `onChange`'e `userVM` item tazeleme eklenir | — | güven ↑ | `[K]` **Doğrulandı:** season/events/vip/orders/pulse tazeleniyor, `userItems` **tazelenmiyor** → `:74` kesiri bayat okunabilir = kazanımın inkârı |
| A-15 | `SideMenuView.swift:770-857` | `MenuRowButton`'a `accessibilityLabel`; mevcut `menu.section.a11y.ready` anahtarı satıra uygulanır | anahtar `tr.lproj:939`'da **zaten var** | güven ↑ | `[K]` `[H]` 8 sıfır maliyetle karşılanır |
| A-16 | `SideMenuView.swift:806` (a11y) | `"\(title), sealed. Not open in this season."` | `"\(title), mühürlü. Bu sezon açık değil."` | güven ↑ | `[H]` 5 — zamanlama vaadi değil, bugünün durumu |
| A-17 | `SideMenuView.swift:150` | `pulseCount: userVM.unreadNotificationCount, pulseKind: .notice` | — | ⭐ tetikleyici | **EK-3.** `[K]` `UserViewModel.swift:18` sayı canlı; rozet bugün yalnız `Avatar.swift:56`'da ve rotası `pushProfile`. Rozet rotasının üstüne taşınır. |
| A-18 | `SideMenuView.swift:576-578` | *(metin yok)* Store butonu nötr/çelik (`brandTunes500`) | — | güven ↑ | `[K]` katalog §K3 renk yasası: *"kazanılan altın, satın alınan çelik."* Kimlik rengi satın-alma CTA'sını süsleyemez. |
| A-19 | `MainTabView.swift:313` + `:217-232` | Rozet varken LFA'nın **ilk** tapı `pushActivity()` | — | kesinlik ↑↑ | `[K]` **Doğrulandı:** `PulseLedger.swift:248-250` katlanan üç claim'in üçü de `ActivityView.swift:362/:366/:374`'te render oluyor → Activity **doğru tek varış**. `PulseLedger.swift:38` kendi kuralı. |
| A-20 | `PushDeepLinkHost.swift:39-40` | `case "/lfa": router.selectedBottomTab = .streak` | — | kesinlik ↑↑ | `[K]` **Doğrulandı:** `MainTabView.swift:154 showLfaTab=false` → `.tag(.lfa)` (`:333`) hiç kayıtlı değil. Ölü rota; A-30'un ön koşulu. |
| A-21 | `HeaderView.swift:494` (`ChainNesting.surface`) | `case "PRO": return (.deep, nil)` | — | kesinlik ↑ | `[K]` **Doğrulandı:** whitelist `:489` `"CRYPTO MARKET"` bekliyor, `CryptoView.swift:537` `.pageTitle("Pro")` basıyor → kök düz `PRO`, BTC'ye inince `LFA(TERMINAL(MARKET(BTC)))` yoktan beliriyor. `[H]` 9 |
| A-22 | `MainTabView.swift:238-269` | `.activity` / `.lfa` dalları **ölü işaretlenir** (silinmez) | — | kod dürüstlüğü | `[K]` `:284-291` aynı temizliği rozet için yapmış; aynı disiplin. Bu ekrandan **geçen tek kalem** — same-tab jest metni RET (RET-9). |

## B. GERİ DÖNÜŞ

| # | Dosya:satır | Yeni EN | Yeni TR | Eşik | Gerekçe |
|---|---|---|---|---|---|
| A-23 | `DailyReturnSceneHost.swift:315` altı *(koşul: `streak.current == 0 && today.cycleDay > 1`)* | **"The streak reset. The track did not — you resume at Day \(cycleDay) of \(track.count)."** | **"Seri sıfırlandı. Parkur sıfırlanmadı — \(track.count) günün \(cycleDay). gününden devam ediyorsun."** | kesinlik ↑↑ | `[K]` **Doğrulandı:** `daily-return.service.ts:77` `nextCycleDay = prev ? (prev.cycleDay % CYCLE_LENGTH)+1 : 1` — parkur korunuyor. **Grubun en büyük tek kaldıracı.** Sayılar `today.cycleDay`/`track.count`'tan (28 sabit yazılmaz — `DailyReturnViewModel.swift:401` deseni). `[H]` 1 temiz: telafi değil, korunanın beyanı. |
| A-24 | `DailyReturnSceneHost.swift:211-218` *(ŞARTLI — kuşanmış dalı dahil, kendi `daysAway` anahtarıyla)* | kuşanmamış: **"\(n) days off the mat. Day One again."** · kuşanmış: **"\(n) days off the mat, \(worn.title). Day One again."** | **"\(n) gündür minderde yoktun. Yine Gün Bir."** / **"\(n) gündür minderde yoktun, \(worn.title). Yine Gün Bir."** | arzu ↑ · güven ↑↑ | `[K]` `:212` kuşanmamışa `"Today's Return"`, `:217` kuşanmışa `"The X Returns"` — **rapor yalnız ilkini görmüştü.** `ordersHomecomingLastSeen` (`OrderHubView.swift:704`) kullanılamaz (yalnız Order Hub ziyaretinde yazılır) → **kendi anahtarı**. İtiraf ailesi; "it is going to hurt more". |
| A-25 | `DailyReturnSceneHost.swift:226-237` *(rakamsızlaştırıldı)* | + **"A break does not erase them."** | + **"Bir ara onları silmez."** | arzu ↑ | `[K]` `DailyReturnViewModel.swift:79` `lifetimeReturns`. **"Three misses" çıkarıldı** — doğrulanmamış `daysAway`. Kimlik ailesi. |
| A-26 | `DailyReturnSceneHost.swift:444-459` *(ŞARTLI — yalnız `HighwayPassProximityNudge` çizilmediğinde)* | **"BACK TO THE MAT"** + `enterDojo()` rotası | **"MİNDERE DÖN"** | ⭐ tetikleyici | `[K]` `DojoReturnCardHost.swift:225-235` kanıtlanmış tab-switch. **Şart zorunlu:** `:438-442` nudge'ın kendi CTA'sı var → iki yönlü CTA = SKILL.md §6 **zincir kuralı 4 ihlali** ("CTA'da rakip seçenek olmaz"). Satın almanın `MainTabView.swift:500 DojoHandoffHost`'u var, geri dönüşün yok. |
| A-27 | `DailyReturnSceneHost.swift` (tümü) | `Text(headerTitle)` / `Text(returnMemoryLine)` → `String(format: NSLocalizedString(...))` | tüm satırlar `tr.lproj`'a | güven ↑↑ | `[K]` `:292`, `:490` `Text(String)` → yapısal olarak lokalize edilmez. TR push → EN tören. `[H]` 8. **A-33/A-34'ün de reçetesi.** |
| A-28 | `DailyReturnActivityCard.swift:54` | `"Sealed for today — the gate reopens at \(localTime)"` | `"Bugünlük mühürlü — kapı \(localTime)'te açılır"` | kesinlik ↑ | `[K]` `daily-return.service.ts:113` `nextClaimAt` claim sonrası dolu. Sahne göreli (`:425-433`), kart UTC → iç tutarsızlık (§7 tarama 3). `[H]` 5: "Sealed" korunur. |
| A-29 | `DailyReturnActivityCard.swift:51-53` *(kayıplı dönüşte)* | **"Day \(cycleDay) is still yours."** | **"\(cycleDay). gün hâlâ senin."** | arzu ↑ | `[K]` A-23'ün kısa hâli. Davet → mülkiyet; kimlik ailesi. |

## C. BİLDİRİM

| # | Dosya:satır | Yeni EN | Yeni TR | Eşik | Gerekçe |
|---|---|---|---|---|---|
| A-30 | `DailyReturnReminderScheduler.swift:80-83` | tetik `min(max(reset, ilk yerel 10:00-21:00), reset + 20h)` | — | arzu ↑↑ | `[K]` `daily-return.service.ts:113` `todayKey + DAY_MS` = tam UTC gece yarısı = TR **03:00**. Global lansman kararı. **Üst sınır eklendi** — bir sonraki reset'in zamanlamasına taşmasın. **Grubun en yüksek getirili tek maddesi.** |
| A-31 | `DailyReturnReminderScheduler.swift:72-73` **+ `NotificationsSettingsView.swift:186`** | `"Day \(n) is ready"` / `"Your track is at Day \(n) of 28.\(hint)"`; ayarlar satırı aynı cümleyi alıntılar | `"\(n). gün hazır"` / `"Parkurun 28 günün \(n). gününde.\(hint)"` | kesinlik ↑ | `[K]` **EK-1 bulgusu:** `:186` bugün `"your next reward is ready"` diye **hiç gönderilmeyen** bir cümleyi tırnak içinde vaat ediyor. Lock-step zorunlu, aksi hâlde raporun fixi yalanı büyütür. |
| A-32 | `LFAStreakReminderScheduler.swift:53-54` **+ `NotificationsSettingsView.swift:133`** | **"No chain closed today."** / **"One Omegatsu keeps the count. Nothing else does."**; ayarlar satırı aynı cümleyi alıntılar | **"Bugün zincir kapanmadı."** / **"Sayacı tek bir Omegatsu tutar. Başka hiçbir şey tutmaz."** | kesinlik ↑ · güven ↑ | `[K]` `LFAOmegatsuResultHost.swift:319` scheduler'ı **yalnız** başarılı Omegatsu sonrası kurar → "Nothing else does" kodun ifadesi. Tehdit ailesi = Seviye 1; Aşama-5'te itiraf. `:133` lock-step zorunlu. |
| A-33 | `LFAStreakReminderScheduler.swift:48-56` | `content.userInfo = ["deeplink": "lfa_play"]` + `AppDelegate.swift:138` ikinci dal | — | ⭐ tetikleyici | `[K]` **Doğrulandı:** Daily Return'ünkinde var (`:78`), bunda yok. Asimetri. |
| A-34 | `DailyReturnReminderScheduler.swift:66-89` (+2 yeni slot) | `dailyreturn.lapse.48h`: **"Two days off the mat."** / **"Day \(n) of your track is still yours. Nothing was taken."** | **"İki gündür minderde yoksun."** / **"Parkurunun \(n). günü hâlâ senin. Hiçbir şey alınmadı."** | arzu ↑ | `[K]` `daily-return.service.ts:77` cümleyi doğrular. **Şart:** her claim'de üç slot birden temizlenir; `lfa.streak` thread'iyle çakışma guard'ı. Kadans **`[HİPOTEZ]`** (§D-7). |
| A-35 | *(yeni)* `dailyreturn.lapse.7d` | **"The hand goes soft in a week."** / **"Best streak \(longest) days. Today is Day One again — that is the whole cost."** | **"El bir haftada yumuşar."** / **"En iyi serin \(longest) gün. Bugün yine Gün Bir — bedelin tamamı bu."** | arzu ↑ | `[K]` `SignalProgress.swift:14` `longestStreak`. Üçüncüden sonra susulur. `[H]` 1 tersine: bedeli **adlandırıyor**. Yerel bildirim → MONEY IN'e tam uyum. |
| A-36 | `notification-template.seed.ts:27,35,43,52,166,174,209,228,301,333` | — | 10 başlık + 10 gövde **tam diakritikli TR** | güven ↑↑ | `[K]` **On satırın onu da birebir doğrulandı.** `trade_tp_hit:193` diakritikli, kardeşi `trade_sl_hit:209` değil — aynı kilit ekranı. **Raporun en yüksek güvenilirlikli kalemi.** Aynı metinler `Notifications.swift` listesinde de basılıyor (EK-3) → tek fix, iki yüzey. `[H]` 8 |
| A-37 | `notification-template.seed.ts:123-127` | **"Day {{dayIndex}} is still open"** / **"{{remainingDays}} days left in this campaign. The reward is already yours — it has just not been taken."** | **"{{dayIndex}}. gün hâlâ açık"** / **"Bu kampanyada {{remainingDays}} gün kaldı. Ödül zaten senin — sadece alınmadı."** | kesinlik ↑ · arzu ↑ | `[K]` `reward.job.ts:71-79` her iki değişkeni de gönderiyor, şablon **hiçbirini kullanmıyor**. `[H]` 1 — "Hemen topla" kolaylık ailesi, çıkarıldı. |
| A-38 | `notification-template.seed.ts:123` **+ `PushDeepLinkHost.swift:33-51`** | `deepLink: '/activity'` + yeni dal `case "/activity": router.pushActivity()` | — | ⭐ tetikleyici | **RET-7 düzeltmesi:** `'/lfa'` (A-20 sonrası `.streak` = oyun) yanlış varış; alınmamış ödül `ActivityView.swift:362/:366/:374`'te. |
| A-39 | `notification-template.seed.ts:118-119` | + **"The KEYBOARD is in it — the deep opens with it."** | + **"İçinde KEYBOARD var — derinlik onunla açılır."** | kesinlik ↑ | `[K]` `early-user-reward.service.ts:44` `EARLY_USER_REWARD_ITEMS` KEYBOARD içeriyor; `MainTabView.swift:987-989` aynı cümleyi uygulamada zaten basıyor. `[H]` 3 kontrolü **TEMİZ** (FOUNDER = ücretsiz ilk-10.000, `:35` `10_000`). |
| A-40 | `AppDelegate.swift:109,111` | `"CryptoHighway"` / **"Something moved while you were in."** | `"CryptoHighway"` / **"Sen içerideyken bir şey hareket etti."** | güven ↑↑ | **EK-2.** `[K]` Bugün İngilizce chrome'a **sabit kodlanmış iki Türkçe cümle** (`"Bildirim"` / `"Yeni bir mesajınız var"`). Raporun kaçırdığı en sert `[H]` 8 ihlali. |
| A-41 | `AppDelegate.swift:118-123` | `userInfo`'ya `"deeplink"` eklenir; toast tap'i `PushDeepLinkRouter.shared.handle(...)` çağırır | — | ⭐ tetikleyici | **EK-2.** `[K]` Aynı bildirim: uygulama kapalıyken varışa gidiyor (`:145-152`), açıkken hiçbir yere. **32 sunucu şablonunun tamamını etkiler.** İki satır. |
| A-42 | `AppDelegate.swift:122` + `:126` | `"color"` → RDL token; `CelebrationExclusion.quietForAutoPresent` gate'i eklenir | — | güven ↑ · perf | **EK-2.** `[K]` `"00BFFF"` çıplak hex — renk yasasının dışındaki tek yer. Gate: `DailyReturnSceneHost.swift:95` ve `DojoReturnCardHost.swift:197` aynı sınıf için uyguluyor. |
| A-43 | `Notifications.swift:23-26` | `headerTitle` silinir → `"\(unread) unread · \(total) kept"` | `"\(unread) okunmamış · \(total) saklı"` | kesinlik ↑ | **EK-3.** `[K]` "Notifications" tek ekranda **üç kez** (`:26`,`:63`,`:276`). `[H]` 6, 9 |
| A-44 | `Notifications.swift:71-89` | `"Mark all read"` + onay: `"This clears every unread mark. It cannot be undone."`; ses `.success`→`.step` | `"Tümünü okundu işaretle"` + `"Bu, tüm okunmamış işaretlerini siler. Geri alınamaz."` | güven ↑↑ | **EK-3.** `[K]` `:73` bir **kaybı** `successPop` haptiğiyle kutluyor. Onay yok, geri alma yok. |
| A-45 | `Notifications.swift:91-100` | `.accessibilityLabel("Delete all notifications")` + onay | `"Tüm bildirimleri sil"` | güven ↑ | **EK-3.** `[K]` Etiketsiz ikon, tüm geçmişi siliyor. |
| A-46 | `Notifications.swift:127-145` | Filtre 6 → 3: `All · Game · Account` (enum silinmez, görünüm katmanında gruplanır) | `Tümü · Oyun · Hesap` | kesinlik ↑ | **EK-3.** `[K]` `NotificationType.swift:11-16` altı eşdeğer sekme. `[H]` 6 — raporun çekmeceye uyguladığı taramanın burada uygulanmamış hâli. Dönüştür-silme korunur. |
| A-47 | `Notifications.swift:209` | *(EN korunur)* | `"Seri hatırlatmaları, liderlik tablosu zaferleri ve sistem güncellemeleri burada görünür."` | güven ↑ | **RET-5 düzeltmesi:** yalnız bu satır eksik. `"Notification preferences"` zaten `tr.lproj:699`'da var. **Fix = iki .strings satırı, sıfır Swift.** |
| A-48 | `NotificationsSettingsView.swift:266-286` | 5 konu anahtarı tek katlanabilir bloğa (`"5 topics · 5 on"`) | `"5 konu · 5 açık"` | arzu ↑ | **EK-1.** `[K]` Sekiz eşdeğer anahtar tek listede. Karar yükü 8 → 3. `[H]` 6 |
| A-49 | `NotificationsSettingsView.swift:236` | **"Turn this off and the game stops calling you."** | **"Bunu kapatırsan oyun seni çağırmayı bırakır."** | arzu ↑ | **EK-1.** İtiraf ailesi; kapatmanın gerçek sonucu. `[H]` 1, 5 temiz. |

## D. ÖN KOŞULA BAĞLI (yapısal dönüşüm önce, aynı commit)

| # | Dosya | İş | Gerekçe |
|---|---|---|---|
| A-50 | `OrderHubView.swift:651,665,672,733-748` | Önce `computeDiff` **`String` değil `String(format: NSLocalizedString(...))`** döndürür; sonra raporun B-12'de yazdığı 7 TR cümle eklenir | **RET-4.** `Text(line)` = `Text(String)` → TR tek başına ölü kod. Metinler onaylı, teslim yolu değil. |
| A-51 | `DojoReturnCardHost.swift:98,105,124,141,242-257` | Aynı reçete; sonra B-13'ün 10 TR satırı | **RET-4.** `returnLine -> String`, `Text(line)` (`:105`). Metinler **oyunun en iyi Aşama-5 yazımı**, aynen korunur. |

---

## ÖLÇÜM — kod değişikliğinden ÖNCE yazılan sinyal eşikleri

`AnalyticsManager.shared.track` canlı (`MainTabView.swift:227,761`). Dört event, eşikleri **şimdi** sabitlenir:
- `daily_return_scene_shown` / `daily_return_claimed` → **≥200 gösterim** birikmeden claim oranı okunmaz
- `pulse_badge_tap` / `pulse_badge_arrived` → A-19'un ölçüsü
- `notification_permission_state` (tek seferlik) → A-34/A-35 merdiveninin erişimi bu sayı olmadan hesaplanamaz (`MainTabView.swift:764` izin bağlamsız isteniyor)
- `terminal_toggle_counter` / `pro_cycle_counter` → **≥300 artış**; %5 altındaysa jest **sökülür** (RET-9)

## SON SÖZ

Raporun teşhisi doğru: **metinler dürüst, zincir kopuk.** Ama teşhisi kendi manşetinde bir kez ihlal ediyor (uydurulmuş `0 ONLINE` render'ı) ve kendi teşhis ettiği yapısal engeli üç kalemde unutuyor (`Text(String)`). Denetim sonrası tablo: **45 kalemden 8'i düştü, 6'sı şarta bağlandı, 31'i geçti; 3 yüzey ve 18 kalem eklendi.** Grubun tüm değeri hâlâ dört maddede toplanıyor — **A-30** (teslim saati), **A-34/A-35** (merdiven), **A-23** (parkur sürekliliği), **A-26** (törenin dōjō'ya bağlanması) — ve şimdi beşincisi var: **A-41**, iki satırla 32 sunucu şablonunun tamamına varış kazandıran, raporun hiç görmediği madde.

---


# GRUP · DERİN OYUN EKRANLARI — LFA · Terminal · Pro

**1) HÜKÜM: **ŞARTLI ONAY** (23 kalemin 18'i geçer, 3'ü düzeltilerek geçer, 2'si düşer)**

## 4) NİHAİ UYGULANABİLİR LİSTE *(yalnız denetimden GEÇEN kalemler — doğrudan koda uygulanır)*

Tüm yollar `/Users/ustareader/Documents/CryptoHighwayIOS/` köküne göre.

### KADEME 1 — HÜKÜM İHLALLERİ (bugün iner, tartışmasız)

| # | dosya:satır | yeni EN | yeni TR | eşik | gerekçe |
|---|---|---|---|---|---|
| G1 | `CryptoHighway/NewComponents/Activity/InstantComboView.swift:76` | `"Begin the work."` | `"Çalışmaya başla."` | güven ↑ kesinlik ↑ | 🔴 HÜKÜM 1 — "instant" yasak liste; `lfa.tier.idle` kanonuyla hizalanır `[KANIT]` |
| **G2** | `CryptoHighway/View/Main/Game/LFALaserView.swift:91,96,194` | `"What the Masters Held"` · `"Masters are earned in play, never sold. While you are gone they hold up to 12 hours of work — no more. Come back and it is yours."` · `"COLLECT"` | `"Ustaların Tuttuğu"` · `"Ustalar oyunda kazanılır, asla satılmaz. Sen yokken en fazla 12 saatlik iş tutarlar — fazlası yok. Dön, senindir."` · `"TOPLA"` | güven ↑↑ | 🔴 HÜKÜM 1 — "yield / while you're away". **DENETÇİ EKLEMESİ.** 12 = `tycoon.service.ts:5` `[KANIT]` |
| G3 | `CryptoHighway/NewComponents/Terminal/CaravanSection.swift:431` | `"This counter is sealed."` | `"Bu tezgâh mühürlü."` | güven ↑ | 🔴 HÜKÜM 5 · D4 ile kapsamı daraltıldı |
| G4 | `…/CaravanSection.swift:436` | `"No player market here yet. Items reach you two honest ways: they drop in play, or a merchant sells them for Gold."` | `"Burada henüz oyuncu pazarı yok. Item sana iki dürüst yoldan gelir: oyunda düşer ya da bir tüccar Gold'a satar."` | güven ↑ kesinlik ↑ | 🔴 HÜKÜM 5 + iç tutarlılık (D4) |
| G5 | `Components/LFAGame/LFAPairSelectCard.swift:228` | 3 grup: `PLAY` / `PREPARE` / `MEASURE` | `OYNA` / `HAZIRLAN` / `ÖLÇ` | kesinlik ↑ | 🔴 HÜKÜM 6 — 6 eşdeğer seçenek `[KANIT: :25-31]`; rota silinmez |
| G6 | `Components/LFAGame/LFAOmegatsuResultHost.swift:111` | `"700 attempts. 701 wins. The chain remembers all of them. — The Reader"` | `"700 deneme. 701 kazanım. Zincir hepsini hatırlar. — The Reader"` | güven ↑ | HÜKÜM 9/4 ruhu — imzasız sayı istatistik okunur `[KANIT]` |
| G7 | `…LFAOmegatsuResultHost.swift:112` | `"617 days of trying transforms reality. — The Reader"` | `"617 gün denemek gerçekliği değiştirir. — The Reader"` | güven ↑ | aynı |
| **G8** | `Localization/tr.lproj/Localizable.strings:968` | anahtar **koddan** düzeltilir: `"Right tap outside boss phase — +10 combo, costs 1M P1X."` | `"Boss fazı dışında sağ tuş — +10 combo, bedeli 1M P1X."` | kesinlik ↑↑ | **DENETÇİ EKLEMESİ.** Bugünkü anahtar kodla eşleşmiyor (`"— instant +10 combo"`) → çeviri ÖLÜ, TR cihazda bedel İngilizce. Ayrıca "instant" sözlükten çıkar `[KANIT]` |
| **G9** | `Localization/en.lproj:422` (+ `tr.lproj:421`) | ölü anahtar `"Tap right button anytime — instant +10 combo."` **SİLİNİR** | — | güven ↑ | **DENETÇİ EKLEMESİ.** Kodda 0 üretici; sözlükte duran hüküm-1 ifadesi sürüklenme tuzağıdır `[KANIT]` |

### KADEME 2 — ZİNCİR ONARIMLARI

| # | dosya:satır | yeni EN | yeni TR | eşik | gerekçe |
|---|---|---|---|---|---|
| G10 | `View/Main/Game/LFAPlayView.swift:607` | `lfa.coach.first` = `"ask. how?"` | `"sor. nasıl?"` | güven ↑ | 🔴 KOPMA-1, hüküm 8. Kaynak **`:113`/`:115`** *(raporun `:112/:114` adresi düzeltildi)* |
| G11 | `LFAPlayView.swift:140-153` (hard havuz) | `lfa.coach.rule1` `"RULE 1: IT WILL HURT MORE."` · `lfa.coach.comfort` `"COMFORT = LOSS."` · `lfa.coach.quit` `"DO NOT QUIT."` | **`"KURAL 1: DAHA ÇOK ACITACAK."`** · `"RAHAT = KAYBETMEK."` · **`"BIRAKMA."`** | güven ↑ kesinlik ↑ | hüküm 8. **Düzeltme:** iki TR karşılığı dosyada YOK, **yazılıyor** (Y4). Yalnız `RAHAT = KAYBETMEK.` mevcut `[KANIT: :141]` |
| G12 | `LFAPlayView.swift:418` | `lfa.reader.stop` = `"STOP COUNTING"` | `"SAYMAYI BIRAK"` | kesinlik ↑ | hüküm 8; `tr.lproj:902`'den türetilir `[KANIT]` |
| G13 | `LFAPlayView.swift:422` | `lfa.reader.attack` = `"JUST ATTACK"` | `"SADECE SALDIR"` | kesinlik ↑ | aynı |
| G14 | `LFAPlayView.swift:1068 / 1114 / 1192` kalıcı alt-etiket | `ATTACK` · `BURN COMBO` · `1M P1X` (ONE) · `BOSS · 3.7s` (OMEG) | `SALDIR` · `COMBO'YU YAK` · `1M P1X` · `BOSS · 3,7 sn` | kesinlik ↑↑ güven ↑ | 🔴 KOPMA-2/3. `ProActionPanel.swift:35-39,52-58` kanıtlanmış reçetesi. Sayılar: `lfa.service.ts:23` = 1.000.000 · `lfa.config.ts:3` = 3700ms `[KANIT×2]`. **Not:** bedel yalnız BAŞARIDA çekilir — "-1M" düşüm dili yazılmaz |
| G15 | `LFAPlayView.swift:1155,1234` | `lfa.hint.ulti` / `lfa.hint.omeg` | `"Ultimate'a dokun!"` / `"Omegatsu'ya dokun!"` | kesinlik ↑ | hüküm 8 — bugün `Text(String)` → verbatim `[KANIT]` |
| G16 | `LFAOmegatsuResultHost.swift:489,496,508,515,526` (`statColumn` imzası `String`→`LocalizedStringKey`, `:794`) | `lfa.result.score/peakaps/streak` | `PUAN` · `ZİRVE APS` · `STREAK` | güven ↑ | hüküm 8 *(satır adresleri düzeltildi)* |
| G17 | `LFAOmegatsuResultHost.swift:109-119, 747-749` | `lfa.again.1…10` çevrilir; `MantraVault.earnedTexts()` **çevrilmez** | çevrilir | güven ↑ arzu ↑ | hüküm 8 + `MantraVault.swift:42-48` korunan kararı `[KANIT]` |
| G18 | `LFAOmegatsuResultHost.swift:738` altına YENİ | `"The chamber is still open."` | `"Oda hâlâ açık."` | arzu ↑ **+ tetikleyici doğar** | 🔴 KOPMA-4. Bugünkü tek "tetikleyici" 3.2s timer `[KANIT: :333]`; §6 kalbi |
| G19 | `Components/Animations/PnLCelebrationOverlay.swift:278-280, 295-299` | `pnl.first.fall` · `pnl.liquidated` · `pnl.first.edge` · `pnl.tp/sl` · `pnl.lesson.*` | `İLK DÜŞÜŞ` · `LİKİDE EDİLDİ` · `İLK KESKİNLİK` · `KÂR AL`/`ZARAR KES` · `"Dōjō seni bunun için hazırlıyordu. Dışarısı bedel ister."` | güven ↑↑ | hüküm 8. TR ders satırı `lfa.dojo.bridge.1` ile birebir → halka kapanır `[KANIT: tr.lproj:903]`. **Grubun en yüksek getirili kalemi** |
| G20 | `PnLCelebrationOverlay` `firstHurt` dalı → **`.dojoReturn`** (yeni bildirim, `.dojoHandoff` DEĞİL) | `"THE DŌJŌ IS OPEN"` / `"Train the hand. Then come back."` | `"DŌJŌ AÇIK"` / `"Eli eğit. Sonra geri gel."` | arzu ↑ **+ tetikleyici doğar** | 🔴 KOPMA-5. **D3 şartıyla:** `DojoHandoffHost`'un satın-alma truth-gate'i (`:12-15`) korunur; pill bileşeni paylaşılır, kapı paylaşılmaz. Bayrak mevcut (`:272`) |
| G21 | `View/Main/Terminal/NewTerminalView.swift:113` altına YENİ | `"What the dōjō dropped, the market prices."` | `"Dōjō'nun düşürdüğünü piyasa fiyatlar."` | kesinlik ↑ arzu ↑ | 🔴 KOPMA-6. `MarketProvenanceLine` lehçesi varsayılan inişe taşınır `[KANIT: MainTabView:129]` |
| G22 | `View/Main/Terminal/CryptoView.swift:220` üstü | `"Real prices. Simulated money. The decisions are yours."` | `"Gerçek fiyatlar. Simüle para. Kararlar senin."` | güven ↑↑ (kimlik) | 🔴 KOPMA-8'in **tek geçerli yüzeyi** — üç yargının üçü de burada doğru. `SimulationNoticeSheet:898`'in ekrana çıkmış hâli `[KANIT]` |
| G23 | `LFAPlayView.swift:396` (ömürde bir kez, `namingCapsule` + `@AppStorage`) | `"No prices here. Only the hand. — The Reader"` | `"Burada fiyat yok. Yalnız el. — The Reader"` | güven ↑ (kimlik) | **D1'in yerine geçen.** Dōjō'da fiyat yok → "gerçek fiyatlar" iddiası ekran tarafından yalanlanırdı |
| G24 | `CryptoView.swift:211` üstü, koşullu (**üç tetik: `:193`, `:208`, `:777`**) | Barbell: `"Barbell must be active in Wallet before A or R opens anything."` · Klavye: `"A Keyboard in the Crypto slot sets your leverage. Level 0 starts at 1×."` | `"A ya da R bir şey açmadan önce cüzdanda Barbell aktif olmalı."` · `"Crypto slotundaki Klavye kaldıracını belirler. Seviye 0, 1× ile başlar."` | **maliyet eşiği ↓** | 🔴 KOPMA-7. Cümleler `CoachmarkEngine.swift:133,136`'dan **taşınır** `[KANIT]`. **Y9 düzeltmesi: üçüncü tetik `:777` dahil** |
| G25 | `CryptoView.swift:459,463,470` | `"Barbell is off."` · `"Barbell is the risk switch for simulated trading. It ships off, on purpose. Turn it on in Wallet and A / R open positions."` · `"Open Wallet"` | `"Barbell kapalı."` · `"Barbell, simüle ticaretin risk anahtarıdır. Varsayılan olarak kapalı gelir — bilerek. Cüzdandan aç, A / R pozisyon açsın."` · `"Cüzdanı aç"` | kesinlik ↑↑ | uyarı → ayar. `CustomButton(title:)` verbatim `[KANIT]`. İkon `exclamationmark.shield.fill` → `switch.2`, amber → cyan |
| **G26** | `NewComponents/Terminal/LongShortSheet/LongShortSheet.swift:371,378,387` + yeni satır | `pro.road.start` · `pro.keyboard.rule` · `pro.road.title` + `"Keyboards drop in play. The first one is not bought."` | `"Yol 1x'te başlar"` · `"Pozisyon açmak için Crypto slotuna bir Klavye kuşan. Kaldıraç = Klavye seviyesi + 1 (seviye 0 = 1x)."` · `"KLAVYENİN YOLU"` · `"Klavyeler oyunda düşer. İlki satın alınmaz."` | kesinlik ↑↑ maliyet ↓ | **DENETÇİ EKLEMESİ (E1).** KOPMA-7'nin ikinci duvarı; kaldıraç sözleşmesi TR'de hiç yok `[KANIT]` |
| **G27** | `View/Main/Game/LFAGame.swift:195,200,205` | `lfa.equip.title/sub/body` — gövdede **`CPS` → `APS`** | `"LFA KUŞAM"` · `"Kuşam ve İstatistik"` · `"Ustalar ve Rozet Pasifi zincir sayısını, drop oranını ve APS tetiklerini büyütür. Hepsi oyunda kazanılır."` | kesinlik ↑ | **DENETÇİ EKLEMESİ (E3).** Birim hatası: kanonik ad APS (`lfa.name.aps`) `[KANIT]` |
| **G28** | `View/Main/Game/LFATutorialView.swift` — **15 eksik TR anahtarı** (Drop Rates bölümünün tamamı + 3 yüzde + `Feeds Drop Odds` + streak satırı + 3 LFA Universe başlığı) | mevcut EN korunur | tam TR yazılır | güven ↑↑ | **DENETÇİ EKLEMESİ (Y1).** Raporun "TR bloğu tam" iddiası kodda çürüdü `[KANIT: 84 anahtarın 15'i tr.lproj'de yok]` |

### KADEME 3 — MEKANİZMA VE DİL TAMAMLAMA

| # | dosya | işlem | gerekçe |
|---|---|---|---|
| G29 | `LFATutorialView.swift:65` başına YENİ bölüm | `"Why this hurts"` / `"Neden acıtır"` + 3 madde (raporun B7 tablosu, aynen) | §3.3 — 29 maddenin 26'sı düğme anlatıyor *(sayı düzeltildi)*. Madde 3 = KOPMA-5'in metin köprüsü |
| G30 | `LFAPairSelectCard.swift:34-54, 218` | `lfa.mode.*.sub` + `lfa.modes.title`; **laser satırı D2'nin metniyle**; başlıklar özel ad → kalır | hüküm 8 + hüküm 1 (laser) |
| G31 | `NewComponents/Activity/LFAActivityCard.swift:84,88,96,129,134,140,204,224,238` | `lfa.card.*`; `READY` rozeti → durum rozeti (`CHAIN OPEN` / `TODAY'S CHAIN DONE`) `[HİPOTEZ + TEST: sinyal yetersizse rozet KALDIRILIR, uydurma durum basılmaz]` | hüküm 8 + `feedback_transform_dont_delete` |
| G32 | `InstantComboView.swift:176-183` | `lfa.core.invite.*` — **dört satırın DÖRDÜ de** (`"tap to activate"` dahil; bugün `Text(idleInviteCopy)` → verbatim, `tr.lproj:838` ölü) | hüküm 8 — **Y3 düzeltmesi** |
| G33 | `NewTerminalView.swift:162` | `terminal.compliance` | compliance TR cihazda okunur olmalı |
| G34 | `CryptoView.swift:584,599,806,823,888,892,898,911` | `pro.upnl` · `pro.open.count` · `pro.coin.select` · `pro.coin.tip` · `pro.sim.*` | hüküm 8. *(Y8: `:823` sheet içinde — "karar yükü" suçlaması düştü, yalnız anahtarlanır)* |
| G35 | `Components/CryptoMarket/TradesCard.swift:70,295` | `trades.liquidated` `"Likide edildi"` · `trades.ledger` `"DEFTER HATIRLAR"` | hüküm 8 |
| G36 | `Model/LFAStore.swift:155-157` | `lfa.reject.title` `"Aksiyon reddedildi"` · `lfa.reject.p1x` `"Onegetsu için P1X yetmiyor (1M gerekli)"` | hüküm 8 |
| G37 | `Localization/tr.lproj/Localizable.strings` | **58 mükerrer anahtar** temizlenir (tutorial bloğu iki kez: `:405-407` eski / `:949-952` yeni); CI'a `uniq -d` kapısı | **DOĞRULANDI: tr=58, en=1** `[KANIT]`. Sürüklenme tuzağı |
| G38 | `LFAPlayView.swift:225-245` ⊕ `:606-608` | Coach ilk-temas atışı `dojoRitualShownThisSession` bayrağına kapılanır (2,4 sn çakışma) | KOPMA-1'in ikinci ayağı; yeni state yok |

### DEĞİŞMEYECEKLER — **KORUNANLAR LİSTESİ** (her turda "eksik" diye raporlanmasın)

| dosya | karar |
|---|---|
| `ProActionPanel.swift:35-39,52-58` | **Referans uygulama.** G14'ün reçetesi. `"ATTACK · SHORT"` genişletmesi **YAPILMAZ** — iyi olanı bozma |
| `DropMultiplierLockedOverlayHost.swift:151-205` | Grubun tek eksiksiz §6 halkası. Yüzdesizlik = K4 kararı, doktrinle tutarlı |
| `CryptoView.swift:232-306` (boş durumlar + `error.ledger.*`) | Altın standart; EN+TR lock-step tam |
| `ComboTier.label` (`LFAPlayView.swift:1719-1728`) · `MantraVault.earnable` · `chainTitle` bantları · `LASER FOCUS AGAIN` | **Sistem/özel adlar — BİLEREK çevrilmez.** Gerekçe kodda yazılı: `MantraVault.swift:42-48` `[KANIT]`. Kural: *"öğreten ses oyuncunun dilinde, kazanılan ses tek dilde"* |
| `SCORE` → `PUAN` çipi · `PnLCelebrationOverlay` kutlama töreni · LFA tap zone | Dokunulmaz (`feedback_celebration_gold_standard`, hüküm 7, `feedback_lfa_tapzone_gesture`) |

**Uygulama sırası:** G1-G9 (hüküm ihlalleri, bugün) → G19+G20 (likidasyon dili + dönüş; en yüksek getiri) → G14 (üç tuş sözlüğü) → G26+G28 (TR karanlık bölgeleri) → kalanı.

---


# GRUP · EKONOMİ EKRANLARI — Forge · envanter · item detay · vendor · boş durumlar

**1) HÜKÜM: **ŞARTLI ONAY****

## 4) NİHAİ UYGULANABİLİR LİSTE — yalnız denetimden GEÇENLER

> Sıra = uygulama sırası. **[ÖNCE]** işaretli ikisi, diğer her şeyden önce iner (biri hiçlik, biri yalan).

| # | dosya:satır | yeni EN | yeni TR | eşik | gerekçe |
|---|---|---|---|---|---|
| **E2** **[ÖNCE]** | `CreateStoreItem.swift:91` (yeni üçüncü dal) | glif + "NOTHING HERE CAN BE LISTED." / "Gold does not go on the floor, and a relic already listed cannot be listed twice. Win one in LFA and it becomes yours to sell." + CTA `empty.cta.openLFA` | glif + "BURADA LİSTELENEBİLECEK HİÇBİR ŞEY YOK." / "Gold tezgâha çıkmaz, zaten listelenmiş bir relic ikinci kez listelenemez. LFA'da bir tane kazan, satılık olan senin olsun." + mevcut CTA | Kesinlik 1→7 · zincir | Sessiz beyaz ekran. `store.item.service.ts:36-38` + `CreateStoreItem.swift:94` |
| **1** **[ÖNCE]** | `MerchantItems.swift:50` | "No one has laid anything down. The floor belongs to whoever opens it — put something of yours on it, and the caravan has a reason to stop." | "Kimse bir şey bırakmamış. Tezgâh onu kim açarsa onundur — kendinden bir şey koy, kervanın duracak bir sebebi olsun." | Kesinlik 3→7 | Hüküm 5. Yeniden-stok cron'u YOK (`caravan.job.ts` yalnız `CaravanItem` statüsü; `scheduler.ts:22-44`) |
| 2 | `MerchantItems.swift:51` (+ yeni `onListTap` param, `TerminalCaravanView.swift:71`) | CTA "LIST FROM YOUR INVENTORY" → `activeSheet = .inventory` | "ENVANTERİNDEN LİSTELE" | zincir | refresh aynı boşluğu çeker; §3.1 |
| 3 | `MerchantItems.swift:47` | "THE FLOOR IS EMPTY" | "TEZGÂH BOŞ" | Kesinlik | "Restocking" doğrulanmamış iddia |
| 3b | `MerchantItems.swift:49,51` (filtreli) | "NOTHING MATCHES" / "The floor is small today. Clear the filters and look again." / "CLEAR FILTERS" | "EŞLEŞEN YOK" / "Tezgâh bugün küçük. Filtreleri temizle ve tekrar bak." / "FİLTRELERİ TEMİZLE" | Kesinlik | — |
| 4 | `ItemView.swift:82-94` simetriği (yeni rozet, `sellerId == "system_caravan_trader"`) | rozet "THE CARAVAN" | rozet "KERVAN" | Kesinlik 2→6 · Güven 4→7 | `seed-bushido-line.ts:25`; `Model/StoreItem.swift:13` alan mevcut. Çelik/nötr — brandGold ASLA |
| 5 | `ItemView.swift:52` altı (yalnız BUSHIDO_/TEMPEST_/TETSU_) | "NO STAT · GILD IS EARNED" | "STAT YOK · YALDIZ KAZANILIR" | Kesinlik 2→8 | `seed-bushido-line.ts:6-8` |
| 6 | `ItemView.swift:41` | kimlik prefix'lerinde `lineLimit(2)` | aynı | Arzu | `seed-bushido-line.ts:7-9` |
| **7-D** | `BuyItemSheet.swift:119` altı (yeni blok) | "{P} {C}. Earned at the daily boards, or bought at the Gold desk. Both roads end at the same object — and neither one gilds it." + "THIS PIECE GRANTS NO STAT." | "{P} {C}. Günlük panolarda kazanılır ya da Gold tezgâhından alınır. İki yol da aynı nesnede biter — ve hiçbiri onu yaldızlamaz." + "BU PARÇA HİÇBİR STAT VERMEZ." | Kesinlik 3→9 · Güven 5→8 | RET-2. `{P}`=`TrueScale.exactAmount(itemPrice)`, `{C}`=`P1XSymbol.displayCode(itemCurrency)` — **sabit rakam YASAK**. Gün sayısı sunucudan gelene kadar yazılmaz |
| 8 | `BuyItemSheet.swift:153` (+ `sellerId` parametresi) | vendor ilanında alan **gizlenir**; oyuncu ilanında "A line for the seller (optional)." | "Satıcıya bir satır (isteğe bağlı)." | Kesinlik | Bot bir "seller" değil. Parametre `TerminalCaravanView.swift:332-340`'tan geçirilir |
| 9 | `BuyItemSheet.swift:192` | "THE RECORD DIDN'T OPEN" / "Nothing was charged. Close this and try again." | "KAYIT AÇILMADI" / "Hiçbir bedel alınmadı. Kapat ve tekrar dene." | Güven | Grup hata sesi `Wallet.swift:868` |
| **E1a** | `BuyItemSheet.swift:182-188` | `itemCode: itemCode` parametresi eklenir (metin değişmez) | — | Güven | İkon bir tık derinde bozuluyor (§7 tarama 3) |
| **E1b** | `ItemDetailView.swift:50,120` + `:107` altı | "RELIC RECORD" / "INSCRIPTION" + yeni fiyat plakası "{P} {C} · asked on the floor" + kimlik prefix'inde "THIS PIECE GRANTS NO STAT. IT ONLY SAYS WHOSE YOU ARE." | "RELIC KAYDI" / "KİTABE" + "{P} {C} · tezgâhta istenen" + "BU PARÇA HİÇBİR STAT VERMEZ. YALNIZCA KİMİN OLDUĞUNU SÖYLER." | Kesinlik 2→8 | Grubun adındaki ekran; ⓘ bugün kesinliği DÜŞÜRÜYOR. Boş `game`/`category` satırları çizilmez |
| 10 | `InsufficientBalanceSheet.swift:29,34` | "THE PURSE IS SHORT." / "Two roads close this gap: the daily boards, or the Gold desk. The caravan does not care which one you walked." | "KESE YETMİYOR." / "Bu farkı kapatmanın iki yolu var: günlük panolar ya da Gold tezgâhı. Kervan hangisini yürüdüğünü umursamaz." | Güven 3→8 | referans/13:49 — güven **eşiğini** düşürme |
| 11 | `InsufficientBalanceSheet.swift:105` | "GOLD DESK" + ikincil metin bağlantı "Where Gold is earned" → `CurrencyPrimerSheet` | "GOLD TEZGÂHI" + "Gold nerede kazanılır" | Güven | Karar yükü 3, sınırda geçer. **E4'e bağımlı** |
| 12 | `InsufficientBalanceSheet.swift:60-75` | **KALDIRILIR** | **KALDIRILIR** | Güven | Kimlik aidiyeti ödeme butonunun 40pt üstünde baskı aracı olamaz |
| 13 | `TerminalCaravanView.swift:404-407` | ilan para birimi GOLD değilse Gold mağazasına yönlendirme yapılmaz | aynı | Kesinlik + Güven | **Kod hatası** — yanlış ürün satılıyor |
| 14 | `Inventory.swift:312-327` | "NOTHING AT {TIER} YET" / "Two ways up this rung: a rarer drop, or the Forge risking what you already own." + CTA "OPEN THE FORGE" (`router.pushQuantumForge()`, `MainFlowRouter.swift:346`) + "Show all" | "{TIER} KADEMESİNDE HENÜZ HİÇBİR ŞEY YOK" / "Bu basamağa iki yol çıkar: daha nadir bir drop ya da Ocak'ın elindekini riske atması." + "OCAĞI AÇ" + "Hepsini göster" | zincir | Butonsuz çıkmaz. `{TIER}` token'ı TR'de de EN kalır (`InventoryPageItem.swift:106-109`) |
| 15 | `Inventory.swift:514` | "WON IN LFA · OR BOUGHT FROM THE CARAVAN IN GOLD" | "LFA'DA KAZANILIR · YA DA KERVANDAN GOLD İLE ALINIR" | Güven 4→8 | Canon. Vendor aynı parçaları satıyor. `:456-461` yorumu da bayat (ölü sekmeye dayanıyor) — birlikte güncellenir |
| 16 | `Inventory.swift:406` altı (yeni satır) | "The piece can be bought. The gild on it cannot — 25 Omegatsu chains, worn." | "Parça satın alınabilir. Üzerindeki yaldız alınamaz — takılıyken 25 Omegatsu zinciri." | Güven + Kesinlik | Katalog §5/S2; `identity-mastery.service.ts:19,23-45` |
| 17 | `Inventory.swift:462-466` | iki-seçenek sheet: "Play LFA" / "See it at the Caravan" | "LFA oyna" / "Kervanda gör" | zincir | Dürüst yol sayısı azaltılmaz (katalog §1/K5 eleme kriteri) |
| **18-D** | `Inventory.swift:546,550` | "NOTHING EARNED YET." / "The first relic falls from a finished Omegatsu. The longer the chain you burn, the more often something falls." | "HENÜZ KAZANILMIŞ HİÇBİR ŞEY YOK." / "İlk relic tamamlanmış bir Omegatsu'dan düşer. Yaktığın zincir uzadıkça bir şeyin düşmesi sıklaşır." | Arzu | RET-1. `lfa.config.ts:16-22` + `lfa.waterfall.ts:43-44` |
| **19-D** | `ItemStageView.swift:316-322` | kimlik prefix'inde: `m>0 ? "{m}/25 WORN CHAINS" : "NOT YET · 25 WORN CHAINS"`; **diğer item'larda GILDED hücresi çizilmez** | (mono künye — EN-kanonik, `InventoryPageItem.swift:106-109`) | zincir + Arzu | RET-4. `identity-mastery.service.ts:16,23-33` — sayaç yalnız üç prefix'te artar |
| 20 | `ItemStageView.swift:323` altı (kimlik prefix'inde) | "The gild is earned while it is worn. Nothing else grants it, and nothing sells it." | "Yaldız takılıyken kazanılır. Başka hiçbir şey onu vermez ve hiçbir şey onu satmaz." | Güven | `identity-mastery.service.ts:1-11,19-45` |
| 21 | `ItemStageView.swift` (kimlik prefix'inde kalıcı satır) | "THIS PIECE GRANTS NO STAT. IT ONLY SAYS WHOSE YOU ARE." | "BU PARÇA HİÇBİR STAT VERMEZ. YALNIZCA KİMİN OLDUĞUNU SÖYLER." | Kesinlik | Katalog K5 |
| **22-D** | `Wallet.swift:650-660` | glif `shippingbox.fill` + "NOTHING IN THE HOLD YET." / "Drops fall from finished Omegatsu chains. A longer chain does not buy a rarer thing — it buys more chances at the same table." + CTA `empty.cta.openLFA` | glif + "AMBARDA HENÜZ HİÇBİR ŞEY YOK." / "Droplar tamamlanmış Omegatsu zincirlerinden düşer. Uzun zincir daha nadir bir şey satın almaz — aynı masada daha çok şans satın alır." + mevcut CTA | zincir | RET-1. İkinci cümle Aşama-5 itirafı ve koda birebir uyar |
| 23 | `Wallet.swift:365` | "Every decision costs something. That is the only reason any of them mean anything." | "Her karar bir şeye mal olur. Herhangi birinin anlam taşımasının tek sebebi budur." | Arzu (ton) | Aşama-5 |
| 24 | `QuantumForgeView.swift:951` (**ham `Text`** → yeni EN+TR anahtar) | "They fall from Omegatsu drops." | "Omegatsu droplarından düşer." | Kesinlik | Katalog Kova-1/#3 `masters` grant'ını siliyor; cümlenin son kullanma tarihi var |
| 25 | `QuantumForgeView.swift:940` (+ CTA) | "NOTHING HERE CAN BE FORGED YET" + "OPEN LASER FOCUS AGAIN" | "BURADA HENÜZ DÖVÜLEBİLECEK HİÇBİR ŞEY YOK" + "LASER FOCUS AGAIN'İ AÇ" | zincir | Birincil CTA boş odaya açılıyor |
| 26 | `QuantumForgeView.swift:1046` (+ CTA) | "No Copy Scroll in hand. They fall from Omegatsu drops." + "OPEN LASER FOCUS AGAIN" | "Elinde Copy Scroll yok. Omegatsu droplarından düşer." + "LASER FOCUS AGAIN'İ AÇ" | zincir + Kesinlik | #24 ile aynı vade |
| 27 | `QuantumForgeView.swift:252` (`forge.hero.desc`, `en:1034`/`tr:1106`) | "One item burns so another can climb. The odds are printed before you commit and never change after. Higher levels amplify Master passives." | "Bir eşya yanar ki bir başkası tırmanabilsin. Oran, taahhüt etmeden önce yazılır ve sonrasında asla değişmez. Yüksek seviyeler Master pasiflerini güçlendirir." | Kesinlik | §3.3 ürün ≠ mekanizma; `FullPathCostView.swift:224` |
| 28 | `QuantumForgeView.swift:288,292` (ham `Text` → yeni anahtarlar) | "NOTHING IS ON THE ANVIL." / "Pick what you are willing to risk. The Forge shows the price and the odds before it asks for anything." | "ÖRSTE HİÇBİR ŞEY YOK." / "Neyi riske atmaya razı olduğunu seç. Ocak, bir şey istemeden önce fiyatı da oranı da gösterir." | Arzu + Kesinlik | Aşama-5 itiraf |
| **29-D** | `QuantumForgeView.swift:558` yanına (<%100'de) | "Below 100%, the cost and the material burn and the item stays exactly where it was. Nothing is destroyed except what you agreed to spend." | "%100'ün altında bedel ve malzeme yanar, eşya bulunduğu yerde kalır. Harcamayı kabul ettiğinden başka hiçbir şey yok olmaz." | **Kesinlik** | RET-2. `refinement.service.ts:370-404` — hedef item yalnız BAŞARIDA yakılır (`:373`); başarısızlık mesajı `:400` *"Materials burned. Item preserved."* |
| 30 | `QuantumForgeView.swift:420` | "The top of the road. Nothing above this was ever for sale." | "Yolun sonu. Bunun üstünde satılık hiçbir şey olmadı." | Güven | `FullPathCostView.swift:229` |
| 31 | `CaravanSection.swift:495` | "The road's coin. It pays the caravan and it feeds the forge fire. The one thing it never pays for is the gild." + "Earned at the daily boards, or bought here. Same coin, two roads." | "Yolun parası. Kervanı da öder, ocağın ateşini de besler. Ödeyemediği tek şey yaldızdır." + "Günlük panolarda kazanılır ya da buradan alınır. Aynı para, iki yol." | Arzu 3→6 | Gold'un en büyük sink'i (335.000/hat) kartta hiç geçmiyor. İkinci cümle `currency.gold.desc` (`en:974`) ile birebir tutarlı |
| 32 | `CaravanSection.swift:431,436` (ÖLÜ — gelecek koruması) | "SEALED" / "The Gold auction floor is sealed. Player listings live in the Merchant Zone below — this door adds nothing you cannot already reach." | "MÜHÜRLÜ" / "Gold müzayede katı mühürlü. Oyuncu ilanları aşağıdaki Merchant Zone'da yaşıyor — bu kapı, zaten ulaşabildiğin hiçbir şeyi eklemiyor." | (canlı değil) | Hüküm 5. Erişilemez (`TerminalTabs.swift:151-157`) ama sekme dönerse aynı gün ihlal. `sparkles` → `lock.fill` |
| 33 | `CaravanSection.swift:460` | "P1X is earned in play — never sold. There is no price on it, because money does not walk this road." | "P1X oyunda kazanılır — asla satılmaz. Fiyatı yoktur, çünkü bu yolu para yürümez." | Kesinlik | Hüküm 2 kuyruğu korunur; sayısız tempo vaadi sökülür |
| 34 | `OpenMerchant.swift:38` | "Price per unit · {CODE}" | "Birim fiyat · {CODE}" | Kesinlik 2→7 | Her okuma yüzeyi birimi basıyor, yazma yüzeyi basmıyor. Sunucu pair'i GOLD'a çözer (`store.item.service.ts:48`) |
| 35 | `OpenMerchant.swift:67` altı (yeni satır) | "A listing can be pulled back any time until it sells." | "Bir ilan, satılana kadar istediğin an geri çekilebilir." | Güven (eşiği düşürür) | `TerminalCaravanView.swift:313-327`. **E3 ile birlikte iner** |
| **E3** | `TerminalCaravanView.swift:316-318,320` | "PULL IT BACK?" / "The listing closes and the piece returns to your inventory. Nothing is lost — you can put it back on the floor at any price." + buton "PULL BACK" + haptik `.heavy`→`.soft` | "GERİ ÇEKİLSİN Mİ?" / "İlan kapanır ve parça envanterine döner. Hiçbir şey kaybolmaz — istediğin fiyatla yeniden tezgâha koyabilirsin." + "GERİ ÇEK" | Kesinlik 2→8 · Güven | "You can't undo" yanlış: `:321-324` sonrası parça envantere döner. #35 ile çelişmemesi zorunlu |
| 36 | `TerminalCaravanView.swift:376` | "ON THE FLOOR." / "Your name is on the caravan's ledger now." | "TEZGÂHTA." / "Adın artık kervanın defterinde." | Arzu (bağ) | `CaravanLedgerLine` dünyasıyla tutarlılık |
| 37 | `ScoreHeading.swift:70-72` | GOLD çipi → `CurrencyPrimerSheet` | aynı | Kesinlik + Güven | Bakiye okuması satın-alma butonuna dönüşmemeli. **E4 inmeden inemez** |
| **E4** | `CurrencyPrimerSheet.swift:53` | birincil "Gold desk" → `pushPurchase(tab:.gold)` + ikincil metin bağlantı "Where Gold is earned" | "Gold tezgâhı" + "Gold nerede kazanılır" | zincir | Sheet'in bugün tek çıkışı `xmark` (`:34-38`); #11 ve #37 buraya iniyor. Kartlar ve başlık DEĞİŞMEZ — kanon zaten temiz (`en:971-974`) |
| **39** | `Inventory.swift:318,321,546,550,564` + `MerchantItems.swift:47-51` + `QuantumForgeView.swift:288,292,922,940,944,951,985,1008,1046` + `ItemDetailView.swift:50,120` + `TerminalCaravanView.swift:316-318,376` | tümü **ham EN `Text`** → yeni EN+TR `Localizable.strings` anahtarları | aynı | Hüküm 8 | Bu turdaki her metin değişikliği zaten bu satırlara dokunuyor; anahtarlaştırmadan yapılan düzeltme Hüküm 8'i **düzeltirken** ihlal eder |
| 38 | `CaravanBuyCard.swift` · `CaravanCardBase.swift` · `ProSearchView.swift` · `StoreItemMarketBuyModal.swift` | (metin işi yok — envanterden düşülür) | — | — | Dördü de hiçbir yerden instantiate edilmiyor (yalnız kendi `#Preview`'leri). Rapor ilk ikisini bulmuştu; diğer ikisi bu denetimde çıktı |

**Bağımlılıklar:** 37 ⇒ E4 · 35 ⇒ E3 · 7-D ⇒ 8 (`sellerId` parametresi) · 2 ⇒ `MerchantItems` imza değişikliği · 15 ⇒ `Inventory.swift:456-461` yorumunun da güncellenmesi.

**Değişmeyen `[ARAŞTIRILMADI]`:** raporun D1 (prod'da doktrin stoğu), D2 (`QUESTS_ENABLED`/`SEASON_ENABLED`), D3 (vendor'a bid), D4 (listeleme komisyonu), D5 (telemetri), D6 (`TierSystemTutorialView`/`ForgeTutorialView`), D7 (`getLocalizedPrice`) kalemlerinin **yedisi de geçerli**; hiçbiri bu turda kapanmadı. D6'ya **dördüncü** bir kalem eklenir: `CurrencyPrimerSheet` artık kavşak olduğuna göre `PnlInfoCard` gramerinin de aynı §6 titizliğiyle işlenmesi gerekir.

---


# GRUP · AYARLAR · ÇIKIŞ · HATA · BEKLEME

**1) HÜKÜM: **ŞARTLI ONAY****

## 4) NİHAİ UYGULANABİLİR LİSTE — yalnız denetimden GEÇEN kalemler

### 4.A — YAPISAL (önce bunlar; metin sonra)

| # | dosya:satır | değişiklik | eşik | gerekçe |
|---|---|---|---|---|
| S1 | `Settings.swift:197-201` | `Account & Security` kartına **"Sign out or delete your record"** satırı → `router.pushAccountInfo()` | AccountInfo ARZU **1→7** | `[KANIT]` `pushAccountInfo` yalnız `ProfileHeader.swift:24,31`'den (etiketsiz avatar/isim dokunuşu) çağrılıyor; Apple 5.1.1(v) bulunabilirlik |
| S2 | `Settings.swift:107,124,181,194,203,224` | 6 bölüm → **4 bölüm** (THE ROOM / WHAT REACHES YOU / THE RECORD / WHAT WE OWE YOU) | Settings KESİNLİK **2→7** | Hüküm #6 (≤3); `Visuals` ve `Account & Security` tek satırlık bölümler |
| S3 | `Settings.swift:260-268` + `:18,72` | Sürüm satırı **tıklanabilir** → `showAppVersion = true`; "Check for Updates" AppVersionSheet'e iner; **numeric App Store ID yoksa çizilmez** | Settings GÜVEN **5→7** | `[KANIT]` sheet ulaşılamaz + URL bundle-id ile kurulu (kalıcı ölü) |
| S4 | `ChooseLanguageView.swift:26-36` | Dokunuşa **`.confirmationDialog`** (misafir deseninin ikizi, `SwitchAccountSheet.swift:72-91`) | Dil KESİNLİK **0→8** | `[KANIT]` `:27`→`LanguageManager.swift:38-44`→`SceneDelegate.swift:36-43`→`AppCoordinator.swift:66-71` = **tam yeniden başlatma**, ekranda tek harf yok (hüküm #5) |
| S5 | `NotificationsSettingsView.swift:54-56` + `NotificationsPreferencesViewModel.swift:16,68` | `AuthGuardLine` ile üç durum (kaydediliyor / kaydedildi / düştü+retry) | Bildirim KESİNLİK **1→8** | `[KANIT]` hata alanı yalnız yazılıyor (`:40`, `:68`), **0 render satırı** |
| S6 | `NotificationsSettingsView.swift:66-69` + `:387-400` | Ekran açılışındaki çağrı **yalnız OKUR**; izin isteme ana anahtara taşınır **ve `.notDetermined` → `requestAuthorization`, `.denied` → iOS Ayarları** ayrımı yapılır | Bildirim GÜVEN **3→7** | `[KANIT]` bugün `.notDetermined` kullanıcıya "iOS Ayarları'na git" diyor — henüz var olmayan bir anahtarı gösteriyor |
| S7 | `UpdatePasswordView.swift:145` | **`router.pop()` SİLİNİR**; ekranda kalınır, yalnız "Current Password" temizlenip odaklanır | Şifre GÜVEN **1→8** | `[KANIT]` hata OK'i ekranı kapatıyor, üç alan gidiyor |
| S8 | `UpdatePasswordView.swift:194` | `error.localizedDescription` → `ErrorMapper.toAppError(error).localizedMessage` | Şifre KESİNLİK | `[KANIT]` `ErrorMapper.swift:33-35` `.wrongPassword` eşlemesi var ama atlanıyor |
| S9 | `AccountInfo.swift:229-241` | `buttonColors: [.colorSurfaceDark4, .colorError]` + `sheetHeight: 380` | Silme GÜVEN **2→9** | `[KANIT]` parametre geçilmiyor → yıkıcı buton marka birincil rengine (`colorPrimary1`) düşüyor; `DeleteItemSheet.swift:14,55-59,77-82` desteği hazır |
| S10 | `SwitchAccountSheet.swift:21-32` | Kayıtlı dala da onay (misafir `:72-91` deseni) — **yalnız UI katmanı; `SessionManager.signOut()` çağrısına dokunulmaz** | Çıkış GÜVEN **4→8** | `[KANIT]` misafirde onay var (`:25-28`), kayıtlıda anında çıkış (`:31-32`) |
| S11 | `IAPManager.swift:146-156` + `PurchaseScreen.swift:727-737` | `restorePurchases()` **sonuç döndürür** (`restored(n)` / `nothingToRestore` / `syncFailed` / `ownedByAnotherRecord`); dört ayrı alert. `handleIncoming` **imzası değişmez**, sayaç restore dalında local tutulur | Restore KESİNLİK **1→8**, GÜVEN **1→9** | `[KANIT]` `:737` koşulsuz `showRestoreDone = true`; `:150` sync hatası yalnız log; `:196-197` owned-by-other sessizce unfinished |
| S12 | `PurchaseScreen.swift:505, 1836, **2181**` | Üç dalda da `ErrorMapper.toAppError(error).localizedMessage` (`paymentTaken` dalı **aynen korunur**) | Hata GÜVEN **2→7** | `[KANIT]` ham `ASDErrorDomain` metni paywall'a düşebiliyor; `:2181` raporda YOKTU |
| S13 | `ErrorMapper.swift` `backendErrorMap` + `handleHTTPStatus:287-308` | **errorCode** `PRODUCT_NOT_DELIVERABLE` → `errors.backend.productNotDeliverable`; **ayrıca** `case 410` → `errors.http.gone` (nötr varsayılan) | Hata KESİNLİK | `[KANIT]` backend 410 dört yerde (`purchase.service.ts:247,358`, `subscription-purchase.service.ts:78`, `auth.controller.ts:459`), bugün hepsi `"An error occurred"` |
| S14 | `GlobalLoadingOverlayHost.swift:17` + `MainFlowRouter.swift:162,199` | Dört **rota-ailesi** notu bağlanır; kuşanılmış unvan **önceliği korunur** (`ReaderLoadingView.swift:73-79`) | Perde KESİNLİK **1→6** | `[KANIT]` `note:` mekanizması var, 46 rotanın hiçbirine bağlı değil |
| S15 | `UserViewModel.swift:446, 473` | İki **yeni `NSLocalizedString` anahtarı**, EN+TR aynı commit | Reauth GÜVEN **0→9** | `[KANIT]` **kaynağa gömülü Türkçe** — EN oyuncu hesabını silerken Türkçe hata okuyor. Hüküm #8 doğrudan ihlali |
| S16 | **YENİ** `SplashVideoView.swift:9-19, 29-38` | `AVPlayerItem` yok/`.failed` → `onFinished()` anında; **8 sn hard-cap timer** (`MainFlowRouter.swift:188-192` deseni) | Splash GÜVEN **0→8** | `[KANIT]` boş `AVPlayer()`'da `.AVPlayerItemDidPlayToEndTime` hiç ateşlenmez → `AppCoordinator.swift:280` koşulu asla geçmez → **kalıcı siyah ekran** |
| S17 | **YENİ** `MainFlowRouter.swift:494-496` | `MaintenanceView`'a `onRetry:` verilir (bugün `nil` → `MaintenanceView.swift:56` buton **hiç çizilmiyor**) | Bakım GÜVEN **1→7** | `[KANIT]` aynı bileşenin iki çağrısından yalnız biri (`AppCoordinator.swift:158`) onarılmış |
| S18 | **YENİ** `Settings.swift:95-101` | UpgradeBadge **yerinde kalır** (scroll dışı), `UserCard`'ın altına iner, tek satır kompakt | — | Near to Money: kartı ScrollView'a gömmek daima-görünür tek para yüzeyini kaybettirir |

### 4.B — METİN (EN + TR lock-step; hepsi dokuz hükümden geçti)

| dosya:satır / anahtar | yeni EN | yeni TR | eşik | gerekçe |
|---|---|---|---|---|
| `en.lproj:257` | `All Rights Reserved` | (TR doğru) | Settings GÜVEN | `[KANIT]` yazım hatası — referans/13 üçüncü hata |
| `Settings.swift:107` | `THE ROOM` | `ODA` | KESİNLİK | 4-bölüm; sözlük çakışması **yok** `[KANIT]` |
| `Settings.swift:135` | `Sound` / `Every hit answers.` | `Ses` / `Her vuruş cevap verir.` | ARZU | adsız anahtar sebepsizdir |
| `Settings.swift:151` | `Haptics` / `The room answers in your hand.` | `Titreşim` / `Oda avucunda cevap verir.` | ARZU | aynı |
| `Settings.swift:168` | `Ambience` / `The room keeps breathing between rounds.` | `Atmosfer` / `Oda turlar arasında nefes almayı sürdürür.` | ARZU | aynı |
| `Settings.swift:186` | `Graphics & Performance` / preset **+ ` · \(displayMaxHz) Hz`** | aynı | KESİNLİK | gerçek spec, `GraphicsSettingsView.swift:118-122` verisi |
| yeni bölüm | `WHAT REACHES YOU` | `SANA ULAŞAN` | KESİNLİK | 4-bölüm |
| `Settings.swift:114-116` | `Language` / `Türkçe · restarts the game` | `Dil` / `English · oyunu yeniden başlatır` | Dil KESİNLİK | bedeli dokunmadan önce söyle |
| `Settings.swift:194` | `THE RECORD` | `KAYIT` | KESİNLİK | oyunun kendi kelimesi (`en:1072,1081,1085`) |
| **YENİ** Settings satırı (S1) | `Sign out or delete your record` / `Two doors. Only one comes back.` | `Çıkış yap ya da kaydını sil` / `İki kapı. Yalnız biri geri dönüyor.` | AccountInfo ARZU | kapı görünür olmalı |
| `Settings.swift:203+224` | `WHAT WE OWE YOU` | `SANA BORCUMUZ` | KESİNLİK | iki okuma bölümü tek bölüm |
| `Settings.swift:211` | `Disclaimer` / `Virtual currencies. No real money. Read it again any time.` | `Bilgilendirme` / `Sanal para birimleri. Gerçek para yok. İstediğin an tekrar oku.` | GÜVEN | SIMULATED çerçevesi |
| `Settings.swift:239,246` | `Write to us` / `Copied — we read every one.` | `Bize yaz` / `Kopyalandı — hepsini okuyoruz.` | GÜVEN | — |
| **Dil onayı** (S4) | başlık `Restart in Türkçe?` · gövde `The game reopens from the top. Your record, your streak and your items are untouched.` · onay `Restart in Türkçe` · iptal `Stay in English` | `English ile yeniden başlatılsın mı?` · `Oyun baştan açılır. Kaydın, serin ve eşyaların olduğu gibi kalır.` · `English ile başlat` · `Türkçe'de kal` | KESİNLİK **0→8** | ⭐ tetikleyici gövde cümlesi |
| **Dil perdesi** notu | `RELEARNING THE TONGUE` | `DİL YENİDEN ÖĞRENİLİYOR` | KESİNLİK | mevcut `note:` |
| `NotificationsSettingsView.swift:266` | `WHAT'S WORTH A BUZZ` | `TİTREŞMEYE DEĞER OLAN` | ARZU | kimlik dili |
| `:278` System | `Account, security, and anything that touches your record.` | `Hesap, güvenlik ve kaydına dokunan her şey.` | ARZU **3→6** | — |
| `:280` MarketPlace | `Someone bought your listing, or one you watched moved.` | `Listelemen satıldı ya da izlediğin bir ilan hareket etti.` | ARZU | — |
| `:282` Trade | `A position of yours hit take-profit, stop-loss, or liquidation.` | `Pozisyonlarından biri kâr-al, zarar-durdur ya da tasfiyeye ulaştı.` | ARZU | — |
| `:284` Marketing | `New seasons, new packs. Off by default is fine — nothing in the game is gated behind this.` | `Yeni sezonlar, yeni paketler. Kapalı bırakman sorun değil — oyunda hiçbir şey buna bağlı değil.` | ARZU | ⭐ tetikleyici · **DOĞRULANDI** `[KANIT]` backend'de MARKETING'e bağlı ödül/kapı yok |
| `:286` Social | `Someone joined your Order, or your name moved on a board.` | `Order'ına biri katıldı ya da adın bir panoda kımıldadı.` | ARZU | — |
| bölüm ayrımı (yeni) | `Delivered by your phone` / `Delivered by us` | `Telefonun teslim eder` / `Biz teslim ederiz` | KESİNLİK | dört sistem tek yüzeyde |
| kayıt geri bildirimi (S5) | `Saving your choices…` / `Saved. This is what gets through now.` / `We couldn't save that — your old settings are still in force. Tap to retry.` | `Seçimlerin kaydediliyor…` / `Kaydedildi. Artık geçenler bunlar.` / `Bunu kaydedemedik — eski ayarların hâlâ geçerli. Tekrar denemek için dokun.` | KESİNLİK **1→8** | ARIZA YASASI 3 parça |
| `:87` / `:96` | `iOS is holding the door` / `This switch lives in iOS Settings, not here. Open it, allow notifications, and come back — your topics are already saved.` | `Kapıyı iOS tutuyor` / `Bu anahtar burada değil, iOS Ayarları'nda. Aç, bildirimlere izin ver ve geri dön — konuların zaten kayıtlı.` | GÜVEN | **TR bugün YOK** `[KANIT: grep 0/0]` |
| `:296-300` bekleme | `Reading your preferences…` | `Tercihlerin okunuyor…` | KESİNLİK | isimsiz bekleme |
| `GraphicsSettingsView.swift:114/217/365` | `THE PANEL` / `HOW HARD IT RUNS` / `WHAT YOU KEEP` | `PANEL` / `NE KADAR ZORLUYOR` / `NEYİ TUTUYORSUN` | GÜVEN **2→6** | **hüküm #8** — `"Display"`, `"Quality Preset"`, `"Effects"` standalone anahtar olarak iki dilde de YOK `[KANIT]` |
| `:118/:121/:127` | (aynı) | `TAZELEME TAVANI` / `NATİF PANEL` / `Kare Hızı Sınırı` | GÜVEN | hüküm #8 |
| `:415` footerNote | (aynı — dokunulmaz) | `Kare hızı sınırı ve render ölçeği yalnız sürekli çalışan atmosfer katmanlarını yönetir. Tek atışlık kutlamalar, arayüz geçişleri ve dokunuşlar sistemin kendi zamanlamasıyla çalışır ve her zaman anında cevap verir.` | GÜVEN | ekranın dürüstlük sözleşmesi TR'de de konuşmalı |
| `UpdatePasswordView.swift:88/91/95` | `A stronger key` / `Six characters is the floor, not the goal. Mix letters, numbers and symbols.` / `Leave your birthday and your name out of it — those are the first two guesses anyone makes.` | `Daha sağlam bir anahtar` / `Altı karakter taban, hedef değil. Harf, rakam ve sembolü karıştır.` / `Doğum tarihini ve adını dışarıda bırak — herkesin ilk iki tahmini onlar.` | KESİNLİK | `:163`'teki 6-karakter kuralı metinle uyumlanır |
| `:136/:141` | `New key. Old one is dead.` / `Your password is changed. Anyone holding the old one is locked out.` | `Yeni anahtar. Eskisi öldü.` / `Şifren değişti. Eskisini elinde tutan artık dışarıda.` | GÜVEN | `:191` `.win` sesi metinle karşılanmalı |
| `:143/:148` (yanlış şifre) | `That key didn't turn` / `Your current password didn't match. Nothing was changed — your old password still works. Try it again, or reset it from the sign-in screen.` | `O anahtar dönmedi` / `Mevcut şifren eşleşmedi. Hiçbir şey değişmedi — eski şifren hâlâ çalışıyor. Tekrar dene ya da giriş ekranından sıfırla.` | GÜVEN **1→8** | ⭐ tetikleyici; "nothing changed" burada **kanıtlı** (reauth reddi = mutasyon yok) |
| `:148` (ağ/sunucu dalı) | `We couldn't reach the registry. Your password was not changed — the old one still works. Try again in a moment.` | `Kayıt defterine ulaşamadık. Şifren değişmedi — eskisi hâlâ çalışıyor. Birazdan tekrar dene.` | GÜVEN | S8 ayrımı |
| `:117-119` bekleme | `Turning the key…` | `Anahtar çevriliyor…` | KESİNLİK | — |
| `AccountInfo.swift:168/171` | `Sign out or delete your record` / **`One ends the session. One ends the record.`** | `Çıkış yap ya da kaydını sil` / `Biri oturumu bitirir. Biri kaydı.` | KESİNLİK | R10 — üç yüzey üç satır |
| `AccountInfo.swift:308` | `We fell, not you` | `Biz düştük, sen değil` | GÜVEN **5→8** | İtiraf ailesi (Aşama 5) |
| `AccountInfo.swift:321` | `Your record is still standing` | `Kaydın hâlâ ayakta` | GÜVEN | aynı |
| iki alert'e 2. buton | `Write to us` (e-posta kopyalar) | `Bize yaz` | GÜVEN | `Settings.swift:229-236` deseni |
| `SwitchAccountSheet` başlık (yeni) | **`Choose the door`** / `One you can walk back through.` | `Kapıyı seç` / `Birinden geri yürüyebilirsin.` | KESİNLİK **2→8** | R10 |
| `:34` | `Sign out` / `Your record stays. Sign back in and everything is where you left it.` | `Çıkış yap` / `Kaydın kalır. Tekrar gir, her şey bıraktığın yerde.` | KESİNLİK | ⭐ tetikleyici |
| `:51` | `Delete my record` / `Permanent. Your streak, your items and your name are gone.` | `Kaydımı sil` / `Kalıcı. Serin, eşyaların ve adın gider.` | KESİNLİK | oyunun kendi sözlüğü |
| kayıtlı çıkış onayı (S10) | `Sign out?` / `Your record stays exactly as it is. You'll need your e-mail and password to come back.` / `Sign out` / `Stay` | `Çıkılsın mı?` / `Kaydın olduğu gibi kalır. Geri dönmek için e-postan ve şifren gerekecek.` / `Çıkış yap` / `Kal` | GÜVEN **4→8** | — |
| `AccountInfo.swift:230` | `Delete your record` | `Kaydını sil` | — | — |
| `en:1012` `account.delete.confirm.body` | `This erases your record for good: your streak, your items, your name and your place on the boards. There is no way back and no copy kept.` | `Bu, kaydını kalıcı olarak siler: serin, eşyaların, adın ve panolardaki yerin. Geri dönüş yok, hiçbir kopya tutulmaz.` | KESİNLİK **6→9** | ⭐ tetikleyici (geri yönlü, bilerek) |
| `en:1037` `subscriptionWarning` | `Deleting your record does NOT cancel an active subscription. Cancel it first in Settings → Apple ID → Subscriptions, or Apple keeps charging you.` | `Kaydını silmek aktif aboneliği İPTAL ETMEZ. Önce Ayarlar → Apple Kimliği → Abonelikler'den iptal et, yoksa Apple ücret almaya devam eder.` | GÜVEN | ayrılırken bile parasından koru; tr:1109 lock-step |
| `AccountInfo.swift:239` / iptal | `Delete it` / `Keep my record` | `Sil` / `Kaydımı tut` | GÜVEN **2→9** | `[KANIT]` bugün `"Apply"` |
| `AccountInfo.swift:267,285` + `OAuthReauthSheet.swift:22,27` | `Prove it's you` / `This gate isn't in your way — it's between your record and anyone who picks up your phone. One last check, then it's done.` | `Sen olduğunu kanıtla` / `Bu kapı senin önünde değil — kaydınla telefonunu eline alan biri arasında. Son bir kontrol, sonra bitiyor.` | ARZU **4→6** | ⭐ tetikleyici |
| **yeni** `errors.auth.reauthFailed` (`UserViewModel.swift:446`) | `We couldn't confirm it was you. Your record is untouched — nothing was deleted. Try once more.` | `Sen olduğunu doğrulayamadık. Kaydına dokunulmadı — hiçbir şey silinmedi. Bir kez daha dene.` | GÜVEN **0→9** | hüküm #8; "nothing deleted" **kanıtlı** (reauth başarısız → `deleteFirebaseAccount` çağrılmıyor, `UserViewModel.swift:443-446`) |
| **yeni** `errors.auth.reauthWrongPassword` (`:473`) | `That password didn't match. Your record is untouched — nothing was deleted.` | `O şifre eşleşmedi. Kaydına dokunulmadı — hiçbir şey silinmedi.` | GÜVEN | aynı |
| `OAuthReauthSheet.swift:101` | `That check didn't go through. Your record is untouched — nothing was deleted.` | `Kontrol tamamlanamadı. Kaydına dokunulmadı — hiçbir şey silinmedi.` | GÜVEN | ham hata + çeviri yok |
| `OAuthReauthSheet.swift:48/64/76` | (aynı) / buton içi `Checking…` | `Apple ile doğrula` / `Google ile doğrula` / `Kontrol ediliyor…` | GÜVEN | TR yok |
| `errors.auth.unknown` en:315 | `Something on our side gave out. We can't confirm whether it went through — check the screen, then try again.` | `Bizim tarafta bir şey verdi. Geçip geçmediğini doğrulayamıyoruz — ekrana bak, sonra tekrar dene.` | KESİNLİK | R4 |
| `errors.backend.unknown` en:318 | `We don't have a name for this one yet. Check your balance before you retry, and write to us if it holds.` | `Buna henüz bir ad koyamadık. Tekrar denemeden önce bakiyene bak; sürerse bize yaz.` | KESİNLİK | R4 |
| `errors.backend.internal` en:323 | `Our side stumbled mid-way. We can't confirm whether it landed — refresh before you try again.` | `Bizim taraf yolun ortasında tökezledi. Oturup oturmadığını doğrulayamıyoruz — tekrar denemeden önce yenile.` | KESİNLİK | R4 |
| `errors.backend.expiredToken` en:324 | `Your session timed out. Your record is exactly where you left it — sign back in.` | `Oturumun zaman aşımına uğradı. Kaydın tam bıraktığın yerde — tekrar gir.` | KESİNLİK | GEÇTİ (token süresi mutasyon üretmez) |
| `errors.http.badRequest` en:346 | `The app sent something the server didn't recognise. Nothing was changed — update the app if this keeps happening.` | `Uygulama, sunucunun tanımadığı bir şey gönderdi. Hiçbir şey değişmedi — sürerse uygulamayı güncelle.` | KESİNLİK | GEÇTİ (400 = şema kapısında red) |
| `errors.http.notFound` en:349 | `That isn't there any more. Go back and open it again — the list you're looking at is stale.` | `Orası artık yok. Geri dön ve tekrar aç — baktığın liste eskimiş.` | KESİNLİK | R5 |
| `errors.http.conflict` en:350 | `This didn't go through: the state changed before we got there. Look again — the numbers on your screen may be stale.` | `Bu geçmedi: biz varmadan durum değişti. Tekrar bak — ekrandaki sayılar eskimiş olabilir.` | KESİNLİK | R3 |
| `errors.http.tooManyRequests` en:351 | `Too fast, even for you. Nothing was changed — wait a beat and go again.` | `Senin için bile fazla hızlı. Hiçbir şey değişmedi — bir an bekle ve tekrar git.` | KESİNLİK | 429 = kapıda red |
| `errors.http.serverError` en:352 | `We're down for a beat, not for the night. Refresh in a moment — if it landed, you'll see it.` | `Bir an düştük, bütün gece değil. Birazdan yenile — oturduysa görürsün.` | KESİNLİK | R4 |
| `errors.http.unknown` en:353 | `That didn't come back, and we can't tell you why yet. Check the screen before you go again.` | `Bu geri dönmedi ve nedenini henüz söyleyemiyoruz. Tekrar gitmeden önce ekrana bak.` | KESİNLİK | R4 |
| `errors.api.decoding` en:357 | `The server answered in a way this version can't read. Whatever it did is on our side — update the app and check again.` | `Sunucu, bu sürümün okuyamadığı bir cevap verdi. Ne yaptıysa bizim tarafta duruyor — uygulamayı güncelle ve tekrar bak.` | KESİNLİK | R4 |
| `errors.api.emptyResponse` en:358 | `The server answered with nothing. We can't confirm it landed — check again before you retry.` | `Sunucu boş cevap verdi. Oturduğunu doğrulayamıyoruz — tekrar denemeden önce kontrol et.` | KESİNLİK | R4 |
| **yeni** `errors.backend.productNotDeliverable` | `This one isn't deliverable right now. If Apple took payment, it stays in the queue and completes by itself — nothing is lost.` | `Bu şu anda teslim edilemiyor. Apple ödemeyi aldıysa işlem kuyrukta kalır ve kendiliğinden tamamlanır — hiçbir şey kaybolmaz.` | KESİNLİK | R2 · `[KANIT]` `purchase.service.ts:242-247` |
| **yeni** `errors.http.gone` (410 varsayılan) | `That one is closed now. Start it again from the top.` | `Bu artık kapalı. Baştan tekrar başlat.` | KESİNLİK | R2 · `auth.controller.ts:459` |
| **restore** `restored(n)` | `Restored — \(n) found` / `\(n) purchase(s) are back on your record. Subscriptions show as ACTIVE and any pending delivery is queued.` | `Geri geldi — \(n) bulundu` / `\(n) satın alma kaydına geri döndü. Abonelikler AKTİF görünür, bekleyen teslimat kuyrukta.` | KESİNLİK **1→8** | S11 |
| **restore** `nothingToRestore` | `Nothing to restore` / `This Apple ID has no purchases from us. If you paid with a different Apple ID, sign in with that one and try again.` | `Geri yüklenecek bir şey yok` / `Bu Apple Kimliği'nde bizden bir satın alma yok. Başka bir Apple Kimliği ile ödediysen onunla giriş yapıp tekrar dene.` | KESİNLİK | ⭐ tetikleyici |
| **restore** `syncFailed` | `We couldn't reach the App Store` / `Nothing was lost. Your purchases are held by Apple, not by us — try again when you're back online.` | `App Store'a ulaşamadık` / `Hiçbir şey kaybolmadı. Satın alımların bizde değil Apple'da duruyor — bağlantın gelince tekrar dene.` | GÜVEN | `[KANIT]` `IAPManager.swift:150` |
| **restore** `ownedByAnotherRecord` | `That subscription is on another record` / `On our side this subscription is tied to a different account. Sign in with that one, or write to us and we'll sort it.` | `O abonelik başka bir kayıtta` / `Bizim tarafta bu abonelik başka bir hesaba bağlı. O hesapla gir ya da bize yaz, çözelim.` | GÜVEN **1→9** | R6 · `[KANIT]` `IAPManager.swift:196-197` |
| `PurchaseScreen.swift:741` | `Asking Apple…` | `Apple'a soruluyor…` | KESİNLİK | isimsiz bekleme |
| **yeni** `offline.title` / `offline.body` (`AppCoordinator.swift:159-160`) | `The road went dark` / `We lost the line, not your record. Anything that reached us is safe; whatever you were mid-way through will need one more go. Get back on Wi-Fi or data and knock again.` | `Yol karardı` / `Hattı kaybettik, kaydını değil. Bize ulaşan her şey güvende; yarıda kalan neyse bir kez daha gerekecek. Wi-Fi ya da mobil veriye dön ve tekrar kapıyı çal.` | GÜVEN **1→7** | R7 · `[KANIT]` iki dize iki dilde de YOK · ⭐ tetikleyici |
| `MaintenanceView.swift:74` | `Knock again` | `Tekrar çal` | ARZU | marka dili |
| `MaintenanceView.swift:66` | `Still nothing. Your record is still safe — check Wi-Fi or mobile data and knock again.` | `Hâlâ yok. Kaydın hâlâ güvende — Wi-Fi ya da mobil veriyi kontrol et ve tekrar çal.` | KESİNLİK | — |
| `MaintenanceView.swift:17-19` | `We're working on the road` / `Scheduled maintenance. Your record is untouched — knock again in a few minutes and we'll let you through.` | `Yol üzerinde çalışıyoruz` / `Planlı bakım. Kaydına dokunulmadı — birkaç dakika sonra tekrar kapıyı çal, seni içeri alacağız.` | GÜVEN | EK-EKRAN B · "shortly" ölçülemez vaat (hüküm #5) |
| perde notları (S14) | `OPENING THE STORE` / `READING YOUR RECORD` / `COUNTING WHAT YOU CARRY` / `CALLING THE BOARDS` | `MAĞAZA AÇILIYOR` / `KAYDIN OKUNUYOR` / `TAŞIDIKLARIN SAYILIYOR` / `PANOLAR ÇAĞRILIYOR` | KESİNLİK | ⭐ tetikleyici |
| `GuestEntryView.swift:101` / `StartView.swift:214` | (EN korunur) | `KAPI AÇILIYOR` / `KAYDIN DÖVÜLÜYOR` | — | `[KANIT]` ikisi de çevirisiz |
| **yeni** splash notları (S16) | `THE ROAD IS OPENING` / `We're slower than usual tonight. Your record is untouched — tap to go in anyway.` | `YOL AÇILIYOR` / `Bu gece her zamankinden yavaşız. Kaydına dokunulmadı — yine de girmek için dokun.` | Splash GÜVEN **0→8** | EK-EKRAN A · ⭐ tetikleyici |
| **yeni** AppVersionSheet (EK-C) | `What you're running` / `Tell us these three when you write.` / `Copy all three` → `Copied — paste it into your message.` | `Ne çalıştırıyorsun` / `Bize yazarken bu üçünü söyle.` / `Üçünü de kopyala` → `Kopyalandı — mesajına yapıştır.` | ARZU **0→4** | EK-EKRAN C |
| `AppVersionSheet.swift:33/51/69` | (aynı) | `Sürüm` / `Yapı Numarası` / `Platform` | GÜVEN | hüküm #8 |

### 4.C — YAYIN ÖNCESİ ZORUNLU ÜÇ TEST (bunlar geçmeden ilgili kalem gitmez)
1. **`SplashVideoView` kilidi** — `v3.mp4` bundle'dan geçici çıkarılıp soğuk açılış; siyah ekranda kalıyorsa S16 **BLOKER** sınıfına yükselir.
2. **`pushMaintenance` canlı mı** — çağıran yoksa EK-EKRAN B kalemi ölü-kod temizliğine iner.
3. **TR taşma** — iPhone SE (375pt), TR dili: `SwitchAccountSheet` 180→280pt, `DeleteItemSheet` 300→380pt, `GraphicsSettingsView:118-122` mono `specRow` etiketleri.

### 4.D — KALAN `[ARAŞTIRILMADI]`
- Bu grubun dört yüzeyinde telemetri yok (altyapı VAR; beş olay uzatılacak: `settings_row_tap` · `signout_entry_source` · `error_shown(key)` + 60 sn terk · `offline_shown` + 5 dk dönüş · `restore_result`). Eşiklerin `[KANIT]`a dönmesi buna bağlı.
- Oyuncu görüşmesi (CIA) yapılmadı — Ekran 2/3/7/13'ün ARZU/GÜVEN puanları `[HİPOTEZ]` kalır.
- Soğuk açılışta çevrimdışı + `savedViewController` etkileşimi cihazda koşturulmadı.

---


# GRUP · SATILAN İÇERİKLER — para yüzeylerinin tamamı

**1) HÜKÜM — **ŞARTLI ONAY****

# 4) NİHAİ UYGULANABİLİR LİSTE — denetimden GEÇEN kalemler

🔴 = submission bloklayıcı · 🟡 = eşik hareketi · Ⓤ = ürün/kod kararı gerektirir · satır numaraları **doğrulanmış** hâlleridir.

| # | dosya:satır | yeni EN | yeni TR | eşik | gerekçe |
|---|---|---|---|---|---|
| 🔴1 | `PurchaseScreen.swift:646` | `Every item and both function masters, handed over at Paragon +0. Month two returns to Standard — that line is below, unhidden.` | *(EN-kanonik yüzey)* | Kesinlik 1→7 · Güven 2→7 | **Hüküm 4.** `grep -rn "capacity" src/` = **0 sonuç** — "Market Capacity" karşılıksız vaat. "840" kodda yok. "climbing" zahmetsizlik. Yeni cümle `tier-grant.config.ts:160-163` + `:174` ile doğrulanır. |
| 🔴2 | `PurchaseScreen.swift:612` | `The full base set, forged and handed over. What it does not hand over is the streak — that is still 14 days at the wheel.` | *(EN-kanonik)* | Kesinlik 2→7 | **Hüküm 1 + 4.** "378" grep: 0. "14" [KANIT] `mission.progress.service.ts:10, :63`. Ayrıca dosyanın **kendi denetim notu** `:564-565` "oyun 'grind' diye ÇERÇEVELENMEZ" derken `:612` "streak grinding" yazıyor — dosya kendini yalanlıyor. |
| 🔴3 | `PurchaseScreen.swift:681` | `Every item and every master, handed over at Paragon +0. The endgame set.` | *(EN-kanonik)* | Kesinlik 3→6 | **Hüküm 1 + 4.** Ⓤ Katalog §2.2: kalemin geleceği The Reader kararı; bu geçici zorunlu düzeltmedir. |
| 🔴4 | `PurchaseScreen.swift:580` | `The smallest real commitment. One item, six scrolls, a thousand Gold — delivered once, on day one.` | *(EN-kanonik)* | Kesinlik 4→7 | **Hüküm 4.** Basic paidTier 1; `mission.progress.service.ts:62-63` yalnız tier 2-3'ü kapsar → "14 days" Basic için dayanaksız. *(R7: raporun "yarın dönmek için bir sebep" kuyruğu karşılıksız, çıkarıldı.)* |
| 🔴5 | `PurchaseScreen.swift:629, :664, :698` | *(üç `grindSkipLine` da kaldırılır)* | — | Güven +4 | **R5.** Üçü de `VIPStatusView:386`'yı aynı mekanizmayla yalanlıyor. `SubscriptionCompareStrip.swift:9-10` satılan şeyi kendi yorumunda "GRIND ATLAMA" diye tanımlıyor. Keyfî ayrım kalkar. |
| 🔴6 | `VIPStatusView.swift:386` | `VIP rank is cosmetic and comfort — it is earned by playing, and it buys no score.` | `VIP rütbesi kozmetik ve konfordur — oynayarak kazanılır ve hiçbir skor satın almaz.` | Güven 2→7 | **Hüküm 9.** Zincir tam doğrulandı: `tier-grant.config.ts:166` OMEGATSU_MASTER lvl10 → `lfa.service.ts:181-182` `mugetsuMultiplier` → `lfa.redis.ts:64,122-124` `comboMultiplier` → `bestScore` → `leaderboard.service.ts:258`. İddia kapsamı doğrulanabilir sınıra çekilir; Kova-1/3 inince eski cümle geri gelir. |
| 🔴7 | `HighwayPassView.swift:730` | `Season 1 closes soon. What you have already earned does not burn when it ends.` | `Sezon 1 yakında kapanıyor. Zaten kazandığın şey, sezon bitince yanmaz.` | Güven 4→8 | **R1.** Raporun iki-dallı önerisi FALSE (`season.service.ts:339-350` track-agnostik). Ⓤ **Ship koşulu:** `getSeasonHome:185` `active ?? archived[0]` arşivi aktif sezonun yanında da sunmalı; yoksa cümle Sezon 2'nin ilk günü yalana döner. |
| 🔴8 | `CaravanSection.swift:431, :436` + `tr.lproj:476` | `Sealed.` / `The market is not open. Items come from drops — free, for everyone, right now.` | `Mühürlü.` / `Pazar açık değil. Item'lar drop'lardan gelir — ücretsiz, herkese, şu anda.` | Güven 3→6 | **Hüküm 5.** "Coming soon" ×2, tarih yok, taahhüt yok. Aynı dosyada `:455-460` doğru boş durumu zaten var — desen kopyalanır. |
| 🔴9 | `VIPStatusView.swift:399, :402` | `Sealed.` / `The VIP hall is not open. When it is, your lifetime points will already be counted.` | `Mühürlü.` / `VIP salonu açık değil. Açıldığında ömür boyu puanların çoktan sayılmış olacak.` | Güven +2 | **Hüküm 5.** İkinci cümle [KANIT]: `lifetimePoints` VIP karanlıkken de birikir (`:288-291` ZERO LAW dalı). |
| 🔴10 | `PurchaseScreen.swift:770, :1892` | `paymentTaken ? "Payment received" : "Purchase not completed"` | `paymentTaken ? "Ödemen alındı" : "Satın alma tamamlanmadı"` | Güven 2→8 | **E-3.** Hardcoded `"Purchase Error"` başlığı, `en.lproj:1107` gövdesini ("hiçbir şey kaybolmaz") yalanlıyor. Hüküm 8 + §7 tarama 3. Ayrıca `:507` error sesi `paymentTaken` dalında çalmaz. |
| 🔴11 | `PurchaseScreen.swift:773, :1895` | `Purchase not completed — nothing was charged.` | `Satın alma tamamlanmadı — hiçbir ücret alınmadı.` | Güven +3 | Hardcoded `"Something went wrong."` yerine `en.lproj:293`'ün kanıtlı deseni; lokalize anahtar olarak eklenir. |
| 🔴12 | `PurchaseScreen.swift:2107, :2121` | içerik boşsa `lines: []` + altyazı `Unlocked on this account.`; HP Premium için `Premium lane open — claim your earned tiers.` | `Bu hesapta açıldı.` / `Premium şerit açık — kazandığın tier'ları topla.` | Güven 3→8 | **E-2 [KANIT]:** `dynamicPackContentsLine` `gold:0, itemsJson:[]` için `""` döner, `PurchaseSuccessBadge:43` `[""]`'i dolu sayar → $4.99 teslim töreni boş satır + **yanlış** `"Items added to inventory."`. |
| 🟡13 | `PurchaseScreen.swift:628` | *(ribbon kaldırılır)* | — | Güven 4→7 | **Hüküm 4.** `prisma/schema.prisma:1234-1249` `SubscriptionPlan`'da popülerlik/satış alanı **yok**. Kanıtsız sosyal kanıt. |
| 🟡14 | `PurchaseScreen.swift:663` | *(ribbon kaldırılır)* | — | Güven 2→6 | **Hüküm 4.** Pro 100.000/8,99 = **11.123** Gold/$ · Ultimate 10M/44,99 = **222.272** Gold/$ · `gold_tier3` 25.000/9,99 = **2.503**. Kendi kataloğunda "BEST VALUE" değil. |
| 🟡15 | `SubscriptionCompareStrip.swift:33` | `["1","All Std","Paragon","Paragon"]` | *(sayısal)* | Kesinlik 3→7 | **Hüküm 4.** Pro firstGrant equipment `tier-grant.config.ts:160-163` ≡ Ultimate `:186-189` **birebir aynı liste.** "Paragon+" diye bir şey yok. |
| 🟡16 | `SubscriptionCompareStrip.swift:33` altı (yeni satır) | `Row("Month 2 gear", ["—","All Std","All Std","Paragon"], highlightLast: false)` | *(sayısal)* | Kesinlik +3 · Güven +2 | [KANIT] Basic monthly `[]` (`:128`) · Premium `bundle(ALL_BASE,0,1)` (`:148`) · Pro `bundle(ALL_BASE,0,1)` (`:174`) · Ultimate `bundle(…,10)` ×2 (`:202-205`). **Bu gerçek zaten `SubscriptionTutorialView:33,41,49`'da doğru yazılı** — bir tık ötedeki doğruyu vitrine taşıyor. |
| 🟡17 | `SubscriptionCompareStrip.swift:32` | label `Every month` → `Month 2+` | `2. aydan` | Kesinlik +1 | Bugünkü etiket "her ay ALTI" okunmasına açık; katalog §2.1'in iki-blok kararının şeritteki karşılığı. |
| 🟡18 | `SubscriptionCompareStrip.swift:35` | *(satır Kova-1/3 kararına kadar çıkar)* | — | Güven +3 | **R5.** "LFA buff" satırı satılan gücü tabloya yazıyor ve `:71-73` `highlightLast` ile Ultimate'te **parlatıyor**. `VIPStatusView:386` ile aynı çelişki, üstelik vurgulanmış hâli. |
| 🟡19 | `SubscriptionCompareStrip.swift:98` | **BİREBİR KALIR** | `MAX'a tırmanış 316-640 günlük seri demektir. Ultimate teçhizatı ilk gün verir — tırmanış senin kalır.` | — | Grubun en iyi cümlesi; TR bugün yok. Sayılar [KANIT] `mission.progress.service.ts:8-9`. |
| 🟡20 | `PurchaseScreen.swift:656` | `Every base Item at Standard +0 — 1x each (not Paragon)` | *(EN-kanonik)* | Kesinlik +3 | [KANIT] `bundle(ALL_BASE_EQUIPMENT_CODES, 0, 1)` — `tier-grant.config.ts:174`; level 0 = Standard (`:14`). Teknik doğru, okunuşta 1. ayın Paragon'uyla aynı. |
| 🟡21 | `PurchaseScreen.swift:940` altı (yeni parametre) | `Month two onward: 200 Gold + 3 scrolls. Smaller than the first — read it before you subscribe.` | *(EN-kanonik)* | Arzu −1 · Güven +4 | Katalog §2.1 "azalan koli" hükmü. [KANIT] `tier-grant.config.ts:125-129`: 200 Gold, 2 Boost + 1 Copy. Arzu kaybının karşılığı düşen güven eşiğidir (referans/04). |
| 🟡22 | `PurchaseScreen.swift:1779` | *(satır kaldırılır)* | — | Güven 5→7 | **Hüküm 1** — "head start" adıyla yasaklı. `seed-starter-pack-499.ts:33` bunu zaten "anlatı, item değil" diye işaretlemiş. |
| 🟡23 | `PurchaseScreen.swift:1762` | `One blade, six scrolls. Enough to survive your first forge — not enough to skip it.` | *(EN-kanonik)* | Kesinlik +2 · Güven +2 | **Hüküm 4** — paket Gold vermiyor (`seed-starter-pack-499.ts:47` `gold: 0`), forge Gold istiyor → "Everything you need" fazla-vaat. |
| 🟡24 | `PurchaseScreen.swift:1776` | `Chaos Blade — Standard +0, ready to forge` | *(EN-kanonik)* | Kesinlik +1 | Ham `(ITM_001)` oyuncuya gösterilmez (kanonik isim sözlüğü). **Aynı ihlal `SubscriptionTutorialView:24`'te de var — birlikte iner.** |
| 🟡25 | prod `PackDefinition` `season_launch_1__premium_pass`.`description` **+** `bind-season-premium.sh:22` `update` dalına `description` eklenmesi | `Opens the top lane for Season 1. 17,400 Gold across 50 tiers, 11 Boost Scrolls, 8 Copy Scrolls, one Chaos Blade — claimed as you climb, not handed over.` | *(EN-kanonik)* | **Kesinlik 0→7** | **R3.** Kart gövdesi bugün BOŞ (`:29` `gold:0, itemsJson:[]` → `PurchaseScreen:2055-2065` hiçbir satır çizmiyor). Script'i düzeltmek yetmez — mevcut satır `update:{active, appleProductId}` dalına düşer. |
| 🟡26 | `PurchaseScreen.swift` HP Premium kartı (yeni satır) | `The lane you buy does not close. What you earn on it does not burn when the season ends.` | *(EN-kanonik)* | Güven 3→8 | K1 sözleşmesi, `e385c57` ile **canlı** ama hiçbir ekranda yazmıyor. Ⓤ #7 ile aynı arşiv-görünürlük koşuluna bağlı. |
| 🟡27 | `PurchaseScreen.swift` HP Premium kartı (yeni satır) | `One-time for Season 1 · restores on any device with your Apple ID.` | *(EN-kanonik)* | Güven eşiği −2 | Non-Consumable kararı `docs/asc-product-metadata.md:556`'da var, ekranda yok. Garanti güveni yükseltmez, **eşiği düşürür** (referans/04). |
| 🟡28 | `PurchaseScreen.swift:2225` | `Base chance per 3.7s Omegatsu. Combo raises it.` | *(EN-kanonik)* | Kesinlik +2 | [KANIT] `lfa.waterfall.ts:19-24, :43-50` `applyComboBonus`. Yüzey **canlı** (`:713`). Sayı büyütmeden kesinlik yükseltir. |
| 🟡29 | `PurchaseScreen.swift:2374-2375` | `0.0999% — any item at Standard +0` / `0.0099% — a Paragon item` | *(EN-kanonik)* | — *(hijyen)* | **R4.** `lfa.config.ts:17-21` tabloyu doğruluyor; "Paragon 1000" var olmayan tier (`tier-grant.config.ts:16`: 1010 = Ancient). Eşik iddiası yok — yüzey bugün erişilemez. |
| 🟡30 | `PurchaseScreen.swift:2363-2366` | `Basic: 1,000 Gold, one item, six scrolls — then 200 Gold a month.` · `Premium: the full base set + APS Master — then 2,000 Gold and the base set again.` · `Pro: everything at Paragon +0 + two masters — month two returns to Standard.` · `Ultimate: everything at Paragon +0 + four masters.` | *(EN-kanonik)* | — *(hijyen)* | **R4.** "1260" grep: **0 sonuç**; dördü de zahmetsizlik çerçevesi. Yeni satırlar `tier-grant.config.ts:114-211`'den doğrulanır. |
| 🟡31 | `PurchaseScreen.swift:2376` | **BİREBİR KALIR** | `Abonelik teçhizatı ilk gün verir — disiplin hâlâ senin kazanacağın şey.` | — | Grubun ikinci en iyi cümlesi. |
| 🟡32 | `seed-offer-templates.ts:66` | `You have walked this road before` | `Bu yoldan daha önce geçtin` | Güven +2 | **Hüküm 4** — `gold_loyalty` şablonunda ekstra hiçbir şey yok (`:69-71` `payloadJson` yalnız `purchaseTab`). "Extra value" karşılıksız. Bu seed'in `update` dalı `line`'ı **yazar** (`:94`) → değişiklik iner. |
| 🟡33 | `seed-offer-templates.ts:39` + `CaravanSection.swift:335` | `The best rate we sell — fuel the Forge` / `\(amount) Gold · best rate in the vault` | `Sattığımız en iyi kur — Forge'u besle` / `\(amount) Gold · kasadaki en iyi kur` | Kesinlik +2 | **Hüküm 4** — "top value" ölçülemez, "best rate" ölçülebilir (2.503 vs 1.010/1.002). Ⓤ **Kod koşulu:** `CaravanSection:223-227` `goldRate` bugün `defaultPrice` kullanıyor; `GoldContent:1354-1360`'ın StoreKit yöntemine bağlanmadan bu iddia TR/EU storefront'ta yanlış çıkabilir. |
| 🟡34 | `FounderPeakCardHost.swift:259` | `TAKE THE GENESIS — \(founderVM.displayPrice)` | *(EN-kanonik)* | Kesinlik +1 | Kanonik isim sözlüğü — "claim" oyunda ödül-toplama fiili (`HighwayPassView:194` "Claim All", `vm.claim`). Para ödenen şeye kullanılamaz. |
| 🟡35 | `FounderPeakCardHost.swift:177` altı + `PurchaseScreen.swift:1945` | `Fire Master — banks one charge every ten taps, up to its level. Ultimate spends them all.` · `5x Boost Scroll — +5% forge success, each.` | *(EN-kanonik)* | Kesinlik 4→7 | **R2.** Raporun "masters multiply your taps" cümlesi FIRE_MASTER için yanlıştı. Doğru mekanik: `lfa.service.ts:185-190` + `lfa.redis.ts:212-242`. +5% [KANIT] `PurchaseScreen:584`. |
| 🟡36 | `HighwayPassView.swift:184` | `The top lane is bought once and never closes. Gold and items only — never P1X.` | *(EN-kanonik)* | Güven +3 | K1 sözleşmesi; hüküm 2 kuyruğu korunuyor. |
| 🟡37 | `HighwayPassView.swift:183` | `Season 1 closes soon. Buy the lane now and what you have already earned on it stays yours.` | *(EN-kanonik)* | Güven +3 | Aciliyet gerçek kalır (`:604-606` `isFinalWindow` ≤48h, server `endsAt`) ama **yanlış kayba** dayanmaz. #7 ile aynı arşiv koşulu. |
| 🟡38 | `HighwayPassView.swift:172` | `Open the top lane — \(price)` *(interpolasyon; ürün yüklü değilse fiyat parçası basılmaz)* | `Üst şeridi aç — \(price)` | Kesinlik +2 | **R10.** Bayrak devri (§6 zincir kuralı 5): buton adı varış kartının adıyla eşleşmiyor. Literal `$4,99` yasak — `CaravanSection:231-235`'in sökülmüş hatası. |
| 🟡39 | `en.lproj:467-470` + `tr.lproj:466-469` | *(dört satır ×2 dil SİLİNİR)* | — | Güven +1 | **Hüküm 1 + 4.** `"14 günlük grind — anında."` · `"378 gün streak…"` · `"Market Capacity dahil."` · `"Paragon 1000'de."` Bugün `Text(String)` yolu bunları çağırmıyor; diskte duran ihlal bir gün `LocalizedStringKey`'e düşerse canlıya çıkar. |
| 🟡40 | `PurchaseScreen.swift:1543` | `RE-READ` | `YENİDEN OKU` | — | **Hüküm 8** — hata kurtarma butonu, ürün adı değil; EN-kanonik store kararı (`:168-170`) bunu kapsamaz. |
| 🟡41 | `tr.lproj:1180` | *(EN aynı)* | `Geri yükleme tamamlandı` | — | **Hüküm 8** — TR satırında İngilizce kelime. |
| 🟡42 | `en/tr.lproj` (yeni anahtar) | `Nothing to restore on this Apple ID. If you paid and something is missing, write to us — we can see the receipt.` | `Bu Apple ID'de geri yüklenecek bir şey yok. Ödediysen ve eksik varsa bize yaz — makbuzu görebiliyoruz.` | Güven eşiği −2 | Ⓤ **Kod önkoşulu (raporun yazmadığı):** `iapManager.restorePurchases()` bugün bir sayı döndürmüyor; iki dal ayrılamadan bu metin yazılamaz. Bugün "bulunamadı" dalı sessiz. |
| 🟡43 | `PurchaseScreen.swift:1386` | `Forge costs. Market bids. Gold is the fuel, not the road.` | *(EN-kanonik)* | Kesinlik +1 | Üç-sınıf anayasası (katalog §1) — Gold ACELE'yi çözer, ilerlemeyi değil. |
| 🟡44 | `PurchaseScreen.swift:149` altı (yeni satır) | `Rhythm · Fuel · One-time` | `Ritim · Yakıt · Tek atış` | Kesinlik 3→6 | Sekme adları (`:14-18`) hangi sınıfın nerede olduğunu söylemiyor; katalog §1'in tek satırlık ekran hâli. |
| 🟡45 | `CaravanSection.swift:766` | `Monthly plans. What they deliver is listed before you pay.` | `Aylık planlar. Ne verdikleri, ödemeden önce yazılı.` | Kesinlik +2 | **R8.** "Provisions" bulanık; ama "rhythm" de bugünkü ürünün tarifi değil (katalog §2.1 hedef durum). |
| 🟡46 | `CaravanSection.swift:495` | **BİREBİR KALIR** | `Forge maliyeti. Eşit seviye kurban + 5 Boost Scroll = %100 garanti.` | — | Grubun en iyi kesinlik satırlarından; TR bugün yok. |
| 🟡47 | `VIPStatusView.swift:343, :351` | `"Activate with Membership"` **KALIR** | `"Üyelikle etkinleştir"` / `"VIP rütben kalıcıdır — perkler üyeliğin aktifken çalışır."` | — | **R9.** Metafor RET (TR'de "tahtı yak" = tahtı ateşe vermek); eksik olan tek şey TR. |
| 🟡48 | `SubscriptionTutorialView.swift:111` | `Subscriptions hand you Gold, scrolls and items. They do not gate anything: every upgrade is reachable by playing.` | `Abonelikler sana Gold, parşömen ve parça verir. Hiçbir şeyi kilitlemezler: her yükseltme oynayarak ulaşılabilir.` | Güven 2→6 | **E-1 · Hüküm 1.** "speeds you up" — `CaravanSection:763-765`'te adıyla sökülen ifade burada yaşıyor. |
| 🟡49 | `SubscriptionTutorialView.swift:50` | `The largest single delivery in the catalogue. Read the monthly line before you subscribe.` | `Katalogdaki en büyük tek teslimat. Abone olmadan önce aylık satırı oku.` | Güven +3 | **Hüküm 4** ("Unlimited" kanıtsız) **+ hüküm 9** (satılan gücü pazarlıyor). |
| 🟡50 | `SubscriptionTutorialView.swift:23` | `Entry tier — one item, six scrolls, a thousand Gold.` | `Giriş kademesi — bir parça, altı parşömen, bin Gold.` | Güven +2 | **Hüküm 3'ün kardeşi** — ücretsiz ilk-10.000 hediyesinin tarifi, ücretli $0,99/ay kademenin başlığında duruyor. |
| 🟡51 | `SubscriptionTutorialView.swift:42, :24` | `The first grant alone covers meaningful Forge runs.` · `1x Chaos Blade (Standard)` | `Tek başına ilk teslimat, anlamlı Forge turlarına yeter.` · `1x Chaos Blade (Standard)` | Kesinlik +1 | Tempo satışı + ham itemCode (#24 ile aynı hüküm). |
| 🟡52 | `SubscriptionTutorialView.swift:222` | **BİREBİR KALIR** | `Ücretli abonelikler Apple üzerinden aylık yenilenir. Ayarlar → Apple ID → Abonelikler'den iptal et. İptal bir sonraki yenilemeyi durdurur — bu ayın teslimatı sende kalır.` | — | Grubun en iyi faturalama cümlesi; TR yok (hüküm 8). |
| Ⓤ53 | `topup.seed.json` `topup-002` | **7.500** (1.503 Gold/$) *veya* basamak kaldırılır | *(sayısal)* | Güven 4→8 | Katalog §2.3/§0-D3. [KANIT] `topup.seed.json:5,11,17` + `backfill-store-prices.ts:19-21` → **1.010 → 1.002 → 2.503**; 5×$0,99 = $4,95 aynı 5.000 Gold'u 4 sent ucuza veriyor. Copy çözemez (§1 DAL B). ASC + seed + `.storekit` birlikte. |
| Ⓤ54 | `HighwayPassView.swift:177, :292` | `pushPurchase(tab:.packs, highlightPackKey:"season_launch_1__premium_pass")` | *(kod)* | Kesinlik +3 | Grubun en ağır zincir kopması: oyuncu spesifik bir premium node'a dokunuyor (`:289-292`), sekme seviyesine düşüyor, aradığı kart `:1880-1884` ile statiklerin **altında** ve gövdesi boş. |
| Ⓤ55 | `PurchaseScreen.swift:68, :220` `showStoreGuide` | *(erişim yolu eklenir — `WHAT IS GOLD?` bloğu `:1561` emsali)* | *(kod)* | Kesinlik +2 | **[KANIT]** `showStoreGuide = true` repoda **0 sonuç** → 104 satırlık kesinlik yüzeyi ölü kod. #29/#30 ancak bu inince eşik hareketi sayılır. |
| Ⓤ56 | `CryptoHighway.storekit` + `CryptoHighwaySynced.storekit` | premium **1.99**, pro **8.99** | *(sayısal)* | Güven (QA) | **[KANIT] doğrulandı:** `CryptoHighway.storekit:217→234` premium = **4.99**, `:243→260` pro = **14.99**; ASC kanonik `docs/asc-product-metadata.md:11,85,152,221` ve `backfill-store-prices.ts:23-24` → 1.99 / 8.99. Her QA/screenshot bugün yanlış fiyat gösteriyor (§7 "tutarsız fiyat"). |
| Ⓤ57 | `PurchaseScreen.swift` dinamik kartlar | `GrantCollectionStrip` eklenir; `endsAt` kişisel pencere satırı çizilir | *(kod)* | Kesinlik +2 | Statik Starter kartında var (`:1769-1772`), dinamik kartlarda yok — aynı gramerin iki kart sınıfında farklı olması iç tutarsızlık. `endsAt` server'dan geliyor, ray'de sayaç var (`RailOfferCountdownLabel`), kartta yok. |
| Ⓤ58 | `PurchaseScreen.swift:1970` | fiyat yoksa buton **hiç render edilmez** | *(kod)* | Güven +1 | Founder kartı `displayPrice` boşken `"GET"` basıyor; `dynamicPackCard` bu hatayı yapmıyor (`:1881` ürün yoksa kartı hiç çizmiyor). Aynı disiplin. *(R11: "CLAIM GENESIS" burada değil, `FounderPeakCardHost:259`'da.)* |
| Ⓤ59 | `PurchaseScreen.swift` HP Premium kartı | `"You have already earned N premium tiers. They are waiting."` | `"N premium tier'ı zaten kazandın. Bekliyorlar."` | Kesinlik +3 · Arzu +2 | Veri gerçek: `getSeasonHome` `tiers[].track == PREMIUM && earned && !claimed` (`season.service.ts:215-227`). Ⓤ `HighwayPassViewModel`'den `PurchaseScreen`'e taşınması gerekir. Uydurma çıpanın yerine geçen **hak edilmiş** çıpa. |

**Uygulama sırası:** 🔴1-12 aynı turda (submission bloklayıcı; #7/#26/#37 arşiv-görünürlük koduyla birlikte) → 🟡13-21 abonelik vitrini → 🟡22-31 pack + drop → 🟡32-47 ray/pass/VIP/dil → 🟡48-52 tutorial → Ⓤ53-59 ürün ve kod kararları.

---


# SENTEZ — gruplar arası, uygulama sırası, ölçüm

| `daily_return_scene_shown` / `daily_return_claimed` | **ARZU — dönüş töreni** | **≥200 gösterim** birikmeden claim oranı okunmaz. B-18 (parkur sürekliliği) **tek değişken** olarak iner; claim oranı **+6 puan** artmazsa cümle değil zamanlama (B-11) suçludur |
| **YENİ** `push_open{template, route}` — `PushDeepLinkHost` girişinde | **K14 — varış var mı** | **≥150 açılış**. B-12 (ön plan deeplink) öncesi/sonrası: ön planda gelen push'un `push_open` oranı bugün **≈0** olmalı; sonrasında **>%15** değilse toast görünmüyordur, rota değil |
| `pulse_badge_tap` / `pulse_badge_arrived` | B-27, B-77, B-80 — rozet rotası | **≥200 tap**. `arrived/tap` **<%90** ise rozet yanlış yere gidiyordur |
| **YENİ** `reminder_fired{slot}` ↔ 30 dk içinde `app_open` | B-11 teslim saati | **≥300 `reminder_fired`**. Saat değişikliği **tek değişken**; 30-dk-açılış oranı **+10 puan** artmazsa metin (B-14/B-15) suçludur, saat değil |

### 6.6 · Tur 6 — KENAR YÜZEYLER (B-81…B-93)

| Olay | Hangi eşiği ölçer | Sinyal eşiği |
|---|---|---|
| **YENİ** `settings_row_tap{row}` | B-81'in 6→4 bölüm kararı | **≥300 `screen_view{Settings}`**. Bir bölümün tüm satırları toplam **<%3** ise bölüm katlanır |
| **YENİ** `signout_entry_source{settings\|profile_header}` | N-06 — kapı görünürlüğü | **≥100 çıkış**. `settings` payı **>%40** ise kapı gerçekten yoktu (Apple 5.1.1(v) argümanı kanıtlanır) |
| **YENİ** `error_shown{key}` + 60 sn içinde terk | N-71/N-72/B-93 — hata metinleri | **≥200 gösterim/anahtar**. Terk oranı **>%30** olan anahtar yeniden yazılır; altındaki anahtarlar **dokunulmaz** |
| **YENİ** `offline_shown` + 5 dk içinde dönüş | B-90 | **≥100 gösterim**. Dönüş **<%50** ise cümle değil retry mekanizması eksiktir |
| `terminal_toggle_counter` / `pro_cycle_counter` (mevcut sayaçlar) | Terminal same-tab jesti | **≥300 artış** birikmeden okunmaz. Toplam etkileşimin **<%5**'i ise jest **sökülür — metin eklenmez** |

### 6.7 · Ölçülemeyecekler — şimdi yazılıyor ki sonra "sonuç" sanılmasın

| Kalem | Neden ölçülemez | Ne yapılır |
|---|---|---|
| N-01…N-04 (disclaimer/hukuk) | Doğru olmanın dönüşüm karşılığı yok | **Ölçülmez.** Doğru olduğu için iner |
| N-19 (`.storekit`) | Yalnız yerel QA'yi etkiler | **Ölçülmez** |
| S-15 (THE MOUNT) | Yeni ürün | **Yazılı çürütme eşiği zaten var:** attach ≥%8 / %3-8 / <%3 (katalog K4). Tek değişkenli tur, o turda başka hiçbir mağaza yüzeyi değişmez |
| S-13 (giriş teklifi) | Yeni SKU | **≥30 intro satın alma** birikmeden 2. ay oranı okunmaz (katalog Kova 2) |
| Bütün ARZU puanları | CIA görüşmesi yapılmadı | **`[HİPOTEZ]` kalır.** Altı grubun ARZU sütunlarının tamamı bu etikete tabidir |

---

## §7 · [ARAŞTIRILMADI] KALANLAR

### 7.A · Prod verisi olmadan kapanmaz — **tek SSH oturumu, ~15 dakika**

| # | Ne | Kime bağlı | Nasıl kapanır |
|---|---|---|---|
| A-1 | Doktrin seed'leri prod'da koştu mu; vendor ilanları ayakta mı | **S-02, B-46, B-78, N-37** ve altı ürünün kapısı | `Item WHERE itemCode LIKE 'BUSHIDO_%'/'TEMPEST_%'/'TETSU_%'` · `MarketDeployment WHERE userId='system_caravan_trader' AND status IN ('OPEN','PARTIAL')` |
| A-2 | Canlı abone dağılımı (status × planId) | **S-11, S-12** — göç ve Ultimate kararı bu olmadan planlanmaz; T0-3 çift-abonelik bulgusu aynı sorguyla kapanır | `UserSubscription` grup-by |
| A-3 | `OfferTemplate.active` + `OFFERS_ENABLED` | **N-36** hangi dosyada etkili: seed mi, `staticFallbackCards` mı | `SELECT code, active FROM "OfferTemplate";` |
| A-4 | Season 1 gerçek `endsAt` + kaç oyuncunun claim edilmemiş premium tier'ı var | **K12'nin saati** — kaç kişinin ödülü yanacak | `Season` + `SeasonProgress WHERE premium=true` |
| A-5 | `QUESTS_ENABLED` / `SEASON_ENABLED` prod durumu | Grup 4'ün D2'si | env dump |

### 7.B · Cihazda koşturulmadan kapanmaz — **üç test, yayın öncesi zorunlu**

| # | Test | Neyi karara bağlar |
|---|---|---|
| B-1 | `v3.mp4` bundle'dan geçici çıkarılıp **soğuk açılış** | Siyah ekranda kalıyorsa **N-58 BLOKER** sınıfına yükselir (bugün "S") |
| B-2 | `grep -rn "pushMaintenance(" --include="*.swift"` + canlı çağrı doğrulaması | Çağıran yoksa N-60/N-61 **ölü-kod temizliğine** iner |
| B-3 | iPhone SE (375pt), TR dili taşma turu: `SwitchAccountSheet` 180→280pt · `DeleteItemSheet` 300→380pt · `GraphicsSettingsView:118-122` mono `specRow` · `LongShortSheet:378` (TR ~%12 uzun) | B-86, N-64, B-92, B-04'ün sheet yükseklikleri |
| B-4 | Soğuk açılışta **çevrimdışı** + `savedViewController` etkileşimi | B-90'ın hangi perdenin üstüne bineceği |

### 7.C · Oyuncu görüşmesi olmadan kapanmaz

Altı grubun **her ARZU puanı** `[HİPOTEZ]`. CIA görüşmesi (`referans/16`, kişi başı ~15 dk) yapılmadı. Kapanış: **5 oyuncu**, üçü ödemiş ikisi ödememiş; `referans/07` dış inceleme kuralı — **rakiplerin yanında göster, izole etme**; soru *"hangisine tıklardın ve neden"*, *"ne düşünüyorsun"* değil. Çıkış kriteri: kaynak *"Ben bunu seçerdim"* diyor.

### 7.D · Kod okunmadı — §6 bloğu yazılmamış yüzeyler (yazılı kapsam borcu)

| Yüzey | Devreden | Neden kapsamda |
|---|---|---|
| `StreakHubView` (LFA Hub) | Grup 3 | **DROP RATE × STREAK** yüzdelerinin evi; K4 kararının ikinci ucu; mod sheet'inin (B-43) varış ekranı |
| LFA Rank (leaderboard) | Grup 3 | Aynı mod sheet'inin ikinci varışı; S-14 PATRON nişanının konacağı satır |
| `QuantumForgeView` (§6 bloğu) | Grup 3 + Grup 4 | Grup 4 metinlerini yazdı, kimse ekranın §6 bloğunu yazmadı |
| `TierSystemTutorialView` · `ForgeTutorialView` | Grup 4 (D6) | `SubscriptionTutorialView`'da bulunan dört ihlalin (N-30…N-34) kardeşleri burada da olabilir — **aynı dosya ailesi, aynı yaş** |
| `IdentityClaimSheet.swift:29-58` | Grup 6 (E-4) | Katalog K7: isim merdiveni **CANLI ve satılan bir hizmet** (100→1.000 Gold). Doğrulanacak: "ilk isim kazanılmış ücretsiz" / "sonraki bedelli hizmet" ayrımı ekranda **yazılı mı** |
| `RewardedAdsRail()` (`CaravanSection.swift:52`) | Grup 6 | Para yüzeylerinin bedelsiz alternatifi, **aynı vitrinde** duruyor. `REWARDED_ADS_ENABLED` prod durumu + ray metinleri |
| `PackRevealHost` kaskad metinleri | Grup 6 (E-2'nin devamı) | Teslim töreninin ikinci yarısı; `PackRevealPayload.forSubscription` etiketleri |
| `PnlInfoCard` grameri | Grup 4 (E4) | `CurrencyPrimerSheet` artık kavşak (B-51) → aynı §6 titizliği gerekir |
| SignIn (`View/Auth/SignIn/SignIn.swift`) | Grup 1 | **Disposition verildi: bu turda DOKUNULMAZ** — dönen kullanıcı yüzeyi, "geri dönüş ekranı" kovasına ait, ilk-60-saniye numunesine değil |

### 7.E · Kod okundu ama karar The Reader'da

| # | Soru | Bağlı kalemler |
|---|---|---|
| E-1 | **§5/S1 — $44.99 Ultimate ve abonelik hattının geleceği.** (a) ASC'de satıştan kaldır + grandfather, (b) güç-içermeyen destekçi kademesine çevir. İkinci yarısı: 4→2 göçü ilk sürümden **önce** mi **sonra** mı | **S-10, S-11, S-12, N-22, N-25, N-29** — bu karar verilmeden abonelik copy'sinin **kalıcı** hâli yazılamaz; §2'deki rewrite'lar geçici zorunlu düzeltmelerdir |
| E-2 | **§5/S2 — kanon cümlesi.** Doktrin metni The Reader'ın; **veto edilirse** tek alternatif doktrin hatlarını vendor'dan çekmektir ve bu, oyunun en büyük Gold sink'ini kapatır | **N-37** |
| E-3 | **B-28 — coachmark 5→2.** Kesilen içeriğin emniyet ağı `LFATutorialView.swift:79-81, 89-90`'da **var** (Grup 3 doğruladı). Yine de bir tasarım kararı | **B-28, B-29, 6.3** |
| E-4 | **B-42 — mono eyebrow EN-only politikası** (`ThresholdBackdrop.swift:70-73`'te yazılı). TR anahtarı açılacak mı | **N-42, B-67, B-69** |
| E-5 | **B-76 — `glossary_naming`'de "Marketplace" kanonik ad mı?** Öyleyse kalem tamamen düşer, yalnız katlama kalır | **B-76** |
| E-6 | **Disclaimer madde sırası** — N-02 eksik maddesi `:33`↔`:34` arasına konuyor; sıra hukuki bir tercih mi | **N-02** |
| E-7 | **`welcomeCarouselPending` cihaz-kapsamı** — misafir de first-session landing alıyor (`RootView:25`) ama kurucu hediyesini almıyor. İki kohortun ayrı okunması gerekiyor | **K4, B-66, 6.2/A-4** |

---

## §8 · UYGULAMA SIRASI — tek sayfa

```
0.  S-01  prod sorgusu (SSH, 15 dk)          ── her şeyin önünde, sonucu iş sırasını değiştirir
0b. M-0   install_id → AnalyticsManager      ── XS; olmadan hiçbir tur oran üretmez

1.  ŞİMDİ-A  N-08 → N-11  (ödenmiş şerit: kod → copy → teslim)   ⏰ 9 GÜN
2.  ŞİMDİ-B  N-12 → N-19  (para hattının kalanı) + N-66 → N-72
3.  ŞİMDİ-C  N-20 → N-36  (vitrin yalanları, tek tur)
4.  ŞİMDİ-D  N-37 → N-50  (kanon: P1X · yaldız · Onegetsu · laser)
5.  ŞİMDİ-E  N-51 → N-57  (yanlış dil zorla teslim)
6.  ŞİMDİ-F  N-58 → N-65  (sessiz/ölü yüzeyler)   ── B-1 testi N-58'i BLOKER'a yükseltebilir
7.  ŞİMDİ-G  N-01 → N-07  (hukuk + compliance)    ── submission kapısı

8.  B-01, B-02  dil altyapısı (L + S)        ── 40+ kalemin ön koşulu, TEK SEFER
9.  B-35 + B-36  likidasyon dili + dōjō dönüşü    ── grubun en yüksek getirili çifti
10. B-09 → B-16  bildirim zinciri (B-08 rota önce)
11. B-33, B-34, B-28  üç tuş + oda + coachmark
12. B-03 → B-07  TR karanlık bölgeleri
13. B-45 → B-62  ekonomi (B-51 → B-50/B-52 sırası bağlayıcı)
14. B-63 → B-80  giriş + chrome
15. B-81 → B-100 ayarlar, hata, bekleme, vitrin kesinliği

16. S-02 → S-23  yeni yüzey / yeni SKU / prod verisi
```

**Bağımlılık kilitleri (ihlal edilirse kalem ölü kod olarak iner):**
`B-01 ⇒ B-89, B-04, B-05, B-06, B-07` · `B-08 ⇒ B-12, B-13, B-17` · `B-51 ⇒ B-50, B-52` · `B-58 ⇒ B-59` · `B-47 ⇒ B-48` · `N-08 ⇒ N-09, B-97` · `S-06 ⇒ vitrin kesinlik metinlerinin eşik iddiası` · `M-0 ⇒ 6.4'ün tamamı` · `S-17 ⇒ her yeni SKU`

**Tek değişken kuralının koruduğu dört tur** (aynı sürümde ikisi birden değişmez): B-28 (coachmark) · B-34 (oda cümlesi) · B-11 (teslim saati) · B-18 (parkur sürekliliği).

---

## §9 · TEK CÜMLELİK HÜKÜM

Altı grubun ortak teşhisi doğrudur ve bu sentezde tek cümleye iner: **oyunun metinleri iyi, kanonu sağlam, zinciri kopuk ve parası ölçümsüz.** 13 kopmanın en pahalısı **"Ödenmiş Şerit"tir** — beş halkası da kırık, parası alınmış, dokuz gün ömrü kalmış tek SKU. En pahalı cümle **disclaimer'ın abonelik maddesidir**. En pahalı düğüm **bildirim iznidir**. Ve altı grubun hiçbirinin görmediği tek gerçek şudur: **bu üçünün hangisinin düzeldiğini bugün ölçecek ortak bir anahtar yok** — ve o anahtar tek satırlık bir iştir.