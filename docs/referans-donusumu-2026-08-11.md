# 43 EKRANIN DÖNÜŞÜMÜ — MONEY IN + İLK SANİYE BAĞ

> **Girdi:** `~/.claude/plans/referans-analizi-43.md` (33 eksik feature, 6 grup) + dört alan raporunun hasım-denetimden geçmiş nihai listeleri.
> **Bağlayıcı:** `continue-nifty-pnueli.md` (§0 chrome dalgaları · §2a sinyal ağı · §2b-d üç-katman · K1-K6 · §5 yürütme sırası) · `satis-katalogu-2026-08-10.md` (K1-K7, Kova 1-3) · `skill-ic-dunya-2026-08-10.md` (6 grup) · memory demir kuralları.
> **Bu doküman rakip plan DEĞİL:** her kalem planın mevcut bir adımına kaynaşır ya da onunla çakıştığı yazılır. Paralel uzlaştırma turu (`wbl8nn9ck`) §5'i güncelliyor; bu liste o sıraya **girer**, onu **değiştirmez**.
> **Kimlik çakışması önlemi:** dört raporun ID'leri çarpışıyordu (üç ayrı "A-1", iki ayrı "A-3", iki ayrı "A-2"). Bu turdan itibaren tek numara uzayı: **43-01 … 43-63**. Her satırda kaynak ID korunur.

---

## §0 TEK CÜMLELİK HÜKÜM

**Bağ kurmayan ödemez, ödeyen ölçülmezse bağ da kanıtlanamaz — bu yüzden sıra "önce para mı önce bağ mı" değil: önce PARA YÜZEYİNDEKİ YALAN (ikisini birden öldürür), sonra ÖDEMEK İSTEYENİN ÖNÜNDEKİ RET, sonra İLK OTURUMDA GÖRÜLEN BAĞ, en sonda yeni yüzey.**

### İki süzgecin sıralama kuralı (gerekçeli)

The Reader aynı cümlede "MONEY IN: ATTACK" ve "ilk saniyeden ağır bağ" dedi. Bunlar çelişki değil; ama **iş sıralamasında** çelişebilirler. Kural:

| | Süzgeç | Ne belirler |
|---|---|---|
| **A** | Paraya yakınlık (Tier 1→4) | Kalemin **binary'ye girip girmediğini** |
| **B** | İlk-saniye bağ | Binary **içindeki sırayı** |
| **C** | *(yeni — beraberlik bozucu)* **Kohort gerçekliği** | Bu kalem BUGÜN kaç canlı oyuncuya dokunuyor |

**Neden C gerekli:** dört raporun ikisi aynı hatayı yaptı — bir kalemi "Tier 1" diye kuyruğun önüne koydu ama o kalem bugün **sıfır oyuncuya** dokunuyor (canlı doğrulama: 12 aktif abonelik, dört non-consumable'dan üçü hiç satılmamış). Kohort sıfırsa kalem "paraya yakın" değil, **para biçimli**dir. Böyle bir kalem ancak **maliyeti XS ise ve bir yalanı düzeltiyorsa** ŞİMDİ'ye girer; yoksa BU BUILD'e düşer.

**Çelişki hâlinde kim kazanır — üç yazılı karar:**

1. **Yalan > her şey.** Para yüzeyindeki yanlış cümle iki süzgeci birden ihlal eder (satışı da bozar, bağı da). `PurchaseScreen.swift:2394-2397` bugün hâlâ "Premium: 378-day / Pro: 840-day / Ultimate: 1260-day streak rewards" yazıyor — `ff522a8` kartları düzeltti, **bu ölü modal'ı düzeltmedi** [KANIT: bu turda okundu]. Kohortu bugün sıfır (`showStoreGuide = true` repoda 0 sonuç [KANIT]), ama Ⓤ55 modal'a kapı açtığı gün dört uydurma sayı canlıya çıkar. XS + yalan → **ŞİMDİ**.
2. **Ret > vaat.** Ödeyen oyuncunun önüne çıkan ret (sahip olduğu ürüne fiyat basmak, "Expires" yazan otomatik-yenilenen abonelik) her zaman yeni bir bağ yüzeyinden önce gelir. Kohort küçük ama **yönü doğru**: ödeyen kohort büyüdükçe hata büyür.
3. **İlk-saniye bağ > uzak Tier.** Tier 3 bir kalem ilk oturumda görülüyorsa, ilk oturumda görülmeyen bir Tier 2 kaleminden **önce** gider. Gerekçe: huni bugün boş. Ödeyen kohortu büyütmenin tek yolu ilk oturumdan sağ çıkan oyuncu sayısıdır. Bu, "Near to Money"nin ihlali değil — **Flow 3'ün (talep üretimi) tanımı**.

**Dürüst itiraf (dört raporun üçü bunu yaptı, biri gizledi):** bu turdaki 63 kalemin **hiçbiri doğrudan yeni gelir getirmiyor.** Gelir getiren kalemler kataloğun K1-K7'si ve ASC user-task'larıdır (§5/6). Bu liste onların **önündeki engelleri** ve **arkasındaki bağı** kuruyor. Bunu yazmayan bir sıralama önerisi yanıltıcıdır.

---

## §1 İLK 60 SANİYE — güncellenmiş zincir (E1-E12 ilerletilmiş hâli)

**Kural: numune ilerletilir, yeniden yazılmaz.** Aşağıda planın §4.5/ADIM 3 numunesi aynen durur; yalnız 43 ekranın bulgusuyla **değişen** hücreler işaretlidir. Zincir ayrıca **E13-E16 ile uzar** — çünkü 43 ekranın en değerli bulgusu (gün sınırı + seyirci) 60. saniyede değil, **ilk oturumun 2-10. dakikasında** yaşanıyor ve numune orada bitmişti.

### Mevcut halkalar — 43 ekranın etkisi

| # | Ekran | 43'ten gelen değişiklik | Kaynak |
|---|---|---|---|
| E1 | Splash | **değişiklik yok**. (43'ün "sürüm satırı" bulgusu buraya değil Settings'e iner) | — |
| E2 | Onboarding ×5 | değişiklik yok (skill #14 panel 4'ü çıkarıyor — 43 bunu doğruluyor: karar yükü) | — |
| E3 | AuthOptions | değişiklik yok | — |
| E4 | CreateAccount | değişiklik yok (kurucu satırı planda) | — |
| E5 | VerifyEmail | değişiklik yok | — |
| E6-E9 | Name/Username/Password/Avatar | **43'ten tek ekleme: G18-G20 "boş alan gizlenmiyor" ilkesi.** Bizde karşılığı `ZeroLaw` ve zaten canlı. Yeni iş yok — **kayda geçer ki tekrar önerilmesin** | analiz G18-20 |
| E10 | StartView | değişiklik yok (bildirim izni 6′ ile taşınıyor — aşağıda E13'te ödenir) | — |
| E11 | LFA inişi + üç perde | değişiklik yok (Carousel C + SEE PLANS skill'de) | — |
| E12 | İLK TAP | değişiklik yok | — |

### YENİ HALKALAR — zincirin uzadığı yer

| # | An | Ne oluyor bugün | 43'ün getirdiği | Kalem |
|---|---|---|---|---|
| **E13** | **İlk Omegatsu tamamlanır → bildirim izni primer'ı** | Primer yüzeyi **henüz yok** (6b′ tasarlandı, kod yok). İzin bugün `MainTabView:764`'te bağlamsız isteniyor | **Zincirin en yüksek bahisli yeni halkası.** 43'ün "🔴 gün ne zaman biter" bulgusu ilk kez BURADA vaat ediliyor — ve tasarlanmış metin **üç yerinden yanlış**: (i) *"One chain a day keeps it alive"* — `auth.ts:86` `ensureDailyStreak` → `recordActivity('EXECUTE')` yüzünden **giriş yapmak da tutuyor**; (ii) *"Miss a day and it is zero"* — `mission.progress.service.ts:141` `newStreak = 1`, sıfır değil; (iii) *"before midnight"* — gün TR'de **03:00**'te kapanıyor | **43-41 (bloke)** · karar **§8/K1** |
| **E14** | **İlk sonuç ekranı → LFA mod sheet → ÖLÇ → leaderboard** | Leaderboard satırı çiziliyor: VIP dış halka, taç, order crest'leri, doktrin rozetleri, unvan çipi — **hiçbiri tıklanamıyor** (`RankUserScore.swift`'te `Button|onTapGesture|NavigationLink` = **0 eşleşme**, bu turda yeniden doğrulandı) | **Oyuncunun başka bir insanın kazanılmış kimliğine ilk kez baktığı an.** Emsalin en pahalı ekranı (üç sekmeli profil) bize **sıfır backend'le** çevrilebiliyor: veri zaten `LeaderBoardData.swift:18-28`'de | **43-29 WITNESS CARD v0** ⭐ |
| **E15** | **İlk oturumun kapanışı — "yarın ne olacak"** | Hiçbir yüzey günün ne zaman bittiğini söylemiyor. `getToday()` = `Date.UTC` sabit; TR'de gün 03:00'te kapanıyor | Emsalin `Next reset: Aug 11 at 3:34 AM` satırının **bizim çevirimiz**: kişisel saat DEĞİL (tz seçimi RET — §6), ama **cihazın yerel saatiyle yazılmış sabit gün-kapanışı**. Tek yardımcı: `DayClock` | **43-15 · 43-17** |
| **E16** | **İlk dönüş (T+1)** | `DailyReturnActivityCard.swift:54` UTC yazıyor ve `Text(String)` — TR cihazda İngilizce | "Bugünlük mühürlü — kapı {yerel saat}'te açılır" + kayıplı dönüşte "Day N is still yours" | **43-17 · 43-38** |

### Zincirin yeni bütünlük hükmü

Numunenin eski hükmü dört kopukluk sayıyordu (değer önerisi 10. ekranda · karşılıksız e-posta · bağlamsız izin · çelişkili copy). 43 ekran **beşinciyi** ekliyor:

> **(e) Zincir ilk tapta bitiyor.** E12'den sonra oyuncuya "yarın niye döneceksin" diyen tek bir cümle yok. Emsalin çekirdek mekanizması (geri sayım + kişisel sıfırlama + "sıradaki eşik") tam olarak bu boşluğu dolduruyor. Bizim dürüst karşılığımız E13+E15'tir ve **E13 bir karara kilitli** (§8/K1) — çünkü orada söylenecek cümlenin doğrusunu bugün bilmiyoruz.

**Bu, The Reader'ın sorusunun tam cevabıdır:** ilk saniyeden ağır bağ kurmayı engelleyen şey bir tasarım eksiği değil, **bir dürüstlük borcu**. Bağ ve para aynı düğümde.

---

## §2 ŞİMDİ — submission kapısı (aynı binary; bunlar yeşil değilse yüklenmez)

Kapsam kuralı: **para yüzeyinde yalan · ödeyene ret · compliance · ölçüm anahtarı.** Hiçbiri yeni şema, yeni SKU, yeni ekran içermez.

| # | Kaynak | Kalem | dosya:satır | Boyut | Tier | İlk-sn bağ | Bağımlılık |
|---|---|---|---|---|---|---|---|
| **43-01** | D-12 + A-12 + M-0 | **ÖLÇÜM ANAHTARI ÖNCE** — `install_id` + 6 olay tanımı ve eşikleri **kod yazılmadan** sabitlenir | `Service/AnalyticsManager.swift:123` `track(_:props:)` · guard deseni `ActivityView.swift:178-183` | XS | 2 | — | **Her şeyin önkoşulu** |
| **43-02** | Ⓤ56 / katalog §0-D1 | `.storekit` **fiyat hijyeni** — premium `4.99→1.99`, pro `14.99→8.99` | `CryptoHighway.storekit:217,243` + `CryptoHighwaySynced.storekit` (**bu turda yeniden doğrulandı: hâlâ 4.99/14.99**) | XS | **1** | — | ASC kanonik `asc-product-metadata.md:11,85` |
| **43-03** | C7b | **StoreGuideModal ölü-kod yalanı** — "378-day / 840-day / 1260-day streak rewards" düzeltilir ya da mühürlenir. Yeniden yazım sıfırdan değil, aynı modal'ın `:2409` cümlesinden türetilir (*"A subscription delivers the gear on day one — the discipline is still yours to earn."*) | `PurchaseScreen.swift:2394-2397` (struct `:2345`; `showStoreGuide` grep = **tanım `:68` + sheet `:220`, hiç `true` olmuyor**) | XS | 2 | — | **Ⓤ55 bu inmeden inemez** |
| **43-04** | C3a + E5 | **`owned` — backend katalog DTO.** `getPackCatalogHandler(_req,…)` bugün auth'suz ve sahiplik döndürmüyor. **ŞART:** sorgu **kesin `packId:{in:[…]}`** olur; `store-offer.service.ts:62-71`'deki `OR:[{packId},{packId:null}]` legacy deseni **kopyalanmaz** (tek legacy null satırı olan kullanıcıda TÜM paketler `owned` görünür = sessiz gelir kaybı) | `purchase.controller.ts:40-59` (bu turda okundu: `select` içinde sahiplik alanı yok) · auth `app.ts:180,243` | XS | **1** | — | 43-05'in önkoşulu |
| **43-05** | C3b + E2 + E4 | **`owned` — iOS CTA hâl değişimi.** `purchasedProductsID` **4 satır, dördü de yazma, sıfır okuma** (bu turda doğrulandı: `:24,110,171,200`) → ölü Set canlandırılır. **ŞART E2:** buton/rozet dizeleri `Text(verbatim:)` EN-kanonik (`PurchaseScreen.swift:165-172` inmiş kararı), cümle içerikleri lokalize. **ŞART E4:** `store-offer.service.ts:62-71` satın alınmış founder paketini yok ediyor — ya zaman-pencereli tekliflere **yazılı istisna**, ya founder da OWNED hâline alınır; **seçim yazılır** | `PurchaseScreen.swift:2100-2124, :1793-1861` · `IAPManager.swift:24,146-156` | S | **1** | — | 43-04 |
| **43-06** | P-1 | **`Renews … · in n days`** — bugün aynı kartta `Text("Expires")` ve `Text(sub.isAutoRenewing ? "On":"Off")` yan yana (**bu turda satır satır okundu: `:133` ve `:148`**). Otomatik yenilenen abonelikte "Expires" iç çelişkidir. `formattedExpiry` `ActiveSubscription`'a taşınır, iki yüzey tek fonksiyondan okur | `SubscriptionStatus.swift:131-151` · `CaravanSection.swift:725-738` · `SubscriptionStatusService.swift:44-55` | S (3 edit) | **2** | — | **Apple 3.1.2 — bu turun tek gerçek inceleme riski** |
| **43-07** | C1 + E2 | **Ekonomi sözleşmesi satırı** — sekme çubuğunun altına sabit yükseklikli tek satır: `Ritim · Yakıt · Tek atış` (katalog §1 üç sınıf anayasasının ekran hâli). Bugün sekme adları hangi sınıfın nerede olduğunu söylemiyor | `PurchaseScreen.swift:147-149` (bu turda okundu: `purchaseTabBar` + `ScrollView`) | S | **1** | **VAR** (mağazada) | — |
| **43-08** | C2′ + D2 + E6 | **GOLD LEDGER — düzeltilmiş hâli.** Kart yalnız **render anında sunucudan `available:true` dönen** kaynağı satır olarak çizer. **Gün sayısı HİÇBİR yüzeye basılmaz** ilgili flag canlı doğrulanana kadar (`QUESTS_ENABLED` DB'de satır **yok**, `LAUNCH_FLAGS_RUNBOOK.md:35`; `seed-quests.ts:3-4` "çifte karanlık"). **ŞART E6:** yalnız yerleşik singleton'lar (`DailyReturnViewModel.shared:28`, `HighwayPassViewModel.shared:19`); mağaza açılışına **bloklayıcı yeni istek yok** | `PurchaseScreen.swift:1558`; emsal `HighwayPassView.swift:429-471` | M | **1** | **VAR** | 43-07 |
| **43-09** | BE-1 + BE-2 (+BE-3 binici) | **Master toggle kabloya bağlanır.** `pushEnabled` `sendNotification`'da hiç okunmuyor (tek okuma `:91` kampanya hedeflemesi); konu reddi arşivi de siliyor (`return` → hiç delivery kaydı yok). Kapalıysa satır **yazılır** (`SUPPRESSED`), push gitmez. Binici: `SIGNAL` konusu kaydolurken düşüyor (`NotificationsSettingsView.swift:409-415` 5 konu, SIGNAL yok) | `notification.service.ts:21-25` · `preference/preference.service.ts:53-80` | S | 2 | — | **A-49'un ÖNKOŞULU**, aynı commit · **kendi backend deploy'u** |
| **43-10** | BE-6 | **Çıkışta iki hatırlatıcı iptal + cihaz token'ı revoke.** Uç hazır (`device.route.ts:83`), çağıran yok | `SessionManager.swift:127-136` | XS | 2 | — | gizlilik/güven |
| **43-11** | A-2 + D3 | **`signalLevel` oyuncu yüzeyinden iner + ikame.** Kanıt: `mission.progress.service.ts:59` `if (paidTier === 4) return 4;` vs `:8-9` `STREAK_LEVEL_2=316 / LEVEL_3=640` → **$44.99 anında Lv.4, ücretsiz oyuncuya 640 gün.** Ve `signalLevel` LFA'ya **hiç dokunmuyor** (bu turda yeniden tarandı: iOS'ta yalnız `SignalStreakBar` + `SignalProgress` modeli; `lfa/`, `leaderboard/`, `refinement/` altında sıfır referans). **İKAME ZORUNLU:** `StreakHubView:487` `LEVEL` tile → `HAND` (`bestPeakAps`); `SignalStreakBar:97-113` `levelBadge` → kuşanılan doktrin çipi (`IdentitySet.accent`). Kolon / `computeLevel` / `syncPaidTier` **kalır** (dönüştür-silme) | `SignalStreakBar.swift:97-113` · `StreakHubView.swift:487` · `Signal.swift:128` (tek render sitesi) | S | 3 | Yok | §4.5 FOUNDER≠GENESIS |
| **43-12** | C5b | `insufficientGold/USD` copy — suçlamasız + rotalı | `RefinementViewModel.swift:523-530` | XS | 3 | — | `feedback_language_tone` |
| **43-13** | C4c-1 | **"Bu parça hiçbir stat vermez" kalıcı etiketi** — ürün **bugün canlı satılıyor** (`seed-bushido-line.ts:32-58`, 25.000-120.000 Gold) | `seed-bushido-line.ts:32-58` + `ItemDetailView` / `ItemStageView` | XS | 3 | — | katalog K5 · **doktrin karakterleri direktifiyle uyumlu** |

**ŞİMDİ toplamı:** 13 kalem · 2×M, 5×S, 6×XS · sıfır yeni şema · sıfır yeni SKU · sıfır yeni ekran.
**Bağlayıcı iç sıra:** 43-01 → (43-02 ∥ 43-03 ∥ 43-06 ∥ 43-10 ∥ 43-12 ∥ 43-13) → 43-04 → 43-05 → 43-07 → 43-08 → 43-09 → 43-11.

---

## §3 BU BUILD — aynı binary, kapı değil (§5 madde 2-3'ün içine)

Kapsam kuralı: **metin + mevcut bileşen + tek yardımcı.** Sunucuda sıfır şema. İlk-oturum bağ zincirinin gövdesi burada.

| # | Kaynak | Kalem | dosya:satır | Boyut | Tier | İlk-sn bağ | Bağımlılık |
|---|---|---|---|---|---|---|---|
| **43-15** | D-5 | **`DayClock`** — tek kaynak: `serverNow` → yerel kapanış saati + kalan sn | yeni `Utils/DayClock.swift`; kaynak `DailyReturnViewModel.swift:130,259` · `DailyChallengeService.swift:24` | S | 3 | dolaylı | **43-16…19, 43-42'nin önkoşulu** |
| **43-16** | D-3 ⊕ §2a/6 | **Terminal gün-defteri satırı.** ⚠️ **TEKİLLEŞTİRİLDİ:** planın §2a adım 6'sı aynı yüzeye `PulseCollectStrip` koyuyor (`NewComponents/Common/PulseCollectStrip.swift` **mevcut**, bu turda doğrulandı). İki bileşen değil **bir bileşen**: strip'e gün-defteri çipi eklenir. Boşken tek satır, tapsız. **EK-7:** ≤4sa canlılık kapısı **parent'ın mount koşulunda** yaşar; `TimeWindowLabel.swift:30` `liveThreshold=48h` **paylaşılan sabit — dokunulmaz** | `PulseCollectStrip.swift:41-64` · `NewTerminalView.swift:89` | S | 3 | **VAR** | 43-15 · **§2a adım 6 ile TEK KALEM** |
| **43-17** | D-4 / A-28 | **DailyReturn kartı yerel saat + `NSLocalizedString`** (bugün `Text(String)` → TR'de İngilizce) | `DailyReturnActivityCard.swift:51-55` | S | 3 | **VAR** | 43-15 · A-28'i onaylar, RET-4 borcunu kapatır |
| **43-18** | D-6 + EK-5 ⊕ §2a/7 | **Quest iki satırı yerelleşir** — `quest.strip.cleared.next` **ve** `quest.strip.empty.body` (ikincisi oyuncunun **günün başında** gördüğü satır). ⚠️ **TEKİLLEŞTİRİLDİ:** §2a adım 7 bu satırları **yazıyor**; D-6 onları **yerelleştiriyor** → tek edit, iki iş | `en.lproj:937,938` · `tr.lproj:933,934` · `QuestStripView.swift:38` | S | 4 | — | **§2a adım 7 ile TEK KALEM** |
| **43-19** | D-11 | Ayarlar gün-kapanışı referans satırı + **A-31 alıntı düzeltmesi** (`:186` bugün hiç gönderilmeyen bir cümleyi tırnaklıyor) | `NotificationsSettingsView.swift:186` altı | S | 4 | — | 43-15 |
| **43-20** | D-14 | **TR duplicate key + ölü `+5%` satırı** (`tr:437` "chain" ↔ `tr:984` "zincir" aynı anahtar) | `tr.lproj:437,984` · `en.lproj:403` · `tr.lproj:402` | S | 4 | — | G37'nin 58-duplicate temizliğine binici |
| **43-21** | D-2 ≡ A-33 | **Streak bildirimine deeplink** — `userInfo` hiç yok; Daily Return'de `:78`'de var. ⚠️ **AYNI KALEM, iki raporda iki ID** | `LFAStreakReminderScheduler.swift:48-56` · `AppDelegate.swift:138` | S | 3 | — | **43-38'in ve `reminder_opened`'ın önkoşulu** |
| **43-22** | I-1 | Bildirim kartı tap'i `item.deepLink`'e → `PushDeepLinkRouter`. *(Düzeltme: topic switch dört daldan üçü `break`, ama `SOCIAL`→`pushProfile` **var**)* | `Notifications.swift:280-303` · `AppDelegate.swift:146-152` (aynı yolu zaten kullanıyor) | S | 3 | **VAR** | §2a zincir kuralı |
| **43-23** | I-2 + I-2b | **Okunmadı noktası** (`openedAt == nil`) **+ önkoşulu:** Profile akordiyonu açılınca ilk 3 bildirim okunmadan okundu işaretleniyor (`markPreviewNotificationsAsRead()`) → I-2 land ettiği an bu görünür bir yalana döner. **Aynı commit** | `NotificationsItem.swift:55-68` · `NotificationsData.swift:16` · `Profile.swift:168-172, 287-292` | XS | 3 | **VAR** | tek commit |
| **43-24** | I-3 ⊕ §2b-d/6 | Boş/hata durumu `EmptyListView`'e devredilir (RE-READ), `notificationsErrorMessage` render edilir. ⚠️ **Bu, §2b-d adım 6'nın "10 boş durum" listesinin ATLANMIŞ 11. SİTESİ** | `Notifications.swift:186-234` → `EmptyListView.swift:16-17, 61-98` (`isError`/`retry`/`actionTitle` **landed**) · `UserViewModel.swift:90,203` | S | 3 | **VAR** | **§2b-d adım 6'ya eklenir** |
| **43-25** | S-1 ≡ A-17 (+S-1b, S-1c) | **Drawer Notifications satırına rozet** — `Profile.swift:157-166` deseninin **kopyası** (`badgeCount:` düz `Int`, PulseLedger'la teması yok → S-2 guard'ı bedavaya çözülür). **+S-1b:** rozet **üç canlı siteden** sökülür/hizalanır — `SideMenuView:496`, `ProfileHeader.swift:21` (→`pushAccountInfo` = en yanlış kapı), `Header.swift:33`; `HeaderView.swift:127` **ölü (`legacyContent`) — dokunulmaz**. **+S-1c:** `Avatar.onAppear` her `showBadge`'de sayaç isteği atıyor → tek noktaya iner | `SideMenuView.swift:150-152, :496` · `ProfileHeader.swift:21` · `Header.swift:33` · `Avatar.swift:60-64` | XS | 3 | **VAR** | ✅ A-17'nin tam kapsamı |
| **43-26** | S-3 | Ön plan push'u rozeti tazeler (bugün toast var, sayaç yok) | `AppDelegate.swift:114-127` | XS | 3 | **VAR** | A-40/A-41 ile aynı blok |
| **43-27** | N-1 ≡ EK-4 | **İki scheduler'ın copy'si `NSLocalizedString`'e** — bugün çıplak Swift literali, TR cihaz İngilizce push alıyor. **EN dizesi bayt-bayt sabit kalır** (tek-değişken kuralı korunur; bu bir copy testi değil **teslim yolu tamiri**) | `LFAStreakReminderScheduler.swift:53-54` · `DailyReturnReminderScheduler.swift:66-74` | S | 3 | — | **A-31/A-32'nin önkoşulu** |
| **43-28** | N-2 | Cihaz kaydı **uygulama diliyle** (`LanguageManager`), `Locale.current` değil | `NotificationsDevicesViewModel.swift:79` · `NotificationsSettingsView.swift:417` | XS | 3 | — | **32 sunucu şablonunun tamamını etkiler** |
| **43-29** | K-A1 ⭐ | **WITNESS CARD v0** — leaderboard satırı tıklanabilir olur; veri **zaten istemcide** (`LeaderBoardData.swift:18-28`), **sıfır backend**. Bugün satırda VIP dış halka (`:165-173`), taç (`:183-188`), `orderCrests` (`:191`), doktrin rozetleri (`:202-217`), unvan çipi (`:221-231`) çiziliyor ve **hiçbiri tıklanamıyor** (`Button|onTapGesture|NavigationLink` = **0**, bu turda yeniden doğrulandı). **E4 şartı:** `ScaleButtonStyle` (kanonik) kullanılır, `LeaderBoardListView.swift:76-86`'daki `.onAppear{loadMore()}` zinciri bozulmaz, `LazyVStack` scroll perf cihazda HUD ile kanıtlanır | `RankUserScore.swift:154-231` · `LeaderBoardListView.swift:74-86` | S | **2** | **VAR** ⭐ | **43-30 ile aynı build, K4 ile ASLA aynı turda** |
| **43-30** | C6 + E3 + E4 | **Dört hâl yasası** (alınabilir / mühürlü / kilitli-kısmi-ilerleme / SAHİP) + HighwayPass düğüm etiketleri. **ŞART E3:** beşinci `SEALED` kullanımı atlanmıştı (`SideMenuView.swift:806`) **ve kök çatışması var** — `UserStats.swift:153` + `ZeroLaw.swift:54` **`UNSEALED`** = "henüz sıralama mühürlenmedi". `SEALED` (kapı yok) ile `UNSEALED` (henüz rank yok) neredeyse zıt iki kelime, aynı kök. Yasa bunu **yazılı** ele almazsa kapatmayı iddia ettiği belirsizliği üretir | `HighwayPassView.swift:306-321,370-386` · `SideMenuView.swift:806` · `glossary_naming` | S | 3 | kısmen | §2b-d Adım 6 |
| **43-31** | C7a ⊕ §2b-d/0 | **ⓘ yuvası + Üç Sınıf sheet'i.** ⚠️ **TEKİLLEŞTİRİLDİ:** ⓘ **yeni bileşen değil** — §2b-d Adım 0'ın `RDLInfoButton`'ıdır ve **zaten mevcut** (`Components/Tutorial/RDLInfoButton.swift`, bu turda doğrulandı). Varış `CurrencyPrimerSheet.swift:22-59` | `PurchaseScreen.swift:147-149` · `RDLInfoButton.swift:19-40` · `CurrencyPrimerSheet.swift:22-59` | S | 2 | zayıf (PULL) | 43-07 · **§2b-d Adım 0 primitifi** |
| **43-32** | C5a + D5 | Forge **COST = ilerleme** + sınır kuralı **[HİPOTEZ+TEST: 0,15 — sayı `13-esikler.md`'den türetilmedi, etiketli]** + kazanma satırı (**gün sayısı flag-gated, bkz. 43-08**) | `QuantumForgeView.swift:441-470` | S | 3 | — | §5 madde 3 ile paralel |
| **43-33** | P-2 | Manage altına tek cümle: iptal ne alır / ne almaz | `SubscriptionStatus.swift:153-169, 510-514` | XS | 2 | — | 43-06 |
| **43-34** | D-A1 | **Doğrulama durumu alanın etiketinde** (`EMAIL ADDRESS (UNVERIFIED)` deseninin bizim hâlimiz) + `Send verification link`. `isVerified` bugün **tek referans**, hiçbir view basmıyor; `SessionManager.swift:139-141` hazır, çağıran yok | `AccountInfo.swift:96-100` · `AppUser.swift:19` · `SessionManager.swift:139-141` | S | 2 | — | T0-8 akrabası |
| **43-35** | N-4 ≡ S5+S6 | Kaydetme geri bildirimi + `.notDetermined`/`.denied` ayrımı (bugün `.notDetermined` kullanıcıya "iOS Ayarları'na git" diyor — henüz var olmayan anahtarı gösteriyor) | `NotificationsSettingsView.swift:54-56, 344, 409-433` | S | 3 | — | ✅ S5/S6 |
| **43-36** | V-3 | Build numarası sürüm satırına | `Settings.swift:274-282` | XS | 4 | — | S3 |
| **43-37** | S-2 | **"İKİ DEFTER" hükmü** glossary + `PulseLedger.swift` başına yorum (BE'de `daily-return/quest/season/events/daily-challenge` altında `sendNotificationEvent` grep = **0** → iki defter yapısal olarak ayrı) | `PulseLedger.swift:38-54` | XS | 4 | — | **§2a'nın yazılmamış kuralı** |

**BU BUILD bağlayıcı iç sıra:** 43-15 → (43-16 ∥ 43-17 ∥ 43-18 ∥ 43-19 ∥ 43-20) → 43-21 → (43-22 → 43-23 → 43-24) → (43-25 ∥ 43-26) → (43-27 ∥ 43-28) → **43-29** → (43-30 ∥ 43-31 ∥ 43-32) → (43-33 ∥ 43-34 ∥ 43-35 ∥ 43-36 ∥ 43-37).

---

## §4 SONRAKİ — açılıştan sonra (yeni yüzey · yeni şema · yeni SKU · karara bağlı)

| # | Kaynak | Kalem | dosya:satır | Boyut | Tier | İlk-sn bağ | Bağımlılık / şart |
|---|---|---|---|---|---|---|---|
| **43-38** | D-1 + EK-3 ⊕ A-30 | **Bildirim gerçek gün-kapanışına** — 22h sabiti **üç yerden** kalkar (rapor iki yer saymıştı): scheduler `:36`, `NotificationsSettingsView:151-164` toggle-ON dalı `22.0*60*60 - elapsed`, `LFAOmegatsuResultHost:318` `fireInSeconds: 22*60*60`. Üçü birden düzelmezse toggle yolu hatayı geri getirir. Formül: `min(max(reset−2sa, ilk yerel 10:00), reset−20dk)`; iki scheduler tek gece guard'ı | üç dosya, adı geçen satırlar | M | 3 | yok (app dışı) | **43-21'den önce açılamaz** · **A-30 ile aynı commit** · **grubun tek gerçek D1/D7 kaldıracı** |
| **43-39** | V-1 (+V-1b) | **`minVersion` kapısı** — `getAppInfo()` **0 çağıran**, `pushMaintenance` **0 çağıran**, şema hazır (`schema.prisma:1587-1592`). **Kapsam daraltıldı:** zorla-güncelleme kapısı; manuel "Check for Updates" `Settings.swift:260`'ta **zaten var** ve kalır | `AppInfoViewModel.swift:34-57` · `MainFlowRouter.swift:271-274` | M | 2 | — | **bozuk build'i durduran tek kol** · §0.5 kalkan |
| **43-40** | V-2 | **Ölü `AppVersionSheet` dirilir + `WHAT CHANGED`.** Notlar **gömülü statik** (`ReleaseNotes.swift`); backend kolonu **YOK**, **harcama YOK** | `Settings.swift:18,72-74,274-282` · `AppVersionSheet.swift:32-84` (`showAppVersion = true` repoda **0**) | S | 3 | — | K1 ölü-sheet ikizi |
| **43-41** | D-8 + EK-2 | **Streak kuralının doğrusu** — 4 canlı yüzey + **A-32 metni RET** + **6b′ metni RET**. Dört yüzeyin dördü de çıplak literal → yeni anahtar gerekir (**S değil M**) | `StreakTutorialSheet.swift:24-26` · `StreakHubView.swift:754` · `NotificationsSettingsView.swift:133` · `LFAStreakReminderScheduler.swift:54` · blok: `skill-ic-dunya:44,140` | M | 4 | — | ⛔ **§8/K1 kararı olmadan LAND EDİLEMEZ** · **E13'ün metni burada** |
| **43-42** | D-7 | StreakHub gün-penceresi satırı (`tomorrowRewardPreview` üstü; ≤4sa canlı) | `StreakHubView.swift:311-318` | S | 4 | — | 43-15 · §2b-d L2 |
| **43-43** | D-9+D-10+EK-6 | **İki sayaç tek saate + ungated 1Hz kapatılır** — `secondsRemaining(offset:)` verilmiyor (varsayılan 0 = **cihaz saati**) oysa `serverTime` DTO'da hazır; ayrıca reset 24sa uzaktayken koşulsuz 1Hz tik (**raporun kendi 120Hz kuralı mevcut ihlallere uygulanmamıştı**) | `DailyChallengeViewModel.swift:151-157` · `DailyChallengeService.swift:24` · `DailyChallengeActivityCard.swift:161,169-172` · `DailyChallengeView.swift:390,402-406` | S | 4 | — | 43-15 · performans bütçesi |
| **43-44** | D-13 | `'Europe/Istanbul'/'tr-TR'` sabit varsayılanı → cihazdan (`DeviceToken.timezone` NOT NULL, `schema.prisma:1006`; iOS `:421` zaten gönderiyor) | `preference.service.ts:43,69` | S | 4 | — | Global lansman kararı |
| **43-45** | A-9 + E2 + E5 | **`GET /showcase/:userId` salt-okunur** + iOS teslimi. Bugün yalnız `GET /` + `POST /` (bu turda doğrulandı). **ŞART E2:** `getPublicShowcase` **yalnız** `{name,imageUrl,level}` döner; mevcut `showcase.service.ts:6-62` **yeniden kullanılmaz** (`:39` `quantity`, `:16` `getBadgeStatus`, `:37` ham `itemId` sızar) ve bu bir **teste pinlenir**. **E5 düzeltmesi:** kataloğun `avatar.service.ts:19` atfı yanlış — `:19` allowlist ve uygulanmış bir fix; gerçek açık **yazma tarafında** (`User.avatarUrl` sunucu doğrulaması yok) | `showcase.route.ts:47-48` · yeni `getPublicShowcase` · `ShowcaseManagement.swift:12` (bugün tek tüketici) | M | **2** | — | **43-29'dan sonra** · güvenlik incelemesi şart · katalog Kova-2 |
| **43-46** | A-3 + E1 | **THE STANDING** üç eksen künyesi + **THE SOURCE** (`RDLInfoButton`) + **E1: sıradaki eşik** (analiz A/7'nin "sonraki eşik" yarısı raporda eksikti). Eşik `RecordsLedger.swift:40-58`'den **türetilir**, elle yazılmaz. Sıfır hâli `ZeroLaw.toTarget` (`:67`) | yeni leaf · `SignalProgress.swift:13-30` · `RDLInfoButton.swift` · `ZeroLaw.swift:50-67` | M | 3 | kısmen | §2b-d L3 codex'i besler · §0 Dalga-3 ile **çakışmaz** (üst bara konmaz) |
| **43-47** | A-4 + E3 | **`UserStats` → THE RECORD üç sekme** (rank içeriği 3. sekmeye). **ŞART E3:** rota anahtarı (`MainTabView.swift:741` deeplink `case "leaderboard"`), coachmark anchor'ı ve mevcut analytics adı **değişmez** — yalnız görünen metin | `UserStats.swift:74-116` · `Profile.swift:203-213` · `CharacterHeroCard.swift:266-278` | M | 3 | — | **§0 Dalga-6 `TabBarItem` terfisinden SONRA** |
| **43-48** | A-5 + D5 | **Dört sayı, dört görsel dil** (eşik cetveli / bakla dizisi / bar+çentik / halka) + **payda kuralı** (`totalExecutions` grafiksiz). **Bütçe düzeltmesi:** "35ms×4 ≤210ms" aritmetik olarak imkânsız — `RDLMotion.swift:40` `reveal=0.22` + `:56` `stagger=0.035` → uçtan uca **325ms**. Bütçe **≤360ms** yazılır ya da öğe sayısı 3'e iner. Sayı token'dan türetilir | `schema.prisma:953-971` (`currentStreak:954`, `longestStreak:955`, `longestChainCount:966`, `bestPeakAps:970`) | M | 3 | — | `StreakHubView.swift:596` GeometryReader deseni **kopyalanmaz** |
| **43-49** | A-6 | **THE JOURNAL — oyunun yazdığı tarihli defter** (`journal.entries.v1`, client, FIFO 50). **Oyuncu YAZAMAZ** (UGC yasağı, §6/R1). Motor mevcut: `RecordsLedger.swift:40-58` + `CharacterHeroCard.swift:672-687` all-time taban | mevcut motorlar | M | 3 | **VAR** (boş defter + "sıradaki iz") | §2b-d adım 6 · **§2a'ya GİRMEZ** (R12) · **D6 düzeltmesi:** `CharacterHeroCard.swift:266` `if chronicle.count >= 2` → yeni oyuncuda anıt hiç çizilmez; tetikleyici **dönen** oyuncu için canlı, **yeni** oyuncu için Profile satırından gelir; kapı **değişmez** |
| **43-50** | A-7 | `▲ NEW` mührü defterin o satırına açılır | `CharacterHeroCard.swift:644-653` · `RecordsLedger.swift:71-75` `isFresh` | XS | 3 | — | 43-49 |
| **43-51** | A-8 | Profile **12→11 hedef + 4 bölüm** (`YOU/HOLDINGS/PEOPLE/HELP`); `Showcase` satırı RECORD'a iner | `Profile.swift:106-268` (12 hedef: `:114,122,139,152,165,183,197,211,225,241,250,265`) | S | 4 | — | 43-47 · karar yükü hükmü |
| **43-52** | A-10 | Tek elemanlı oyun seçici kalkar | `UserStats.swift:74-96` · `StatisticsViewModel.swift:18,22-24` (`["lfa"]`) | XS | 4 | — | 43-47 |
| **43-53** | A-11 | `IdentityTitleNameplate` THE RECORD başlığına (bugün yalnız `TerminalCaravanView:440` + `LFAPlayView:996`) | `IdentityTitleNameplate.swift:15` | XS | 3 | — | 43-47 |
| **43-54** | N-5 ≡ A-48 | 5 konu tek katlanabilir bloğa | `NotificationsSettingsView.swift:264-292` | S | 4 | — | ✅ A-48 |
| **43-55** | I-4 | `dismissedAt` migration + `DELETE /deliveries/:id` (mevcut `deleteMany` `delivery.service.ts:175-193` telemetriyi yok ediyor) | BE + iOS | M | 4 | — | Kova 2 |
| **43-56** | I-5 | Sayfalama — backend keyset **hazır** (`delivery.service.ts:101-115`), istemci `UserViewModel.swift:186` `limit:20`'de duruyor | iOS | S | 4 | — | Kova 2 |
| **43-57** | I-6 | Inbox gövdesine `lineLimit(3)` + `Read more`. *(Gerekçe düzeltildi: `truncatedDescription` **ölü kod değil** — `isDetail:false` yolunda, Profile önizlemesinde canlı)* | `NotificationsItem.swift:20-24` | S | 4 | — | Kova 2 |
| **43-58** | D-A2 | "BU CİHAZ" tek satırı | `AccountInfo.swift` | XS | 4 | — | Kova 2 |
| **43-59** | D-A3 | `EditItem` → `ReadOnlyField` yeniden adlandırma | paylaşılan bileşen | XS | 4 | — | Kova 2 (açılış öncesi call-site süpürmesi yapılmaz) |
| **43-60** | C4c-2 | Doktrin **yeniden-stok cron'u** (`STOCK_QTY=3`, cron **yok** → üç satıştan sonra oyunun en büyük Gold sink'i sessizce kapanıyor) + "tükendi — kervan dönecek" boş durumu | `seed-bushido-line.ts:26` + `scheduler.ts` | S | 3 | — | katalog K5 (tek iş) · **Adım 0 prod sorgusundan sonra** |
| **43-61** | C4a′ | **Doktrin KARAKTER şeması** — ⚠️ **YENİDEN ÇERÇEVELENDİ:** vitrin raporu bunu "satılan kostüm hattının şeması" diye yazmıştı; The Reader'ın 2026-08-11 direktifi ayrımı tersine kurdu: **karakter KAZANILIR** (etkinlik başarısı + sıralama rank ödülü), ayrı slot, `Item` tablosunda DEĞİL → drop havuzuna giremez, pazarda listelenemez. Repo genelinde `Character|Costume|Regalia` = **0 eşleşme** | `schema.prisma` (sıfırdan) | **L** | 4 | — | **§8/K3 kararına bağlı** · §5 madde 11'den sonra |
| **43-62** | C4b′ + E1 | **KOSTÜM kartı** — çift kapı, çift çubuk (Kapı A kapalıyken **fiyat YOK** = ölü buton yasağı). BUSHIDO/TEMPEST/TETSU artık kostüm; hiçbir güç taşımaz | yeni `DoctrineCostumeCard.swift` · `IdentityLinesRail.swift:78-162` | **L** | 3 | VAR (43-61 sonrası) | ⚠️ **K4 THE MOUNT ile ÇAKIŞIR** — K4'ün yazılı çürütme eşiği (`katalog:87`) tek-değişkenli tur şart koşuyor. **Sıra: K4 testi → sonuç → 43-62** |
| **43-63** | 21′ | **İsim rozeti / görünürlük flair'i** — analiz maddesi 21'in reddi **aşırı genişti**: DM/klan/mesaj hızı RET (yüzey yok), ama **halka açık isim yüzeyi VAR** (`SignalLeaderboardSheet.swift:171` `Text(entry.username)`). Kozmetik-only Gold sink | `SignalLeaderboardSheet.swift:171` · `LeaderBoard.swift` | M | 4 | — | 43-61 **ve** K4 sonucundan sonra |

---

## §5 PLANLA KAYNAŞMA — hangi kalem plan §X'i besler / çakışır

### 5.1 · BESLER (plan adımının içine girer, ayrı iş değil)

| Plan adımı | Beslenen kalem | Nasıl |
|---|---|---|
| **§2a adım 6** — `PulseCollectStrip` Terminal'e | **43-16** | Gün-defteri çipi strip'in İÇİNE girer. İki bileşen yazılmaz |
| **§2a adım 7** — quest boş durumu | **43-18** | §2a satırı yazar, 43-18 onu `Localizable.strings`'e alır. Tek edit |
| **§2a adım 4** — akordiyon rollup rozetleri | **43-25** | Notifications satırı rozeti aynı `pulseCount/pulseKind` API'siyle; A-17 zaten skill listesinde |
| **§2b-d Adım 0** — `RDLInfoButton` primitifi | **43-31 · 43-46** | ⓘ **yeni bileşen değil**; `RDLInfoButton.swift` mevcut ve kullanılır |
| **§2b-d Adım 6** — 10 boş durum | **43-24** | Notifications ekranı **atlanmış 11. site**; listeye eklenir |
| **§2b-d Adım 4 (K4)** — para kuralı satırı + `CurrencyPrimerSheet` | **43-07 · 43-08 · 43-31** | Üçü de aynı L3 codex'e iniyor; kartlar ve başlık **değişmez** (kanon temiz, `en:971-974`) |
| **§2b-d L3 codex** | **43-46 (THE SOURCE)** | Üç eksenin kaynağı codex katmanının kimlik yüzeyindeki hâli |
| **§0 Dalga 3** — top bar okunabilirlik + STREAK rozeti | **43-11** | `SignalStreakBar` `levelBadge` sökümü Dalga 3'ün "üst barda genişlik değişmez" kuralıyla aynı aile; **çakışmaz** (farklı bileşen: `StreakBadgeView`) |
| **§0 Dalga 6** — `TabBarItem` terfisi | **43-47** | THE RECORD üç sekmesi **terfi etmiş** `TabBarItem`'ı kullanır → **Dalga 6'dan SONRA** |
| **CHRONICLE** (`CharacterHeroCard:145-176, :547-688`, `RecordsLedger:40-58`) | **43-49 · 43-50** | ⚠️ Analiz "CHRONICLE kod yok" diyordu — **YANLIŞ, canlı.** JOURNAL yeni motor değil, mevcut motorun **tarihli defter görünümü** |
| **K1** (LFA el kitabı kapısı) | **43-40** | Ölü-sheet ikizi: `AppVersionSheet` de `showAppVersion = true` hiç olmuyor (`showTutorial` ile aynı hastalık) |
| **K5** (envanter tier köprüsü) | **43-13** | "Bu parça hiçbir stat vermez" etiketi K5'in kimlik-prefix dalı |
| **K6** (quest boşken görünmez) | **43-18** | Aynı yüzey |
| **§4.5 / FOUNDER≠GENESIS** | **43-11 · 43-05/E4** | Aynı hüküm ailesi: satın alınan şey kazanılmışın adını/rütbesini taşıyamaz |
| **§5 madde 6** (T0-1/T0-2 ASC) | **43-04 · 43-05** | ASC ürünleri girildiği an `owned` hâli olmadan vitrin yanlış olur |
| **§5 madde 9** (recla copy) | **43-03 · 43-07 · 43-08** | Mağaza copy turunun aynı dosyaları |
| **§0.5 kalkan** | **43-39** | `minVersion` kapısı kalkanın istemci tarafındaki ikizi |
| **A-30 / A-31 / A-32 / A-33 / A-49 / A-48 / A-17** | **43-38 · 43-19 · 43-41 · 43-21 · 43-09 · 43-54 · 43-25** | Yedisi de skill listesinde **zaten var** — 43 ekran bunları **doğruladı ve kapsamını genişletti**, yeni kalem üretmedi |

### 5.2 · ÇAKIŞIR (karar / sıra yazılmadan land edilemez)

| # | Çakışma | Çözüm |
|---|---|---|
| **Ç1** | **43-29 (WITNESS CARD) ↔ A-3 (navigatör: `pushLeaderBoard` iki bardan sökülür)** | ⚠️ Kimlik raporu leaderboard'ın "ilk oturumda erişilebilir" olduğunu `TopNavigatorBar:231` + `HeaderView:70` ile gerekçelendirdi — **A-3 tam bu ikisini söküyor.** Bu turda tam sayım yapıldı: `pushLeaderBoard` **6 çağrı yeri** (rapor 3 saymıştı). A-3'ten sonra ayakta kalanlar: `HeaderView:148`, `ScoreHeading:56` (online sayacına gizli tap — keşfedilemez), **`LFAPairSelectCard:167` `.rank`** (LFA mod sheet), `SideMenuView:148`, deeplink `MainTabView:741`. → **43-29'un ilk-oturum iddiası AYAKTA KALIR**, ama gerekçesi değişir: kapı LFA mod sheet'idir ve G5 o sheet'i `ÖLÇ / MEASURE` diye zaten yeniden adlandırıyor. **Yazılır: A-3 ile 43-29 aynı build'de gidebilir; 43-29'un gerekçesinde `LFAPairSelectCard:167` alıntılanır, sökülen iki bar değil** |
| **Ç2** | **43-29 / 43-45 ↔ katalog K4 (THE MOUNT $1.99)** | K4'ün **yazılı çürütme eşiği** var (`katalog:87`): *"Tek başına ship edilir, o turda başka hiçbir mağaza yüzeyi değişmez"* — ≥%8 / %3-8 / <%3. Witness card + showcase aynı turda giderse tek-değişkenli test **kirlenir**. **Hüküm: "önce/sonra" değil — ASLA AYNI TURDA**, aralarında oturma payı |
| **Ç3** | **43-62 (Gold kostüm kartı) ↔ K4 (USD regalia)** | Aynı kozmetik tezi, iki para birimi. **Sıra bağlayıcı: K4 testi → sonuç → 43-62** |
| **Ç4** | **43-16 ↔ §2a adım 6** | Aynı yüzey, iki bileşen önerisi → **tekilleştirildi** (yukarıda) |
| **Ç5** | **43-18 ↔ §2a adım 7** | Aynı iki satır → **tekilleştirildi** |
| **Ç6** | **43-21 ↔ A-33** · **43-25 ↔ A-17** · **43-27 ↔ A-31/A-32 reçetesi** | Üçü de **aynı kalem, iki ID** → tekilleştirildi |
| **Ç7** | **43-41 ↔ skill 6b′ (ilk-oturum primer'ı)** | 6b′ metni üç yerinden yanlış (§1/E13). **6b′ BLOKLANIR** — 43-41 ile aynı karara (§8/K1) bağlı. 6b′ oyunun **en yüksek bahisli** yüzeyi (ilk oturum); A-32'den tehlikeli |
| **Ç8** | **43-03 ↔ Ⓤ55** (`showStoreGuide`'a erişim yolu açmak) | Ⓤ55 **43-03 inmeden inemez**, yoksa dört uydurma sayı canlıya çıkar |
| **Ç9** | **43-11 ↔ katalog §5/S1** ($44.99 Ultimate kararı) | `signalLevel`'i yüzeyden indirmek "paidTier 4 → Lv.4" çelişkisini **gizler**, çözmez. Ultimate kararı verilince kolon da yeniden değerlendirilir. Bugünkü iş sökümdür, düzeltme değil — **yazılır** |
| **Ç10** | **43-61 ↔ katalog K5 kanon cümlesi (§5/S2)** | Kataloğun "yaldıza taşı" önerisi **ARTIK GEÇERSİZ** (memory `project_doktrin_karakterleri`: tasarım değişti). Kanon cümlesi karakter/kostüm ayrımını söylemeli. **§8/K3** |
| **Ç11** | **43-09 (BE-1/BE-2) ↔ §5 madde 2 (build 232)** | İkisi de **backend deploy**; §2b-d ise iOS copy turu. Beyan edilmemiş bir backend deploy'u iOS build'ine iliştirmek yanlış. **43-09 kendi deploy'udur** (§5 madde 2'nin *yanında*, içinde değil) |
| **Ç12** | **43-49 (JOURNAL) ↔ §2a sinyal ağı** | JOURNAL **ledger'a girmez** (R12). Kayıt: defter bir claim kaynağı değil, bir sergi yüzeyidir |
| **Ç13** | **43-47 ↔ §0 Dalga 6** | Bağımlılık (yukarıda) |
| **Ç14** | **43-30 (SEALED dört hâl) ↔ `ZeroLaw` UNSEALED** | Kök çatışması yazılı ele alınmazsa yasa kendi belirsizliğini üretir (E3) |

---

## §6 REDDEDİLENLER — emsalde var, bizde olmayacak (gerekçeli)

### 6.1 · Analizin kendi "KOPYALANMAYACAKLAR" listesi — dördü de onaylandı, gerekçeleri kodda doğrulandı

| Emsaldeki | Ret gerekçesi | Bizim karşılığımız |
|---|---|---|
| `COMING SOON` (kart hapı + başlık parantezi + buton, üç yerde) | Karanlık vaat yasağı. Tarih verilemeyen vaat bir borçtur | **`Sealed.` / `Mühürlü.`** — canlı ve doğru kullanılıyor (`tr.lproj:1180`, `guest.entry.disabledBody`). **Yeni şart (E3):** `SEALED` ↔ `UNSEALED` kök çatışması yazılı ele alınır |
| `(TEMPORARILY UNAVAILABLE)` **başlıkta** | Durum ürün adı hâline geliyor | Durum **hâl katmanında** (43-30 dört hâl yasası), asla adda |
| Üstü çizili çapa fiyat + `Save $120.00 vs monthly` | Fiyat/çapa uydurma yasağı. Apple yıllık planın fiyatını **kendi** beyan eder; ikinci bir "tasarruf" iddiası ancak Apple'ın rakamıyla yazılabilir | Yok. `.storekit` hijyeni (43-02) tam tersi iş: **var olan fiyatı doğru yazmak** |
| `SOLD OUT` damgası + `$500/mo` + `ASK ABOUT VANGUARD` | Sahte kıtlık **+ uygulama dışı satış** (Apple 3.1.1) | Yok. Gerçek pencere (`genesis_founder` 72s) sahte kıtlık değildir — pencere gerçek olduğu sürece |
| `Rate Locked While Subscribed` | "Ayrılırsan kaybedersin" korkusuyla tutma. Bizim ilkemiz **bedeli** anlatır, **kaybı tehdit etmez** | A-35'in dili: *"En iyi serin N gün. Bugün yine Gün Bir — bedelin tamamı bu."* Bedeli adlandırır, tehdit etmez |
| `SPEED UP — bekleme süresini %25 azaltır` | Zahmetsizlik yasağı (Aşama-5 karşı-konumlamanın tam tersi) | Coin ile alınan hiçbir şey **hız** taşımaz; kapasite/görünürlük/kozmetik |
| Kırpılan açıklamalar (`"in ever…"`) | Kart taşıyamadığı bilgiyi taşımaya çalışıyor | `RDLInfoButton` + kalıcı etiket (§2b-d L2/L3) |
| `✕` kare/daire tutarsızlığı | Tek hareket sözlüğü yok | `RDLMotion` (§0 Dalga 0) tam bunun için var |
| `QUIT` kırmızı butonu | **RET DEĞİL — KORUNUR.** İptalin gizlenmemesi dürüsttür | Bizde karşılığı zaten var; 43-33 onu cümleyle destekler |

### 6.2 · Dört raporun reddettikleri — hepsi onaylandı

| # | Reddedilen | Gerekçe (kodda doğrulanmış) |
|---|---|---|
| **R1** | **Oyuncunun yazdığı JOURNEY** (tarihli serbest metin + @mention + ekli görsel) | UGC → Apple 1.2 moderasyon yükümlülüğü. `docs/review-notes.md`'de UGC/moderation grep = **0**. **Dönüştürüldü:** 43-49 = **oyunun yazdığı** defter |
| **R2** | Custom status · custom background · bio | Aynı UGC sınıfı, sıfır bağ getirisi, moderasyon borcu |
| **R3** | **`+192%` POWER LEVEL yüzdesi** | Bizim "power level" karşılığımız (`signalLevel`) **içi boş** — ve daha kötüsü, doldurmaya kalkmak yanlış olur: **sıralama ÇİĞ APS'ye bağlı**, item çarpanı YOK (`lfa.redis.ts:190-200` `scoreBN += 1n`, kodun kendi yorumu "Combo/damage çarpanı YOK"). Bir yüzde uydurmak fiyat/çapa uydurma yasağının kimlik yüzeyindeki hâli olurdu |
| **R8** | Rütbe adlarının yeniden icadı | `SetCompletionHost.swift:46-52` `STILL HAND/STORMBORN/UNBROKEN` **zaten kanonik ad** |
| **R9** | Günlük geçmiş grafiği (`706 days` çizgi grafiği) | `schema.prisma:953-978`'de yalnız `current` + `longest` var; günlük seri kaydı **yok**. Grafik çizmek veri uydurmaktır |
| **D-17** | **🔴 Kullanıcı seçimli timezone + gün sıfırlama saati** (analizin "EN KRİTİK BULGU"su) | **Dört yerde yazılı, değişmez:** `schema.prisma:2498,2608` · `daily-return.service.ts:6-8` · `quest.service.ts:9`; ve `DailyChallengeView.swift:423` ekranda **söz veriyor**: *"Same modifier worldwide each UTC day."* `utils/time.ts:51-74` DAILY/WEEKLY/MONTHLY **yapısal olarak global**. tz-shopping kapısı ayrıca `tme.service.ts:160-161`'de bilinçli kapatılmış ("Ayarlanamaz"). **Dönüştürüldü:** sabit UTC gün + **cihazın yerel saatiyle yazılmış kapanış** (43-15/17/19/38/42) — kişiselleştirme değil, **çeviri** |
| **D-18** | **Kullanıcının kendi yazdığı görev** (TME protokolünün ekran hâli gibi görünen) | `TextEditor` grep = **0** → yeni UGC yüzeyi + Apple 1.2 yükümlülüğü. **Karşılığımız zaten canlı:** `quest.service.ts:73-102` deterministik günlük 3'lü set = "sistem reçete verir" yarısı teslim edilmiş. **Kayda geçer ki tekrar önerilmesin** |
| **E-3** | Checklist **paylaşma** | Sosyal kanıt üretimi ama dışa akan içerik = moderasyon + marka riski; sıfır kod hazırlığı |
| **E-4** | Üst barda geri sayım | §0 Dalga 3: *"üst barda GENİŞLİK değişmez"* + *"üst barda ambient loop ASLA"* (%100 ekranda kalma = kalıcı pil vergisi) |
| **E1** | **2FA + kurtarma kodları** | İki repoda `twofactor|totp|recoverycode` grep = **0**. Korunacak bir risk yüzeyi yok; yeni destek/kurtarma yükü var |
| **E2** | **Connected Devices listesi** | `device.service.ts:51-62` her kayıtta diğer token'ları `enabled:false` yapıyor → liste **yapısal olarak** 1 satır. *(Gerekçe düzeltmesi: `revokeRefreshTokens` grep **0 değil** — `auth.controller.ts:469`, resetPassword akışında. Primitif VAR, kullanıcıya açılmamış. Bu E2'yi **güçlendirir**: 43-10 ekran açmadan da revoke ediyor)* |
| **E9** | Sezon-yanma push'u | Öncülü yakında yanlış olacak (`e385c57`: kazanılmış premium tier artık yanmıyor). **Bu turun en iyi muhakemesi** |
| **E12** | Yeni `.caf` ses yatağı | **Harcamasız kaynağı yazılmadan açılmaz** (MONEY IN kuralı) |
| **I-7** | Inbox başlığına ⚙ kapısı | Karar yükü ihlali (aynı ekranda ✕ + 3. kontrol) **ve kapı doğru yerde zaten var**: `Notifications.swift:218-220` bildirimi olmayan oyuncuya ayar kapısı gösteriyor, olana göstermiyor — kusur değil, isabetli karar |
| **21 (kısmi)** | DM hakkı · klan kurma · mesaj hızı | P2P yok (launch kararı), teslim edilemez vaat. *(İsim rozeti alt sınıfı RET değil ERTELENİR → 43-63)* |
| — | Fatura geçmişi · kayıtlı ödeme yöntemi | Apple'da yaşıyor; uygulama içinde ikizini çizmek yanlış beyan riski |
| — | Affiliate / Refer a Friend | P2P yok; kataloğun `OPEN SEAT` kalemi Kova-3'te ve **ölçülebilir arkadaş grafiği** ön koşuluna bağlı |
| — | `Provide Feedback` | **ZATEN VAR** — `Settings.swift:239` `Write to us` (e-posta kopyalar). Yeni iş yok, kayda geçer |
| — | Device/Session ID görünürlüğü | **Kısmen zaten var** — `AppVersionSheet` sürüm+build+platform üçlüsünü veriyor (43-40 ile dirilir). Ham session ID gösterimi destek getirisi < güven maliyeti |
| — | `Saved Messages` (kendine not) | UGC sınıfı. Dürüst karşılığı **oyunun yazdığı** defter (43-49) |

---

## §7 ÖLÇÜM — kova başına olay + ÖNCEDEN yazılı sinyal eşiği

**Demir kural:** eşik kod yazılmadan sabitlenir; eşiğe ulaşmayan sayı **okunmaz** (post-hoc eşik = kendini kandırma).

### ŞİMDİ kovası

| Olay | Neyi ölçer | Eşik (önceden yazılı) |
|---|---|---|
| **`install_id`** (M-0, `AnalyticsManager`) | Hiçbir oranın paydası yok | **XS, her şeyden önce.** Olmadan hiçbir tur oran üretmez |
| `store_card_state{packKey, state: buyable\|owned}` | 43-04/43-05 | **≥50 mağaza açılışı** birikmeden `owned` oranı okunmaz. Beklenen: bugün `owned` = **0** çıkmalı (ölü Set); >0 çıkarsa hesaplama yanlış |
| `restore_result{restored\|nothing\|syncFailed\|ownedByOther}` | S11 + 43-05 | **≥30 restore.** `ownedByOther` >%5 ise hesap-eşleme sorunu var, copy değil |
| `purchase_fail{reason}` | Para yolu | Mevcut; `reason` alanı doldurulur |
| `subscription_card_view{hasExpiry, autoRenew}` | 43-06 | **Ölçülmez** — doğru olduğu için iner (Apple 3.1.2) |
| `.storekit` fiyatı · StoreGuideModal · BE-1/BE-6 | 43-02, 43-03, 43-09, 43-10 | **ÖLÇÜLMEZ.** Compliance ve doğruluk kalemleridir; dönüşüm karşılığı aramak yanlış çerçevedir |

### BU BUILD kovası

| Olay | Neyi ölçer | Eşik |
|---|---|---|
| `day_open` / `day_close_seen` | 43-15/16/17/19 gün-sınırı zinciri | **≥500 gösterim.** `day_close_seen/day_open` <%40 ise satır görünmüyordur — metin suçlu değil, yer suçlu |
| `reminder_scheduled` / `reminder_opened` | 43-21, 43-27 | **≥200 teslim.** **D1 A/B YAPILMAZ** (kohort yok) |
| **`witness_card_open{source}`** | **43-29** ⭐ | **≥200 açılış** birikmeden okuma yok. `source` dağılımı Ç1'i çözer: `lfa_mode_sheet` payı <%20 ise kapı gerçekten gömüldü demektir ve §8/K4 kararı yeniden açılır |
| `pulse_badge_tap` / `pulse_badge_arrived` | 43-25, 43-16 | **≥200 tap.** `arrived/tap` **<%90** ise rozet yanlış yere gidiyor |
| `notification_open{unread}` | 43-22, 43-23 | **≥150 açılış.** 43-23 öncesi/sonrası okunmamış oranı düşmüyorsa `markPreviewNotificationsAsRead` hâlâ yiyordur |
| `store_primer_open` (ⓘ) | 43-31 | **≥100 açılış.** PULL yüzeyi — düşük sayı **başarısızlık değil**; sıfır ise ⓘ görünmüyordur |
| `error_shown{key}` + 60sn terk | 43-12, 43-35 | **≥200 gösterim/anahtar.** Terk >%30 olan anahtar yeniden yazılır; altındakiler **dokunulmaz** |

### SONRAKİ kovası

| Olay | Neyi ölçer | Eşik |
|---|---|---|
| `reminder_fired{slot}` ↔ 30dk içinde `app_open` | **43-38** (teslim saati — grubun tek gerçek D1/D7 kaldıracı) | **≥300 `reminder_fired`.** Saat değişikliği **TEK DEĞİŞKEN**; 30-dk-açılış **+10 puan** artmazsa metin suçludur, saat değil |
| `record_tab_open{tab}` | 43-47 | **≥200 açılış.** Bir sekme <%5 ise sekme katlanır |
| `journal_seen` / `journal_entry_written{by:"system"}` | 43-49 | **≥200 görüntüleme.** `by` alanı **daima `system`** — oyuncu yazamaz (R1) |
| `showcase_seen_by_other` | 43-45 | **≥200** birikmeden THE PLINTH $2.99 **açılmaz** (katalog `:201`) |
| K4 THE MOUNT attach | katalog K4 | **≥%8 → kozmetik hattı açılır · %3-8 → yalnız pass regalia · <%3 → tez ÇÜRÜDÜ.** Tek değişkenli tur; o turda başka hiçbir mağaza yüzeyi değişmez |
| İLK AY giriş teklifi | katalog K2 | **≥30 intro satın alma** birikmeden 2. ay oranı okunmaz |
| 43-61/62 doktrin karakterleri | — | **Eşik henüz yazılamaz** — ürün tanımı §8/K3'e bağlı. Karar verilene kadar **eşik yazmak da yasak** (uydurma eşik = uydurma sonuç) |

### Ölçülemeyecekler — şimdi yazılıyor ki sonra "sonuç" sanılmasın

- Tüm **ARZU** puanları: CIA oyuncu görüşmesi yapılmadı → **`[HİPOTEZ]`** kalır (5 oyuncu, üçü ödemiş ikisi ödememiş; `referans/07` dış inceleme kuralı).
- Compliance kalemleri (43-02, 43-06, 43-09, 43-10, 43-34): **doğru oldukları için** iner.
- 43-11 (`signalLevel` sökümü): kaldırılan bir yüzeyin "etkisi" ölçülemez; ölçülecek olan Ultimate kararının kendisidir (§8/K2).

---

## §8 KARARA KALAN — dört madde, sade dille

### K1 · Giriş yapmak bir Omegatsu sayıyor. Bu tasarım mı, hata mı?

**Olan şu:** Oyuncu uygulamayı açıp kimliğini doğruladığında sunucu `auth.ts:86` → `ensureDailyStreak` → `recordActivity(userId,'EXECUTE',0)` çalıştırıyor. `'EXECUTE'` tipi olduğu için yalnız P1X değil, **`currentChainCount +1`**, **`totalExecutions +1`**, **`signalXp +10`** de yazılıyor. Yani **tek bir HTTP isteği, sunucuda tamamlanmış bir Omegatsu zinciri olarak sayılıyor.** Aynı çağrı `wssOnline.ts:109`'da bir kez daha var. Oyunun kendi eğitimi (`LFATutorialView.swift:111`) *"Every Omegatsu = +1 chain"* diyor — sunucuda doğru değil.

| Seçenek | Bedel |
|---|---|
| **(a) Tasarım kabul edilir** — ekran bunu itiraf eden dille yazılır (*"Uğramak sayacı tutar"*) | Ucuz (yalnız copy). Ama `LFATutorialView:111`'in cümlesi yalan kalır ve düzeltilmesi gerekir; "zincir" kelimesi iki anlam taşımaya başlar |
| **(b) Hata kabul edilir** — `recordActivity` çağrısı streak-only bir yola çevrilir | M + risk: bugünkü her oyuncunun `chainCount`/`totalExecutions` sayısı şişkin; düzeltme geçmişi **düşürür** (kazanımın geri alınması gibi görünür) |

**Neden şimdi:** Bu karar **43-41'i** (streak kuralının doğrusu, 4 canlı yüzey) **ve 6b′'yi** (ilk oturumun bildirim primer'ı = §1/E13, zincirin en yüksek bahisli yeni halkası) bloke ediyor. Karar tersine çıkarsa yazılan metin **yanlış olanı kanonlaştırmış** olur.

### K2 · $44.99 Ultimate ve abonelik hattının geleceği

Katalog §5/S1 açık: içeriği (10M Gold = 222.272 Gold/$, en iyi paketin **89 katı**) submission'a gidemez.
**(a)** ASC'de satıştan kaldır + grandfather · **(b)** güç-içermeyen destekçi kademesine çevir, fiyatı koru.
İkinci yarısı: **4→2 göç ilk sürümden önce mi sonra mı?**
**Bedel:** karar verilmeden abonelik copy'sinin **kalıcı** hâli yazılamaz — bugünkü rewrite'lar (🔴1-4, 🟡13-21) *geçici zorunlu düzeltmelerdir*. Ayrıca **43-11** bu kararla akraba: `paidTier===4 → Lv.4` çelişkisini bugün **gizliyoruz**, çözmüyoruz.
**Girdi:** canlı abone dağılımı (Adım 0 SSH sorgusu, 15 dk). *(Kısmi veri var: 12 aktif abonelik, T0-3 çift tahsilat değil.)*

### K3 · Doktrin karakterleri v1 — açılıştan önce mi sonra mı?

Yeni yön (2026-08-11): **karakter KAZANILIR** (etkinlik + rank ödülü, ayrı slot, `Item` değil) · **BUSHIDO/TEMPEST/TETSU → KOSTÜM** (satılır).
**(a) Açılıştan önce:** L boyut yeni backend subsystem (`Character|Costume|Regalia` repo genelinde **0 eşleşme**) + yeni kart + cron. **Açılışı geciktirir, gelir getirmez, ilk-saniye bağı yoktur.**
**(b) Açılıştan sonra:** o zaman `Onboarding.swift:326`'nın kanon cümlesi **bugünün gerçeğine** göre yazılmalı — doktrin parçaları vendor'da 25.000-120.000 Gold'a satılıyor. Kataloğun "yaldıza taşı" önerisi **artık geçersiz** (tasarım değişti). Yerine geçecek cümle bu turda **yazılmadı** — bir karar bekliyor.
**Bedel:** (a) takvim · (b) bir turluk ara-cümle yazma işi + 43-13'ün etiketinin tek savunma hattı olması.

### K4 · Leaderboard'ın kapısı — seyirci yüzeyi ne kadar derinde kalsın?

A-3, `pushLeaderBoard`'ı iki nav barından söküyor (gerekçe sağlam: `TopNavigatorBar.swift:225-230` kodun kendi itirafı — *"kullanıcı sidebar'ı kapatınca leaderboard'a düşer"*; iptal jesti onaya çevrilemez).
Sonuç: seyirci yüzeyi (43-29, bu turun **tek gerçek ilk-saniye bağ kalemi**) LFA mod sheet'i + çekmece ardında kalır.
**(a) A-3 tam uygulanır** — kapı `ÖLÇ/MEASURE` sheet'i olur; ucuz, tutarlı, ama bir dokunuş daha derin.
**(b) Bir barda AÇIK BUTON bırakılır** — jest değil, etiketli buton. A-3'ün gerekçesini ihlal etmez (sorun jestin kendisiydi), ama bir bar öğesi daha eklenir (§0 Dalga 3 "üst barda genişlik değişmez" bütçesi).
**Bedel:** (a) `witness_card_open` düşük çıkarsa üç ay kaybedilir · (b) üst bar bütçesinden bir slot.
*Not: bu karar `witness_card_open{source}` ölçümüyle **sonradan** da düzeltilebilir — dört karardan geri alınması en ucuz olanı.*

---

## §9 [ARAŞTIRILMADI]

| # | Ne | Kimi bloke ediyor | Nasıl kapanır |
|---|---|---|---|
| **9.1** | **Prod flag gerçeği:** `QUESTS_ENABLED` / `SEASON_ENABLED` / `DAILY_ENABLED` canlı mı | **43-08** (Gold Ledger) — hangi satır çizilecek; **43-32** (Forge kazanma satırı) | env dump + `SELECT` (Adım 0, aynı SSH oturumu) |
| **9.2** | **Doktrin seed'leri prod'da koştu mu; vendor ilanları ayakta mı** | **43-13, 43-60, 43-61, 43-62** — altı ürünün kapısı "doktrin kuşanmış oyuncu" | `Item WHERE itemCode LIKE 'BUSHIDO_%'…` + `MarketDeployment WHERE userId='system_caravan_trader'` |
| **9.3** | **Canlı abone dağılımı** (status × planId) | **§8/K2** — göç ve Ultimate kararı | `UserSubscription` group-by |
| **9.4** | **Huni sayıları** — install→ilk tap→purchase | Tüm ilk-60-sn eşikleri **[HİPOTEZ]**; §1'in tamamı | FunnelTelemetry payda ölçümü **CANLI**, oran raporu yok → 43-01 |
| **9.5** | **Oyuncu görüşmesi (CIA) sıfır** | Altı grubun **her ARZU puanı** | 5 oyuncu, üçü ödemiş; soru *"hangisine tıklardın ve neden"* |
| **9.6** | **`chronicle.count >= 2` kapısı gerçek yeni hesapta hiç ateşleniyor mu** | **43-49, 43-50** — JOURNAL'ın ilk-oturum iddiası | Yeni hesapla cihaz turu; kapı **değiştirilmez**, yalnız gözlemlenir |
| **9.7** | **Yepyeni oyuncunun leaderboard satırı nasıl render oluyor** (0 skor, `ZeroLaw.UNSEALED`) | **43-29** — witness card'ın gün-bir hâli | Cihazda yeni hesap + leaderboard açılışı ekran görüntüsü |
| **9.8** | **`showcase` public DTO sızıntı testi yazılmadı** | **43-45** | `getPublicShowcase` yalnız `{name,imageUrl,level}` döndürür — mutasyonla kanıtlı test |
| **9.9** | **`signalLevel` sökümü hangi coachmark anchor'ına dokunuyor** | **43-11** | `-uiProbe` + coachmark tur kaydı |
| **9.10** | **iPhone SE (375pt) TR taşma turu** — bu turun yeni satırları | 43-07, 43-08, 43-30, 43-34, 43-46 | Cihaz turu (mevcut B-3 testine eklenir) |
| **9.11** | **`ScoreHeading:56` leaderboard tap'inin gerçek keşfedilebilirliği** (online sayacına gizli `onTapGesture`, `leaderBoardButton` ile disable ediliyor) | **§8/K4** | `witness_card_open{source}` dağılımı |
| **9.12** | **`HeaderView:148` ile `:70` aynı ekranda mı** (A-3 sonrası kaç kapı kalıyor, ekran bazında) | **§8/K4** | Ekran-ekran sayım; bu turda yalnız çağrı sayısı çıkarıldı (6), ekran dağılımı çıkarılmadı |

---

### Kapanış — sıralamanın tek cümlelik savunması

43 ekranın en pahalı bulgusu bir feature değil, bir **boşluk**: oyuncuya "yarın niye döneceksin" diyen cümle hiçbir ekranda yok, çünkü o cümleyi doğru yazmak için önce **giriş kapısının bir Omegatsu saydığını** kabul etmek ya da düzeltmek gerekiyor. İkinci en pahalısı da bir feature değil, bir **ölü tıklama**: leaderboard satırında beş kimlik işareti çiziliyor ve hiçbiri tıklanamıyor — yani başkasının kazanılmış kimliğine bakma anı, oyunun en ucuz bağ yüzeyi, **sıfır backend'le** duruyor. Bu iki kalem (§8/K1 ve 43-29) bu listenin gerçek muhtevasıdır; kalan 61 kalem ya onların önündeki yalanı temizler, ya arkalarındaki teslim yolunu kurar, ya da ölçülmelerini sağlar.