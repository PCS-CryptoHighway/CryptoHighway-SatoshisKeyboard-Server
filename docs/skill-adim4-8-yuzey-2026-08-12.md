# BİRLEŞİK ÖLÇEKLEME SPEC'İ — 8 YÜZEY, TEK BELGE
**ADIM 4 · strategic-marketing motoru** · biçim: `referans/24 §6` · puanlama: `referans/13-esikler` (iki-nicelik + altın kural: seviye aleyhine aşağı, eşik aleyhine yukarı)
**Konum cümlesi (sekiz yüzeyde tek):** *Gerçek fiyatlar. Sahte para. Gerçek disiplin.*
**Kaynak specler:** streakhub · lfarank · forge · tutorials · identityclaim · rewardedads · packreveal · pnlinfocard
**Kod kökleri:** `/Users/ustareader/Documents/CryptoHighwayIOS/CryptoHighway` · `/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer`

---
---

# 1. ÖZET — sekiz yüzey, sekiz satır

## 1.1 En zayıf eşik + tek hamle

| # | YÜZEY | EN ZAYIF EŞİK (mevcut → eşik · boşluk) | TEK CÜMLELİK HAMLE |
|---|---|---|---|
| 1 | **StreakHub** | **güven 2 → 9 · 7** — `tomorrowRewardPreview`: misafire ve doğrulanmamış-bağlı hesaba ÖDENMEYECEK P1X her gün vaat ediliyor [KANIT: mission.progress.service.ts:188-196] *(drop kartı kesinlik 2→9 ile başa baş)* | Önce faz hesabını `DayClock`un UTC gününe bağla (K1), sonra misafir dalında rakamı BASMA — `streak.reward.guest` ile "zincir sayılıyor, P1X bekliyor" de. |
| 2 | **LFA Rank** | **kesinlik 1 → 8 · 7** — liste başlığında SCORE'un ne olduğunu söyleyen tek karakter yok [KANIT: LeaderBoardListView.swift:37-61] | SCORE eyebrow'unun altına iki mikro-satır koy: "3,7 sn'lik fazdaki dokunuş" + "bu dönemin en iyi tek zinciri — toplam değil". |
| 3 | **Quantum Forge** | **kesinlik 2 → 9 · 7** — fail overlay elindeki `effectiveChance` / `costPaid` / `boostItemsUsed` verisinin hiçbirini kullanmıyor [KANIT: ForgeAnimationOverlay.swift:39-45 vs RefinementModels.swift:81-99] | Başarısızlık dalında envanteri yeniden yükle (ÖN KOŞUL), sonra overlay'e gerçek sayıları bas ve çıkışı adlandır: "ÖRSE DÖN". |
| 4 | **Tutorials** | **güven 2 → 10 · 8 — BELGENİN EN ZAYIF NOKTASI** — Failure Behavior kayıp listesinin yarısını yazıyor; P1X ve Gold zardan ÖNCE alınıyor, ıskada iade yok [KANIT: refinement.service.ts:336-362 → :370 → :395-408] | `forge.tut.fail.spent.*` satırını ekle ve "100% path always reachable" tesellisini düşür. |
| 5 | **IdentityClaim** | **kesinlik 1 → 8 · 7** — `friendlyClaimError` beş vakayı ayırıyor, hepsi tek jenerik "Error"+"OK"a düşüyor [KANIT: IdentityClaimSheet.swift:144-151, :196-215] | `friendlyClaimError`'ı başlık/gövde/aksiyon üçlüsü döndüren bir tipe çevir; altı vakanın altısına da kendi ilerletici butonunu ver. |
| 6 | **RewardedAds** | **kesinlik 0 → 8 · 8** — tükenmiş/kapsanmış durum istemcide HİÇ yok; cap ve abone-bastırma sunucuda sessiz [KANIT: caravan.ad-reward.service.ts:214-229] | BLOKER-3'ü aç (`GET /caravan/ad-reward/status` → ödül + kalan hak + suppressed); sayı gelmiyorsa kart render EDİLMESİN. |
| 7 | **PackReveal** | **kesinlik 2 → 9 · 7** — şerit sabit `.standard` + `quantity:1` basıyor, sunucu Pro/Ultimate'ta level 10 (Paragon +0) ve 20 parşömen veriyor [KANIT: PackRevealHost.swift:63-65 vs tier-grant.config.ts:161-194] | Şeridi sunucu tablosuna bağla (gerçek tier, gerçek adet, sert tavan 5 ikon) ve altına kartın kendi içerik ifadesini taşıyan tek kapanış satırı koy. |
| 8 | **PnlInfoCard** | **kesinlik 4 → 9 · 5** (güven de 4 → 9) — `PnlAnalysisView`'da üç ölçülebilir çelişki: iki ondalık lehçesi, düşen ±, R1 ile zıt renk [KANIT: PnlAnalysisView.swift:47/53 · SymbolFormatting.swift:39-46 · ActivityPnl.swift:114-117] | Hero satırını tek formatter'a çek, `abs()`'i kaldır, R1 renk üçlüsünü bağla ve `TradingDisclaimerFooter`'ı `safeAreaInset(.bottom)`'a taşı. |

## 1.2 Sekiz yüzeyin ORTAK beş kusuru (tekil değil, sistemik)

**K-A · DİL ADASI — sekiz yüzeyin altısında canlı.** StreakHub'da dosyanın TEK yerelleştirilmiş dizesi gün-sınırı satırı [KANIT: StreakHubView.swift:551]; Forge'da ~40 oyuncu-metninden yalnız 3'ü anahtarlı [KANIT: QuantumForgeView.swift:127, :247, :252]; iki tutorial'da 58 dize TR'de İngilizce basılıyor; IdentityClaim'de üç sızıntı, biri **ücretli** yüzeyde [KANIT: IdentityClaimSheet.swift:58]; LFA Rank'ın boş-durum SEBEP satırı ve mode-sheet alt metni `Text(String)` olduğu için hiç çevrilmiyor [KANIT: LeaderBoardListView.swift:136 · LFAPairSelectCard.swift:112]; PackReveal'in tüm tören metni sabit İngilizce [KANIT: PackRevealHost.swift:237]. **Karışık dilli tek panel, o yüzeyin bütün dürüstlük kredisini harcar** (13-esikler "üçüncü hata").

**K-B · KAYNAKSIZ SAYI / KARŞILANMAYAN VAAT — altı yüzeyde.** StreakHub drop kartının `× streakMultiplier` çarpımının sunucuda karşılığı yok [KANIT: lfa.waterfall.ts:43-44]; PackReveal sabit tier/adet basıyor; RewardedAds cap'i bilmeden kart gösteriyor; Tutorials kayıp listesinin yarısını yazıyor; Forge <%100'de ıskanın bedelini ateşten önce söylemiyor; IdentityClaim misafire/fiyatsız bir gelecek maliyeti ima ediyor.

**K-C · KUTLAMA ÖDÜLDEN ÖNCE.** RewardedAds `.rewarded` sinyalinde **koşulsuz** taç atıyor [KANIT: RewardedAdManager.swift:77-92] ama ödül SSV + cap + abone kapılarından geçiyor [KANIT: caravan.ad-reward.service.ts:214-229]. PackReveal aynı kuralı ters yönden yazıyor: delta yoksa tören yok. **Tek kural, tek sahip** (bkz. §2 Ç12).

**K-D · TETİKLEYİCİSİZ KAPANIŞ — beş yüzeyde zincir sonu boş.** İki tutorial'ın tek çıkışı sağ üstteki X [KANIT: TierSystemTutorialView.swift:78-82 · ForgeTutorialView.swift:65-69]; `PnlAnalysisView`'da ne ileri ne görünür geri var [KANIT: PnlAnalysisView.swift:79 · MainFlowRouter.swift:557]; founder alıcısı hand-off pill'ini hiç görmüyor [KANIT: FounderOfferViewModel.swift:241]; IdentityClaim SEALED durumu hiçbir şey söylemeden `dismiss()` ediyor [KANIT: IdentityClaimSheet.swift:184-188]; LFA Rank liste dibi sessiz. `referans/24 §6`: **bu satır boş kalamaz.**

**K-E · KAZANILMAMIŞ İŞARET — dört yüzeyde.** StreakHub statsRow'da satın alınabilir LEVEL, kazanılmış iki sayının yanında [KANIT: mission.progress.service.ts:59]; LFA Rank'ta VIP tacı `hasScore` kapısına bağlı değil [KANIT: RankUserScore.swift:42-45]; RewardedAds `dailyWheel.accent = .brandGold` [KANIT: RewardedPlacement.swift:67]; UserStats ALL-TIME kartı mühürlenmemiş skoru brandGold ile çiziyor [KANIT: UserStats.swift:176-188].

## 1.3 Paraya yakınlık haritası (özet)

| Tier | Yüzey | Gerekçe |
|---|---|---|
| **1 — StoreKit'e temas** | PackReveal · Forge · Tutorials | PackReveal satın alma sonrası TESLİM; Forge Gold/P1X sink ve Gold paketine giden tek dürüst kapı; Tutorials Forge kararının ve **Apple simulated-gambling ifşasının** taşıyıcısı |
| **2 — bir dokunuş uzak** | IdentityClaim (rename = Gold) · RewardedAds (gelir ama 9 bloker) | |
| **3 — geri dönüş motoru** | StreakHub (günlük P1X + geri dönüş) · LFA Rank ("satın alınamaz" = tüm para yolunun güven zemini) | |
| **4 — çarpan** | PnlInfoCard sözleşmesi (M1-M13) — kendi ekranı uzak, ama diğer yedisinin mikro-kart dilini belirler | |

---
---

# 2. ÇAKIŞMA TEKİLLEŞTİRME

> **Emsal:** plan §4.5, CaravanSection çifte-yazımı. Kural: iki spec aynı satıra yazdıysa **sunucu kanıtı olan kazanır**; kanıtlar eşitse **mevcut ve çalışan dize kazanır**; ikisi de yoksa **tek isim kuralı** (glossary_naming) uygulanır. Kaybeden yazım silinmez, **devredilen borç** olarak kaydedilir.

### Ç1 · Iskada P1X/GOLD yanıyor mu? → **tutorials kazanır (sunucu kanıtı)**
- **forge spec:** para hakkında bilerek SUSTU, `[ARAŞTIRILMADI]` işaretledi ("sunucu reposu bu çalışma setinde değil").
- **tutorials spec:** kanıtladı — fonlar **zardan ÖNCE** düşülüyor ve fail dalında iade yok [KANIT: refinement.service.ts:336-346 `withDrawFunds` · :349-362 `burnItem(userGold.id, goldCost)` · :370 zar · :395-408 fail dalı, `costPaid` yine dönüyor :403].
- **KARAR:** `forge.chance.miss.cost` YENİDEN YAZILDI ve parayı adlandırıyor (§3 tabloda güncel hâli). `forge.result.fail.spent` etiketi **"Harcandı"** kalıyor — yanıtın alan adı `costPaid`'tir [KANIT: RefinementModels.swift:85], "yandı" demek hâlâ fazladan iddia olur.
- **Gerekçe:** ateş-öncesi susmak, iskalayan oyuncuyu ödeme sonrası sürprizle karşılamaktı; kanıt geldiği an susmanın gerekçesi düştü. Tutorials'ın güven eşiği 10/10 tam bu satır yüzünden.

### Ç2 · Standard'da feda gerekli mi? → **sunucu kazanır; iki spec de düzeltildi**
- **forge spec:** "Standard'da ÇIKMAZ" diye bir kusur raporladı, sunucu gerçeğini `[ARAŞTIRILMADI]` bıraktı.
- **tutorials spec:** kanıtladı — Standard'da da kurban VEYA Copy Scroll zorunlu, yoksa `SACRIFICE_REQUIRED` [KANIT: refinement.service.ts:220-228] ve kurban **tam aynı seviyede** olmalı [KANIT: :261-270].
- **KARAR:** `canForge` kapısı DOĞRU; yanlış olan `preview.requiresSacrifice` alanıdır (Standard'da false üretiyor [KANIT: RefinementViewModel.swift:228, :244] ve hiçbir view onu okumuyor). Canlı tier kartındaki **"no sacrifice required"** [KANIT: TierSystemTutorialView.swift:25] bir YALAN ve düzeltiliyor (`tier.tut.standard.desc`).
- **Sonuç:** forge spec'in "Standard'da ücretsiz/kolay ilk dövüş vaat edilmemeli" hükmü KALIYOR ama artık `[ARAŞTIRILMADI]` değil, **kanıtlı bir yasak.**

### Ç3 · Copy Scroll +9'da izinli mi? → **sunucu kazanır**
- **forge spec:** üç kaynak çelişiyor dedi, `[ARAŞTIRILMADI]`.
- **tutorials spec:** backend `isStandard && !isTransitionToParagon` [KANIT: refinement.service.ts:465] + `COPY_SCROLL_NOT_ALLOWED` [KANIT: :143, :188-197] → **+9 → Paragon +0 geçişinde YASAK.**
- **KARAR:** `forge.copyScroll.locked.tier` metni ("Copy Scroll works inside Standard. Leaving Standard wants a real sacrifice.") **her iki okumada da doğruydu, aynen kalıyor.** iOS yerel önizlemesi `copyScrollAllowed = currentLevel < standardMax` [KANIT: RefinementViewModel.swift:230] **doğrulanmış kod hatasıdır** ve ayrı iş koluna geçer.

### Ç4 · Gold nereye düşüyor: "kasa" mı "envanter" mi? → **envanter kazanır (kod)**
- **rewardedads:** `ads.crown.subtitle` "%@ Gold in the vault." + `ads.dismissed.body` "The vault pays for the full watch."
- **packreveal:** Gold bir `UserItem`'dır, cüzdanda değil envanterdedir [KANIT: UserViewModel.swift:143-144, :151-152] → `packreveal.footer.landed.plain` "IN YOUR INVENTORY NOW".
- **KARAR:** **"vault / kasa" düşüyor.** Oyunda karşılığı olan bir kasa yüzeyi yok; iki isim tek yer için glossary ihlalidir. `ads.crown.subtitle` ve `ads.dismissed.body` §3'te envanter diliyle yeniden yazıldı.

### Ç5 · P1X kuyruğu — üç varyant → **tek kuyruk: "earned in play."**
- forge: "…earned in play, never sold." · tutorials: "Earned in play." · pnlinfocard: kanon açılışta tutuyor ama repoda **en az altı** canlı kuyruk var [KANIT: en.lproj:86, 459, 957, 988, 1109 · CaravanSection.swift:460].
- **KARAR:** yeni yazılan hiçbir dize yedinci varyantı üretmez. Kısa kuyruk **"earned in play." / "oyunda kazanılır."**; **kural cümlesi** ("NEVER SOLD" / "ASLA SATILMAZ") yalnız işi kuralı ilan etmek olan tek yüzeyde, `CurrencyPrimerSheet` hero yuvasında kalır [KANIT: en.lproj:966 · tr.lproj:981]. `forge.cost.short.p1x` buna göre kısaltıldı.
- **Gerekçe:** pnlinfocard M11 — "yeni anahtar açmadan önce mevcut anahtar aranır"; bir HUD eksiklik satırı, oyunun en ağır compliance iddiasını taşıyacak yer değildir.

### Ç6 · LFA'ya dönüşün adı → **tek ad: "Return to the dojo"**
- identityclaim: `identity.claim.err.notEarned.action` "Back to the chain / Zincire dön" → kanonik `.streak` üçlüsü.
- packreveal: `handoff.dojo.body` "Return to the dojo / Dōjō'ya dön" → aynı rota [KANIT: DojoReturnCardHost.swift:232-234 · MainTabView.swift:320-336].
- **KARAR:** aynı rota, aynı hedef, **tek isim.** Ortak anahtar `dojo.return.cta` — EN "Return to the dojo" / TR "Dōjō'ya dön"; identity alert'i de pill de bunu çağırır. **Ayrım korunur:** "chain / zincir" = mühürlediğin NESNE (StreakHub dili), "dōjō" = gittiğin YER.

### Ç7 · LFA'ya götüren boş-durum butonu → **iki metin, iki sahip, sıfır ikiz**
- forge: mevcut nokta-anahtar `equip.empty.cta` "Open Laser Focus Again / Laser Focus Again'i Aç" [KANIT: en:961, tr:976].
- lfarank: mevcut cümle-anahtar "Play Laser Focus Again / Laser Focus Again Oyna" [KANIT: en:727, tr:668] — ve spec haklı olarak "çalışan bir çeviriyi yeni anahtarla ikizlemek üçüncü hatadır" dedi.
- **KARAR:** **Yeni yazılan her yüzey `equip.empty.cta`yı çağırır.** Leaderboard mevcut cümle-anahtarını KORUR; birleştirme, ayrı bir cümle-anahtar süpürmesine **devredilen borç** olarak kaydedilir. Üçüncü bir dize üretilmez.

### Ç8 · Gün sınırı dili: yerel saat mi "00:00 UTC" mi? → **kapsam ayrımı yazılır**
- streakhub: oyuncunun KENDİ saat diliminde canlı geri sayım [KANIT: DayClock.swift:41-48].
- lfarank + rewardedads: çıplak "00:00 UTC" sabiti.
- **KARAR:** **Oyuncunun BUGÜNKÜ eylemine bağlı bir kesim** (streak günü) → `DayClock`un yerel render'ı. **Takvim/kota programı** (leaderboard dönemi, reklam cap'i) → UTC sabiti. Gerekçe: streak yüzeyinin canlı formatter'ı var; diğer ikisinde yok ve uydurmak **geri sayım icat etmek** olurdu (yasak). Bu bir kusur değil, **yazılı bir isimlendirme kararıdır.**

### Ç9 · Anti-cheat cümlesi iki el kitabında → **tek metin**
- lfarank: `lfa.tutorial.leaderboard.desc` — hesap düzeyi tam gerçek (işaret elle kaldırılana dek sürer [KANIT: src/scripts/unflag-lfa-user.ts:8, 34]).
- streakhub: aynı olguyu StreakTutorialSheet'e havale ediyor [KANIT: StreakTutorialSheet.swift:72].
- **KARAR:** `lfa.tutorial.leaderboard.desc` **kanonik**; streak sheet aynı cümleyi çağırır. HUD ipucuna asla girmez — 35 bir TAVAN değil işaretleme eşiğidir ve ekranda basılan değer onu aşabilir [KANIT: lfa.redis.ts:155-160 · StreakHubView.swift:526-530].

### Ç10 · "Open the Forge" iki anahtar, aynı metin → **tek anahtar**
`tier.tut.footer.cta` ve `forge.tut.footer.cta.open` birebir aynı EN+TR. **KARAR:** `forge.tut.footer.cta.open` kalır, TierSystem footer'ı da onu çağırır. Gerekçe: aynı metin iki anahtarda = çeviri kayması riski.

### Ç11 · Örs boş durumu iki başlık anahtarı, aynı metin → **tek anahtar**
`forge.empty.title` ve `forge.empty.none.title` ikisi de "The anvil is cold. / Örs soğuk." **KARAR:** tek `forge.empty.title`; yalnız SEBEP satırı dallanır (`forge.empty.reason` / `forge.empty.none.reason`).

### Ç12 · Kutlama tetikleme kuralı iki spec'te → **tek kural, tek sahip**
- rewardedads BLOKER-1: tören `.rewarded` callback'inden değil **gerçek Gold artışından** ateşlenir.
- packreveal: "delta gelmezse tören hiç açılmaz, tahmini sayı basılmaz."
- **KARAR — TEK HÜKÜM (sekiz yüzeyde geçerli):** *Kutlama ödülün KENDİSİNDEN sonra gelir; ödülün kanıtı bakiye deltasıdır.* Sahip: `BalanceDeltaWatcher` [KANIT: BalanceDeltaWatcher.swift:47-49, :108-115]. Çift kutlama gate'i: `PnLCelebrationOverlay.present(_:)` kapısına `purchaseAscensionActive` eklenir [KANIT: PnLCelebrationOverlay.swift:388-397 · CelebrationExclusion.swift:141].

### Ç13 · "P1X asla satılmaz" ↔ kervan top-up rayı → **kısmen kapandı, kalanı submission bloker adayı**
- packreveal #22: compliance metni "P1X is NEVER sold" derken [KANIT: DisclaimerViewModel.swift:112] kervan rayı USD-cinsli IAP'yi "P1X SECURED / +N P1X" diye ilan ediyor [KANIT: CaravanTopupsViewModel.swift:187, 199-200 · P1XSymbol.swift:127-129].
- tutorials spec'in seed kanıtı bunu **kısmen kapatıyor:** top-up kataloğunda üç kayıt var ve **üçü de GOLD**, P1X top-up ürünü YOK [KANIT: src/seed/topup.seed.json] ve mimari yorum bunu invariant sayıyor [KANIT: trial.service.ts:12-13].
- **KARAR:** iddia **seed düzeyinde doğrudur**; kalan risk `purchase.service.ts:493`'ün GOLD-dışı else dalı ve CANLI katalogtur. Bu belge hiçbir yeni dizeye "P1X satılmaz" cümlesini KOYMAZ (Ç5); mevcut compliance dizesi yerinde kalır; canlı katalog **açılıştan önce bir kez** doğrulanır (§5).

### Ç14 · LFA mekanizma kanonu — iki spec, iki uç, tek zincir
- streakhub: "seri → combo → atış" (`streak.drop.footnote`).
- lfarank: "skor = çiğ dokunuş; combo skora girmez, drop'u besler" (`lfa.tutorial.score.desc`).
- **ÇELİŞKİ YOK — TEK KANON YAZILIYOR** ve sekiz yüzeyde bundan sapılmaz:
  > **Skor = 3,7 sn'lik fazdaki çiğ dokunuş sayısı** [KANIT: lfa.redis.ts:175, :190-201]. **Combo skora girmez; drop atışını hareket ettirir** [KANIT: lfa.redis.ts:112-126 · lfa.waterfall.ts:43-44]. **Seri, Omegatsu boyunca comboyu çarpar** [KANIT: mission.progress.service.ts:12-24].
- Coachmark'ın "multiplies your item drop rates" cümlesi [KANIT: CoachmarkEngine.swift:278] bu kanona göre düzeltilir (`coachmark.streak.drop.*`).

---
---

# 3. YENİ DİZE TABLOSU — nokta-anahtar | EN | TR

> Tek liste, mükerrer yok. Ç1/Ç4/Ç5/Ç6/Ç10/Ç11 kararları **uygulanmış** hâldedir.
> `%%` = biçim dizesinde literal yüzde. Konumsal belirteçler (`%1$@`) TR'de sıra tersine döndüğü yerlerde ZORUNLUDUR.

## 3.A StreakHub (41)

| Anahtar | EN | TR |
|---|---|---|
| `streak.hero.tier.caption` | %1$@ · NEXT BADGE AT DAY %2$d | %1$@ · SONRAKİ ROZET %2$d. GÜNDE |
| `streak.hero.tier.caption.max` | %@ · TOP RUNG | %@ · EN ÜST BASAMAK |
| `streak.hero.empty.reason` | No chain sealed yet. One LFA chain today starts the count. | Henüz mühürlenmiş zincir yok. Bugün bir LFA zinciri sayacı başlatır. |
| `streak.tier.name.t7` | OPENING | AÇILIŞ |
| `streak.tier.name.t6` | ONE WEEK | BİR HAFTA |
| `streak.tier.name.t5` | ONE MONTH | BİR AY |
| `streak.tier.name.t4` | ONE QUARTER | ÜÇ AY |
| `streak.tier.name.t3` | ONE YEAR | BİR YIL |
| `streak.tier.name.t2` | TWO YEARS | İKİ YIL |
| `streak.tier.name.t1` | LEGEND | EFSANE |
| `streak.state.none` | Day one — begin today | Birinci gün — bugün başla |
| `streak.state.sealed` | Today's chain is sealed | Bugünün zinciri mühürlendi |
| `streak.state.due` | Play today — miss it and the chain resets to one | Bugün oyna — kaçırırsan zincir bire döner |
| `streak.state.broken` | Chain broken — your record is kept. Restart today. | Zincir kırıldı — rekorun duruyor. Bugün yeniden başla. |
| `streak.reward.tomorrow` | Tomorrow's first chain: +%@ P1X | Yarının ilk zinciri: +%@ P1X |
| `streak.reward.restart` | Restart chain: +%@ P1X | Zinciri yeniden kur: +%@ P1X |
| `streak.reward.guest` | The chain counts. The P1X waits — link your record to collect it. | Zincir sayılıyor. P1X bekliyor — almak için kaydını bağla. |
| `streak.dayBoundary.final` | Final hour — the day closes at %@ | Son saat — gün %@'te kapanır |
| `streak.dayBoundary.final.voice` | Final hour. The streak day closes at %@ your time. | Son saat. Seri günü senin saatinle %@'te kapanır. |
| `streak.metric.chains.hint.best` | BEST %d | EN İYİ %d |
| `streak.metric.effort.hint` | PEAK TAPS / SEC | ZİRVE VURUŞ / SN |
| `streak.drop.title` | DROP TABLE — BASE ODDS | DROP TABLOSU — TABAN ORANLAR |
| `streak.drop.comboMul.label` | OMEGATSU COMBO | OMEGATSU COMBO |
| `streak.drop.caption` | One roll per Omegatsu, top to bottom. At base the table barely fills — the combo you lock is what fills it. | Omegatsu başına tek atış, yukarıdan aşağı. Tabanda tablo neredeyse boştur — onu dolduran, kilitlediğin combodur. |
| `streak.drop.footnote` | Your streak multiplies combo during Omegatsu. The combo you lock sets the real roll. Hard-capped. | Serin Omegatsu boyunca comboyu çarpar. Kilitlediğin combo gerçek atışı belirler. Üst sınır sabit. |
| `streak.frames.title` | Streak Frames | Seri Çerçeveleri |
| `streak.frames.threshold` | Day %d+ | %d. Gün+ |
| `streak.frames.next` | %1$d DAYS TO %2$@ | %2$@ ÇERÇEVESİNE %1$d GÜN |
| `streak.frames.next.one` | 1 DAY TO %@ | %@ ÇERÇEVESİNE 1 GÜN |
| `streak.frames.caption` | Four frames here. The badge has seven rungs — it moves more often. | Burada dört çerçeve var. Rozetin yedi basamağı var — o daha sık değişir. |
| `streak.stats.toRecord.label` | DAYS TO RECORD | REKORA GÜN |
| `streak.stats.toRecord.atPeak` | AT RECORD | REKORDA |
| `streak.stats.toRecord.voice` | %d days to your record | Rekoruna %d gün |
| `streak.howto.title` | HOW STREAKS WORK | SERİ NASIL İŞLER |
| `streak.howto.body` | One chain a day keeps the streak alive. A longer streak multiplies your combo, and combo moves your drop roll. Miss a day and the streak goes back to one — your record stays. | Günde bir zincir, seriyi ayakta tutar. Uzun seri combonu çarpar; drop atışını hareket ettiren de combodur. Bir gün kaçırırsan seri bire döner — rekorun kalır. |
| `streak.play.begin` | PLAY TO BEGIN THE CHAIN | ZİNCİRİ BAŞLATMAK İÇİN OYNA |
| `streak.play.continue` | PLAY TO CONTINUE STREAK | SERİYİ SÜRDÜRMEK İÇİN OYNA |
| `streak.play.sealed` | PLAY ON — CHAINS COUNT | DEVAM ET — ZİNCİRLER SAYILIR |
| `streak.play.sealed.voice` | Today's chain is sealed. Chains still count — play on. | Bugünün zinciri mühürlendi. Zincirler yine sayılıyor — devam et. |
| `coachmark.streak.drop.title` | Combo Boost | Combo Yükseltmesi |
| `coachmark.streak.drop.body` | Every streak day multiplies your combo during Omegatsu — and combo is what moves the drop roll. | Her seri günü Omegatsu'da combonu çarpar — drop atışını hareket ettiren de combodur. |

## 3.B LFA Rank (20)

| Anahtar | EN | TR |
|---|---|---|
| `lfa.rank.axis.headline` | This board cannot be bought. | Bu tahta satın alınamaz. |
| `lfa.rank.axis.body` | Rank is raw taps inside the 3.7 s phase. Items, VIP and subscriptions move nothing here. | Sıra, 3,7 sn'lik fazda atılan çiğ dokunuştur. Eşya, VIP ve abonelik burada hiçbir şeyi oynatmaz. |
| `lfa.rank.period.reset.daily` | Daily board closes 00:00 UTC. | Günlük tahta 00:00 UTC'de kapanır. |
| `lfa.rank.period.reset.weekly` | Weekly board closes Monday 00:00 UTC. | Haftalık tahta Pazartesi 00:00 UTC'de kapanır. |
| `lfa.rank.period.reset.monthly` | Monthly board closes on the 1st, 00:00 UTC. | Aylık tahta ayın 1'i, 00:00 UTC'de kapanır. |
| `lfa.rank.column.score.caption` | TAPS INSIDE THE 3.7 s PHASE | 3,7 SN'LİK FAZDAKİ DOKUNUŞ |
| `lfa.rank.column.score.best` | Best single chain this period — not the total. | Bu dönemin en iyi tek zinciri — toplam değil. |
| `lfa.rank.cosmetics.notice` | Crowns, crests and titles are worn, not scored. | Taç, arma ve unvan kuşanılır — puanlanmaz. |
| `lfa.rank.tiebreak` | Same score? The higher peak APS stands above; then whoever got there first. | Aynı puan mı? Zirve APS'si yüksek olan üstte; sonra oraya ilk varan. |
| `lfa.rank.self.absent.title` | Not on this page yet. | Bu sayfada henüz yoksun. |
| `lfa.rank.self.absent.reason` | The board shows loaded rows only. Your all-time standing is kept in Statistics. | Tahta yalnız yüklenen satırları gösterir. Tüm-zaman duruşun İstatistikler'de tutulur. |
| `lfa.rank.self.absent.cta` | See my standing | Duruşumu gör |
| `lfa.rank.guest.notice` | Guest run. Your chain ranks, but period rewards skip guest accounts. | Misafir koşu. Zincirin sıralanır ama dönem ödülleri misafir hesapları atlar. |
| `lfa.rank.guest.cta` | Link my account | Hesabımı bağla |
| `lfa.rank.empty.reason.lfa` | The board fills with finished chains. Every tap inside the 3.7 s phase is one point — nothing else counts. | Tahta tamamlanan zincirlerle dolar. 3,7 sn'lik fazdaki her dokunuş bir puandır — başka hiçbir şey sayılmaz. |
| `lfa.rank.empty.reason.closed` | This board isn't open yet. The one that is open is Laser Focus Again. | Bu tahta henüz açık değil. Açık olan Laser Focus Again. |
| `lfa.rank.empty.cta.openboard` | Open the live board | Canlı tahtayı aç |
| `lfa.mode.rank.subtitle` | Where raw taps are counted. | Çiğ dokunuşların sayıldığı yer. |
| `lfa.tutorial.score.desc` | One tap inside the 3.7 s phase = 1 point. Combo does not enter the score; it feeds the drop. | 3,7 sn'lik fazdaki bir dokunuş = 1 puan. Combo skora girmez; düşen ödülü besler. |
| `lfa.tutorial.leaderboard.desc` | The board ranks your best single chain in the period. Above 35 taps per second a chain reads as non-human: it stops ranking and stops advancing the streak until the flag is cleared. The drop still lands. | Tahta, dönemin en iyi tek zincirini sıralar. Saniyede 35 dokunuşun üstünde zincir insan eli okumaz: işaret kaldırılana kadar sıralanmaz ve seriyi ilerletmez. Düşen ödül yine senindir. |

## 3.C Quantum Forge (25)

| Anahtar | EN | TR |
|---|---|---|
| `forge.empty.title` | The anvil is cold. | Örs soğuk. |
| `forge.empty.reason` | %d of your items can go on the anvil. Nothing is on it yet. | %d eşyan örse konabilir. Örste henüz bir şey yok. |
| `forge.empty.cta` | PUT IT ON THE ANVIL | ÖRSE KOY |
| `forge.empty.none.reason` | The fire only takes Master items and the Keyboard: APS, Omegatsu, Fire, Attack, Refine, Ultimate. Complete an Omegatsu in LFA for your first drop. | Ateş yalnız Master eşyalarını ve Keyboard'u alır: APS, Omegatsu, Fire, Attack, Refine, Ultimate. İlk drop için LFA'da bir Omegatsu tamamla. |
| `forge.empty.guide` | Read the rules before the first fire | İlk ateşten önce kuralları oku |
| `forge.picker.empty.title` | Nothing here takes the fire. | Burada ateşi kaldıran bir şey yok. |
| `forge.picker.empty.reason` | Only Master items and the Keyboard forge: APS, Omegatsu, Fire, Attack, Refine, Ultimate. Complete an Omegatsu in LFA for your first drop. | Yalnız Master eşyaları ve Keyboard dövülür: APS, Omegatsu, Fire, Attack, Refine, Ultimate. İlk drop için LFA'da bir Omegatsu tamamla. |
| `forge.chance.miss.cost` **(Ç1)** | Fire at %.0f%% and it can miss. The P1X and Gold are taken before the roll and do not come back; the sacrifice and the Boost Scrolls burn — your item stays at its level. | %%%.0f ile ateşlersen ıskalayabilir. P1X ve Gold zardan önce alınır ve geri gelmez; feda ve Boost Parşömenleri yanar — eşyan seviyesini korur. |
| `forge.chance.path.hundred` | Equal-level sacrifice + 5 Boost Scrolls takes it to 100%%. | Eşit seviye feda + 5 Boost Parşömeni bunu %%100'e çıkarır. |
| `forge.chance.deterministic` | The 100%% conditions are met. This attempt is deterministic — not a roll. | %%100 koşulları sağlandı. Bu deneme deterministik — kura değil. |
| `forge.cost.youHave` | You hold %@ P1X · %@ GOLD | Sende %@ P1X · %@ GOLD var |
| `forge.cost.short.p1x` **(Ç5)** | Short %@ P1X — earned in play. | %@ P1X eksik — oyunda kazanılır. |
| `forge.cost.short.gold` | Short %@ GOLD — earn it in play or open a Gold pack. | %@ GOLD eksik — oyunda kazan ya da bir Gold paketi aç. |
| `forge.copyScroll.none` | None yet — pick a sacrifice above, or earn scrolls in play. | Henüz yok — yukarıdan bir feda seç ya da oyunda parşömen kazan. |
| `forge.copyScroll.locked.tier` | Copy Scroll works inside Standard. Leaving Standard wants a real sacrifice. | Copy Scroll Standard içinde çalışır. Standard'dan çıkış gerçek bir feda ister. |
| `forge.material.empty` | Choose what burns | Ne yanacağını seç |
| `forge.result.fail.title` | IT MISSED. | ISKALADI. |
| `forge.result.fail.reason` | You fired at %.0f%%. This one landed in the other %.0f%%. | %%%.0f ile ateşledin. Bu deneme diğer %%%.0f'a düştü. |
| `forge.result.fail.spent` | Spent: %@ P1X · %d GOLD · %d Boost Scroll(s). | Harcandı: %@ P1X · %d GOLD · %d Boost Parşömeni. |
| `forge.result.fail.sacrifice` | %@ burned with it. | %@ onunla birlikte yandı. |
| `forge.result.fail.kept` | %@ did not drop a level. It waits where you left it. | %@ bir seviye düşmedi. Bıraktığın yerde bekliyor. |
| `forge.result.fail.cta` | BACK TO THE ANVIL | ÖRSE DÖN |
| `forge.result.fail.next.open` | You hold the materials for a 100%% attempt: equal-level sacrifice + 5 Boost Scrolls. | %%100 denemenin malzemeleri sende var: eşit seviye feda + 5 Boost Parşömeni. |
| `forge.result.fail.next.closed` | You don't hold the materials for a 100%% attempt yet. They come from play. | %%100 denemenin malzemeleri henüz sende yok. Oyundan gelirler. |
| `forge.primal.body` | This one is finished. It cannot be bought — you forged it. | Bu bitti. Satın alınamaz — sen dövdün. |
| `forge.primal.cta` | PUT THE NEXT ONE ON THE ANVIL | SIRADAKİNİ ÖRSE KOY |

## 3.D Tutorials — TierSystem (20 + notasyon)

| Anahtar | EN | TR |
|---|---|---|
| `tier.tut.title` | Tier System | Tier Sistemi |
| `tier.tut.hero.title` | Four tiers. One ladder. | Dört tier. Tek merdiven. |
| `tier.tut.hero.desc` | Every refineable item climbs the same rungs. The number after the tier name is how many rungs you have already paid for. | Refine edilebilen her eşya aynı basamakları tırmanır. Tier adının yanındaki sayı, bedelini çoktan ödediğin basamak sayısıdır. |
| `tier.tut.ladder.header` | THE LADDER | MERDİVEN |
| `tier.tut.standard.desc` **(Ç2)** | The rungs that cannot fail. Base chance is 100%. You still burn a same-level copy — or a Copy Scroll instead. | Düşmeyen basamaklar. Temel şans %100. Yine de aynı seviyeden bir kopya yakarsın — ya da yerine bir Copy Scroll. |
| `tier.tut.paragon.desc` | Where the roll starts to bite. 99% at the bottom, shaving 0.0748% off each rung after that. Well before the top of Paragon the base has already settled on its 25% floor. | Zarın dişini gösterdiği yer. Dipte %99; ondan sonra her basamakta %0,0748 eriyor. Paragon'un tepesine varmadan çok önce temel şans %25 tabanına oturur. |
| `tier.tut.ancient.desc` | Flat 25% from here on — the floor does not move again. Equal-level sacrifice adds +50, five Boost Scrolls add +25. 25 + 50 + 25 = 100. | Buradan sonrası sabit %25 — taban bir daha oynamaz. Aynı seviye kurbanı +50, beş Boost Scroll +25 ekler. 25 + 50 + 25 = 100. |
| `tier.tut.primal.desc` | The end of the ladder. The Forge refuses the attempt before it takes a single P1X. | Merdivenin sonu. Forge, tek bir P1X almadan denemeyi reddeder. |
| `tier.tut.rules.header` | PROMOTION RULES | TERFİ KURALLARI |
| `tier.tut.rule.paragon.desc` **(Ç3)** | The one crossing a Copy Scroll cannot cover. A real same-level item burns here. | Copy Scroll'un karşılayamadığı tek geçiş. Burada gerçek bir eş-seviye eşya yanar. |
| `tier.tut.rule.ancient.desc` | Ordinary rung. A tier-floor sacrifice is enough; a same-level sacrifice adds +50. | Sıradan basamak. Tier tabanı kurban yeter; aynı seviye kurbanı +50 ekler. |
| `tier.tut.rule.primal.desc` | Same rules, last time. Primal is the cap. | Aynı kurallar, son kez. Primal tavandır. |
| `tier.tut.rule.max.desc` | MAX. The Forge swaps the cost panel for a closing card and the Forge button goes dead. | MAX. Forge, maliyet panelini kapanış kartıyla değiştirir ve Forge butonu ölür. |
| `tier.tut.rule.refinemaster.title` | RefineMaster gates every rung | Her basamağı RefineMaster açar |
| `tier.tut.rule.refinemaster.desc` | Your RefineMaster must sit at or above the item's current level — from +0 onward, not just at the top. Only RefineMaster itself is exempt from its own gate. It drops from Omegatsu. | RefineMaster'ın, eşyanın mevcut seviyesinde ya da üstünde olmalı — tepede değil, +0'dan itibaren. Yalnız RefineMaster'ın kendisi bu kapıdan muaftır. Omegatsu'dan düşer. |
| `tier.tut.footer.line` | The ladder is climbed in one place. | Bu merdiven tek bir yerde tırmanılır. |

**Notasyon anahtarları (EN = TR, çeviri kararı yok — yine de anahtarlanır, emsal SHORT/LONG [KANIT: en:950, 952 · tr:965, 967]):**
`tier.tut.standard.range` `+0 → +9` · `tier.tut.standard.example` `Keyboard +0 → Keyboard +9` · `tier.tut.paragon.range` `+0 → +999` · `tier.tut.paragon.example` `Paragon +0 → Paragon +1` · `tier.tut.ancient.range` `+0 → +9999` · `tier.tut.ancient.example` `Ancient +0 → Ancient +1` · `tier.tut.primal.range` `MAX` · `tier.tut.primal.example` `Primal Ancient Keyboard` · `tier.tut.rule.paragon.title` `Standard +9 → Paragon +0` · `tier.tut.rule.ancient.title` `Paragon +999 → Ancient +0` · `tier.tut.rule.primal.title` `Ancient +9999 → Primal Ancient` · `tier.tut.rule.max.title` `Primal Ancient`

## 3.E Tutorials — ForgeTutorial (45)

| Anahtar | EN | TR |
|---|---|---|
| `forge.tut.title` | Quantum Forge | Quantum Forge |
| `forge.tut.hero.title` | You see the number before you pay it. | Sayıyı ödemeden önce görürsün. |
| `forge.tut.hero.desc` | The effective rate is on screen before you tap Forge. With an equal-level sacrifice and five Boost Scrolls the rate is 100 — that path is reached by playing, and it is not a lottery. | Etkin oran, Forge'a dokunmadan önce ekranda. Aynı seviye kurban ve beş Boost Scroll ile oran 100 olur — o yola oynayarak varılır ve bu bir çekiliş değildir. |
| `forge.tut.cost.title` | What it costs | Neye mal olur |
| `forge.tut.cost.subtitle` | Known before you commit | Taahhütten önce bilinir |
| `forge.tut.cost.p1x.title` | P1X | P1X |
| `forge.tut.cost.p1x.desc` | Target level × 1,000,000,000 P1X. Reaching Ancient +0 costs 1,010,000,000,000. Earned in play. | Hedef seviye × 1.000.000.000 P1X. Ancient +0'a ulaşmak 1.010.000.000.000 tutar. Oyunda kazanılır. |
| `forge.tut.cost.gold.title` | Gold | Gold |
| `forge.tut.cost.gold.desc` | Target level in Gold — 1,010 Gold for that same rung. Gold drops from Omegatsu, and Gold packs are also sold in the store. | Hedef seviye kadar Gold — aynı basamak için 1.010 Gold. Gold Omegatsu'dan düşer, ayrıca mağazada Gold paketleri satılır. |
| `forge.tut.gate.title` | Before any of this: RefineMaster | Bunların hepsinden önce: RefineMaster |
| `forge.tut.gate.desc` | Your RefineMaster must be at or above the item's current level, from +0 upward. Below it, the Forge button is dead and tells you the level it wants. RefineMaster drops from Omegatsu. | RefineMaster'ın, eşyanın mevcut seviyesinde ya da üstünde olmalı — +0'dan itibaren. Altındaysa Forge butonu ölü kalır ve istediği seviyeyi söyler. RefineMaster, Omegatsu'dan düşer. |
| `forge.tut.rate.title` | How the number is built | Sayı nasıl oluşur |
| `forge.tut.rate.subtitle` | Three parts, added | Üç parça, toplanır |
| `forge.tut.rate.base.title` | Base | Taban |
| `forge.tut.rate.base.desc` | Standard is 100. Paragon starts at 99 and erodes down to a 25 floor. Ancient and Primal sit on that floor. | Standard 100'dür. Paragon 99'dan başlar ve %25 tabanına iner. Ancient ve Primal o tabanda durur. |
| `forge.tut.rate.sacrifice.title` | Equal-level sacrifice | Aynı seviye kurban |
| `forge.tut.rate.sacrifice.desc` | +50, on Paragon targets and above. A tier-floor sacrifice is accepted but adds nothing. | +50; Paragon ve üstü hedeflerde. Tier tabanı kurban kabul edilir ama hiçbir şey eklemez. |
| `forge.tut.rate.boost.title` | Boost Scrolls | Boost Scroll |
| `forge.tut.rate.boost.desc` | +5 each, five maximum, +25 in total. Anything past the fifth is ignored. | Her biri +5, en fazla beş, toplam +25. Beşinciden sonrası dikkate alınmaz. |
| `forge.tut.path.title` | The 100 path | 100 yolu |
| `forge.tut.path.subtitle` | Reachable at the worst base in the game | Oyundaki en kötü tabanda bile ulaşılır |
| `forge.tut.path.math.title` | 25 + 50 + 25 | 25 + 50 + 25 |
| `forge.tut.path.math.desc` | Floor base, equal-level sacrifice, five Boost Scrolls. The roll is settled before it is thrown — at 100 there is no miss. | Taban şans, aynı seviye kurban, beş Boost Scroll. Zar atılmadan sonuçlanır — 100'de ıska yoktur. |
| `forge.tut.path.transition.title` | The one exception | Tek istisna |
| `forge.tut.path.transition.desc` | Standard +9 → Paragon +0 will not take a Copy Scroll. Bring a real +9. | Standard +9 → Paragon +0 geçişi Copy Scroll kabul etmez. Gerçek bir +9 getir. |
| `forge.tut.fail.title` | If it misses | Iskalarsa |
| `forge.tut.fail.subtitle` | Everything you lose, in one list | Kaybettiğin her şey, tek listede |
| `forge.tut.fail.spent.title` | P1X and Gold are already spent | P1X ve Gold zaten harcanmıştır |
| `forge.tut.fail.spent.desc` | Both are taken before the roll, and neither comes back on a miss. | İkisi de zardan önce alınır ve ıskada hiçbiri geri gelmez. |
| `forge.tut.fail.burned.title` | Sacrifice and scrolls burn | Kurban ve parşömenler yanar |
| `forge.tut.fail.burned.desc` | The sacrificed item and every Boost Scroll you loaded are consumed. | Feda edilen eşya ve yüklediğin her Boost Scroll tükenir. |
| `forge.tut.fail.preserved.title` | Your item does not fall | Eşyan düşmez |
| `forge.tut.fail.preserved.desc` | The target stays at exactly the level it was. There is no downgrade in this Forge. | Hedef, tam olarak olduğu seviyede kalır. Bu Forge'da seviye düşmesi yoktur. |
| `forge.tut.transparency.title` | What is disclosed | Neler açıklanır |
| `forge.tut.transparency.subtitle` | And where you can see it | Ve nerede görebilirsin |
| `forge.tut.transparency.rate.title` | The rate, before the tap | Oran, dokunuştan önce |
| `forge.tut.transparency.rate.desc` | The effective percentage sits above the Forge button while you set up the attempt. | Etkin yüzde, denemeyi kurarken Forge butonunun üstünde durur. |
| `forge.tut.transparency.determinism.title` | A settled outcome exists | Kesinleşmiş bir sonuç vardır |
| `forge.tut.transparency.determinism.desc` | At 100 the result is fixed, not drawn. | 100'de sonuç sabittir, çekilmez. |
| `forge.tut.transparency.currency.title` | Nothing here is real money | Buradaki hiçbir şey gerçek para değil |
| `forge.tut.transparency.currency.desc` | P1X and Gold are in-game currencies. P1X is earned in play. | P1X ve Gold oyun içi para birimleridir. P1X oyunda kazanılır. |
| `forge.tut.footer.line.forge` | The Forge is still open behind this sheet. | Forge bu sayfanın arkasında hâlâ açık. |
| `forge.tut.footer.line.hub` | This only becomes real at the Forge. | Bu, ancak Forge'da gerçek olur. |
| `forge.tut.footer.cta.back` | Back to the Forge | Forge'a dön |
| `forge.tut.footer.cta.open` **(Ç10 — TierSystem footer'ı da bunu çağırır)** | Open the Forge | Forge'u aç |

## 3.F IdentityClaim (20 + 1 koşullu)

| Anahtar | EN | TR |
|---|---|---|
| `identity.claim.eyebrow` | THE NAMING | İSİMLENME |
| `identity.rename.eyebrow` | RENAME | İSİM DEĞİŞTİR |
| `identity.claim.checking` | Checking… | Kontrol ediliyor… |
| `identity.rename.costLabel` | RENAME COST · %@ | İSİM DEĞİŞTİRME BEDELİ · %@ |
| `identity.rename.cta.priced` | Pay %@ & rename | %@ öde ve değiştir |
| `identity.rename.balance` | You hold %@ | Sende %@ var |
| `identity.claim.sealed.title` | Sealed. | Mühürlendi. |
| `identity.claim.sealed.body` | The board carries %@ from now on. | Tablo bundan sonra %@ adını taşıyor. |
| `identity.claim.err.taken.title` | That name is gone. | O isim gitti. |
| `identity.claim.err.notAllowed.title` | That name is not yours to take. | Bu isim senin alabileceğin bir isim değil. |
| `identity.claim.err.action.chooseAnother` | Choose another | Başka bir tane seç |
| `identity.claim.err.gold.body` | The rename costs %@. Your name is unchanged. | İsim değişikliği %@ tutuyor. İsmin değişmedi. |
| `identity.claim.err.gold.action` | Get Gold | Gold al |
| `identity.common.notNow` | Not now | Şimdi değil |
| `identity.claim.err.notEarned.title` | The naming isn't earned yet. | İsimlenme henüz kazanılmadı. |
| `identity.claim.err.sealed.body` | Naming is closed right now. Your record is untouched. | İsimlenme şu an kapalı. Kaydına dokunulmadı. |
| `identity.claim.err.unknown.title` | The seal didn't come back. | Mühür geri dönmedi. |
| `identity.claim.err.unknown.body` | The registry didn't confirm. Check it — if the seal landed, your name is already here. | Kayıt defteri onaylamadı. Kontrol et — mühür oturduysa ismin zaten burada. |
| `identity.claim.err.unknown.action` | Check the registry | Kayıt defterini kontrol et |
| `dojo.return.cta` **(Ç6 — identity alert'i + PackReveal pill'i ORTAK)** | Return to the dojo | Dōjō'ya dön |
| `identity.claim.freeNote.priced` *(KOŞULLU — `renameCost` doluluğu doğrulanana dek YAZILMAZ, §5)* | Your first name is earned — it costs nothing. Changing it later costs %@. | İlk ismin kazanılmıştır — bedava. Sonradan değiştirmek %@ tutar. |

## 3.G RewardedAds (16)

| Anahtar | EN | TR |
|---|---|---|
| `ads.rail.title` | GOLD FOR ATTENTION | DİKKAT KARŞILIĞI GOLD |
| `ads.card.daily.title` | DAILY GOLD | GÜNLÜK GOLD |
| `ads.card.daily.line` | %@ Gold · one a day | %@ Gold · günde bir |
| `ads.card.extra.title` | EXTRA WATCH | EK İZLEME |
| `ads.card.extra.line` | %1$@ Gold · %2$d left today | %1$@ Gold · bugün %2$d hakkın kaldı |
| `ads.card.cta` | WATCH | İZLE |
| `ads.card.spent.title` | CLAIMED TODAY | BUGÜN ALINDI |
| `ads.card.spent.reason` | One a day. Resets 00:00 UTC. | Günde bir. 00:00 UTC'de yenilenir. |
| `ads.card.spent.cta` | OPEN GOLD PACKS | GOLD PAKETLERİNİ AÇ |
| `ads.card.covered.title` | COVERED BY YOUR PLAN | PLANIN KAPSIYOR |
| `ads.card.covered.reason` | Your subscription already covers this. Nothing to watch. | Aboneliğin bunu zaten karşılıyor. İzlenecek bir şey yok. |
| `ads.card.covered.cta` | MANAGE SUBSCRIPTION | ABONELİĞİ YÖNET |
| `ads.crown.title` | TRIBUTE SECURED | KARŞILIĞI ALINDI |
| `ads.crown.subtitle` **(Ç4 — "vault" düştü)** | %@ Gold — in your inventory now. | %@ Gold — şimdi envanterinde. |
| `ads.dismissed.title` | No Gold — you left early. | Gold yok — erken çıktın. |
| `ads.dismissed.body` **(Ç4)** | Gold only lands on a full watch. Your daily is still there. | Gold yalnız tam izlemede iner. Günlük hakkın duruyor. |

## 3.H PackReveal + Hand-off (8)

| Anahtar | EN | TR |
|---|---|---|
| `packreveal.header.delivered` | DELIVERED | TESLİM EDİLDİ |
| `packreveal.gold.unit` | GOLD | GOLD |
| `packreveal.footer.landed` | %@ — IN YOUR INVENTORY NOW | %@ — ŞİMDİ ENVANTERİNDE |
| `packreveal.footer.landed.plain` | IN YOUR INVENTORY NOW | ŞİMDİ ENVANTERİNDE |
| `packreveal.items.more` | +%d MORE | +%d DAHA |
| `handoff.provisions.title` | PROVISIONS LANDED | ERZAK İNDİ |
| `handoff.equip.body` | Equip what landed | İneni kuşan |
| `handoff.forge.body` | Take the scrolls to the Quantum Forge | Parşömenleri Quantum Forge'a götür |

*(`handoff.dojo.body` SİLİNDİ — yerine ortak `dojo.return.cta`, bkz. Ç6.)*

## 3.I PnL / CoinStats (9)

| Anahtar | EN | TR |
|---|---|---|
| `pnl.window.allTime` | ALL TIME | TÜM ZAMANLAR |
| `pnl.card.balance.title` | Balance | Bakiye |
| `pnl.card.total.title` | Total PnL | Toplam PnL |
| `pnl.card.unrealized.title` | Unrealized PnL | Açık PnL |
| `pnl.card.realized.title` | Realized PnL | Gerçekleşen PnL |
| `pnl.card.balance.sub` | %@ GOLD | %@ GOLD |
| `coin.stats.vol5m.title` | 5M VOL | 5M VOL |
| `coin.stats.netVol.title` | NET VOL | NET VOL |
| `coin.stats.travers24h.title` | 24H TRAVERS | 24H TRAVERS |

## 3.J YENİ ANAHTAR AÇILMAZ — mevcut anahtar yeniden kullanılır

| Kullanım yeri | Çağrılacak MEVCUT anahtar | Kanıt |
|---|---|---|
| StreakHub gün-sınırı (normal hâl) | mevcut gün-sınırı anahtarları | en:1123-1124 · tr:1138-1139 |
| Forge boş durum + picker butonu **(Ç7)** | `equip.empty.cta` | en:961 · tr:976 |
| LFA Rank boş durum başlığı ve butonu **(Ç7 — devredilen borç)** | mevcut cümle-anahtarlar | en:692/tr:633 · en:727/tr:668 |
| Forge zirvede ikincil link | `forge.fullPathCost` | en:1027 · tr:1042 |
| IdentityClaim kesinlik köprüsü | *"This is the name the leaderboard will carry."* | en:879 · tr:818 |
| IdentityClaim ölü buton sebebi | *"Six characters or more."* | en:881 · tr:820 |
| IdentityClaim SEALED CTA + alert kaçışları | `"Continue"` / `"Close"` | en:47/tr:47 · en:588/tr:530 |
| IdentityClaim INSUFFICIENT_GOLD başlığı + rename ön-kapısı | `identity.claim.err.gold` | en:1093 · tr:1108 |
| IdentityClaim doktrin satırı **(KORUNAN — değiştirilemez)** | `identity.claim.doctrine` | en:1085 · tr:1100 |
| PnL sıfır açık pozisyon SEBEP satırı | `empty.positions.body` | en:975 · tr:990 |
| PackReveal içeriksiz paket vakası | `purchase.pack.unlockedOnAccount` | en:1120 · tr:1135 |

## 3.K MEVCUT ANAHTARIN DEĞERİ GÜNCELLENİR (yeni anahtar açılmaz)

| Anahtar | Bugün | Olacak |
|---|---|---|
| `currency.gold.desc` (EN) | Bought or won. Spent on forging, packs and the market. | Bought or won. Spent in the forge, on packs, and in the market. |
| `currency.gold.desc` (TR) | Satın alınır ya da kazanılır. Dövmede, paketlerde ve pazarda harcanır. | Satın alınır ya da kazanılır. Forge'da, paketlerde ve pazarda harcanır. |
| `"PROMOTION RULES"` (TR, tr:661) | PROMOSYON KURALLARI | TERFİ KURALLARI → sonra `tier.tut.rules.header`'a taşınır, eski kayıt silinir |

---
---

# 4. UYGULAMA SIRASI

> Ölçüt: **(a) şu anda para yolunda yalan söyleyen** → **(b) parayı bloke eden** → **(c) bağı taşıyan** → **(d) çarpan.** Yakınlık testi: `feedback_near_to_money`.

## ADIM 0 — ÖN KOŞUL KATI (kod; hiçbir metin bundan önce yazılmaz)

Bu beş kalem metin yazılmadan kapatılır; hepsi mevcut yüzeyde, hiçbiri yeni ekran değil.

| # | İş | Neden metinden ÖNCE |
|---|---|---|
| 0.1 | **K1 — StreakHub faz hesabı `DayClock`un UTC gününe bağlanır** [StreakHubView.swift:436-457 ← DayClock.swift:27-33] | §3, §4 ve §11'in TÜM faz metinleri buna asılı; düzeltilmezse her cümle yanlış zamanda çıkar |
| 0.2 | **Forge fail dalında `loadScrollInventory()` + `loadSacrificeCandidates()`** [RefinementViewModel.swift:486-493, :498-514] | Düzeltilmeden yazılan "Harcandı: 3 Boost Parşömeni" satırı arkadaki "Available: N" ile çelişir; koşullu "malzemeler sende var" cümlesi bayat veriden YALAN söyler |
| 0.3 | **PackReveal kapısı: `modalSheetActive` + `firstLaunchDisclaimerBlocking`** [PackRevealHost.swift:138 ← CelebrationExclusion.swift:46, 92] | Kapı önce eklenir, kapsam sonra genişletilir — yoksa sheet'ten satış geldiğinde tören GÖRÜNMEDEN yanar |
| 0.4 | **Kutlama = bakiye deltası (Ç12)** — RewardedAds tacı `.rewarded` yerine deltaya bağlanır; `PnLCelebrationOverlay.present(_:)` kapısına `purchaseAscensionActive` | Sekiz yüzeyde tek hüküm; ödülden önce atılan kutlama kanıtlanmış yalandır |
| 0.5 | **PnlInfoCard sözleşmesi M1-M13 KARARA BAĞLANIR** (uygulama değil, hüküm) | Aşağıdaki her adım mikro-kart yazacak; sözleşme yoksa yedinci kart dili doğar. Karar bedava, borç pahalı |

## ADIM 1 — **PackReveal** *(paraya en yakın · Tier 1)*
İlk ödemeyi yapan oyuncunun huni halkası **hiç kapanmıyor**: Starter Pack ve backend pack kataloğu ne taç ne teslim alıyor, tek karşılık 2.2s'lik kart-içi rozet [KANIT: PurchaseScreen.swift:1887-1895, 2247-2257 · taç tek yerde :486]. Hüküm listesi 1-19 uygulanır; 16. hüküm (`.packReveal` post'u) tek satırdır ve MONEY IN hunisinin ilk halkasını ilk kez kapatır. **Bağ etkisi:** hand-off `handoff.equip.body` ile oyuncuyu ödemeden saniyeler sonra kuşanma ekranına koyar.

## ADIM 2 — **Quantum Forge** *(Tier 1 sink · oyunun tezi)*
Gold ve P1X'in en büyük çıkışı burada; `forge.cost.short.gold` Gold paketine giden **tek dürüst kapıdır**. Sıra: (a) Cost&Chance bakiye satırı + `forge.chance.miss.cost` (Ç1 hâli), (b) fail overlay'in tamamı, (c) MATERIAL/Copy Scroll sebep satırları, (d) iki boş durum, (e) Primal ölü butonun sökülmesi. **Bağ etkisi:** doktrin satırı ("It is going to hurt more.") sınavın tam yerinde konuşur.

## ADIM 3 — **Tutorials (ForgeTutorial → TierSystem)** *(Tier 1-2 + compliance)*
Belgenin **en zayıf eşiği** burada (güven 2 vs eşik 10) ve bu yüzey aynı zamanda simulated-gambling ifşasının taşıyıcısıdır. Sıra: Failure Behavior (Ç1) → Cost + RefineMaster kapısı → 100 yolu → şeffaflık (iç not "Apple gambling defense" ekrandan çıkar) → kapanış CTA'ları → TierSystem Standard yalanı (Ç2) + RefineMaster 5. kural. **Neden Forge'dan sonra:** tutorial, Forge'un düzeltilmiş davranışını anlatır; ters sıra tutorial'ı ikinci kez yalanlar.

## ADIM 4 — **IdentityClaim** *(Tier 2 · ödeme + bağ)*
Rename ücretli bir yoldur ve bedel başlığı iki katalogda da YOK — **ücretli yüzeyde çeviri sızıntısı** [KANIT: IdentityClaimSheet.swift:58]. Sıra: üç sızıntı → RENAME bakiye + B4 ön-kapısı → FAULT sözleşmesi (altı vaka) → SEALED teslimi. **Bağ etkisi:** oyunun tek isim-verme töreni; `.streak` gate düzeltmesi töreni tap anının üstüne düşmekten kurtarır.

## ADIM 5 — **StreakHub** *(Tier 3 para · Tier 1 bağ)*
Geri dönüş motoru. K1 (0.1) kapandıktan sonra: misafir dalı → üçüncü buton hâli → drop kartı (tek sayı kalemi + coachmark) → LEVEL→DAYS TO RECORD → hero kademe satırı → geri kalan cila. **Neden 5.:** günlük P1X ödülü paraya doğrudan dokunmaz ama ADIM 1-4'ün karşılığını **görecek oyuncuyu yarın geri getirir.**

## ADIM 6 — **LFA Rank** *(Tier 3 · tüm para yolunun güven zemini)*
`lfa.rank.axis.headline` — *"This board cannot be bought."* — mağazası, VIP'i ve paketleri olan bir oyunda satılamazlığın tek kanıt yüzeyidir; ADIM 1-4'ün hepsini korur. Sıra: SCORE ekseni iki satır → eksen şeridi → kozmetik/eşitlik notları → liste dibi → seçici temizliği → el kitabı düzeltmesi (Ç9). **Ödül merdiveni YAZILMAZ** (§5, iki defter).

## ADIM 7 — **PnlInfoCard (uygulama)** *(çarpan)*
Sözleşme ADIM 0'da karara bağlandı; burada uygulanır: `PnlAnalysisView` üç çelişkisi + disclaimer'ın `safeAreaInset(.bottom)`'a taşınması + `CurrencyPrimerSheet` yer-dili + CoinStatsCard'ın iki-ses/merdiven devralması. **Neden en sonda:** kendi ekranı Tier 4; ama sözleşmesi ADIM 1-6'nın hepsinde zaten yürürlükteydi.

## ADIM 8 — **RewardedAds** *(EN SON — bilerek)*
Dokuz bloker açık, AdMob SDK bağlı değil, cap/abone durumunu veren endpoint yok [KANIT: RewardedAdLoader.swift:50-62 · caravan.public.route.ts:10]. Üstelik ADIM 2-3-6 dürüstleşmeden bir reklam rayı açmak, çözülmemiş vaatlerin yanına "dikkat karşılığı Gold" koymak olur. Sıra: BLOKER-0 → 3 → 1 → 2 → 5-9 → metin. **Flag `ADS_ENABLED` ayrı ve son karardır.**

---
---

# 5. [ARAŞTIRILMADI] — kapananlar ve kalanlar

## 5.A KONSOLİDASYONUN KAPATTIKLARI (spec'ler birbirini kapattı)

| Kapanan soru | Nerede açıktı | Kapatan kanıt | Sonuç |
|---|---|---|---|
| Iskada P1X/GOLD gerçekten harcanıyor mu? | forge §6 | refinement.service.ts:336-362 → :370 → :395-408 | **EVET, iade yok** → Ç1 |
| Copy Scroll +9'da izinli mi? | forge §6 | refinement.service.ts:143, :188-197, :465 | **HAYIR** (geçişte yasak); iOS fallback :230 kod hatası → Ç3 |
| Standard'da feda zorunlu mu? (forge'un "ÇIKMAZ" bulgusu) | forge §7-3 | refinement.service.ts:220-228, :261-270 | **EVET** → tier kartındaki "no sacrifice required" yalan → Ç2 |
| Gold paketi gerçekten satılıyor mu? | forge (`forge.cost.short.gold` dayanağı) | topup.seed.json ×3 GOLD + storeproduct.seed.json 001/002/003 + purchase.service.ts:492-493 | **EVET (seed düzeyinde)**; canlı katalog kalanı aşağıda |
| "P1X satılmaz" iddiası tutuyor mu? | packreveal #22 | topup.seed.json — üç kayıt, üçü de GOLD; P1X top-up ürünü yok | **Seed düzeyinde TUTUYOR**; canlı katalog + `purchase.service.ts:493` else dalı kalanı aşağıda |
| `AppUser`da doğrulanmamış-bağlı verisi var mı? | streakhub §0-8 | AppUser.swift:20 `isVerified` VAR, `linkedAt` YOK; sunucu ikisini BİRLİKTE kullanıyor (mission.progress.service.ts:192-195) | Eksik alan **tam olarak `linkedAt`** — aşağıda |

## 5.B KALANLAR — ne kapanmadı, kapatmak için ne gerekir

### B1 · SUNUCU SÖZLEŞMESİ EKSİĞİ (istemci yazamaz — endpoint/alan gerekir)

| # | Açık kalem | Yüzey | Kapatmak için gereken |
|---|---|---|---|
| 1 | **`linkedAt` istemcide yok** → "doğrulanmamış-bağlı hesap" hâli tek başına ayırt edilemiyor; o dal YAZILAMIYOR | StreakHub §4 | `/intel/progress` yüküne ya da `AppUser`a `linkedAt` eklenmesi. **O ana dek ekranda ne yanlış vaat ne uydurma uyarı bulunur.** |
| 2 | **Reklam cap / kalan hak / abone-bastırma endpoint'i YOK** (yalnız public SSV callback) | RewardedAds BLOKER-3 | Authenticated `GET /caravan/ad-reward/status` → `{ code, rewardGold, remainingToday, suppressed }`. Gelmezse **kart render edilmez** (sayı uydurma yasağı) |
| 3 | **`mr` (zirve APS) iOS modelinde alan olarak yok** — API'de var | LFA Rank | `LeaderBoardData`ya alan eklenmesi. Eklenene dek satırda peak APS bir SAYI olarak anılmaz; yalnız eşitlik kuralı cümlesi yazılır |
| 4 | **Mevcut dönem için "benim sıram" ucu YOK** (tüm repoda arandı) | LFA Rank | Ya myRank ucu ya da liste dibinin Statistics'e devretmesi (bu spec ikincisini yazdı) |
| 5 | **`isSelf`in `row.id == me.id` bacağı ölü** (satır id'si leaderboard PK'sı, `userId` cevaptan siliniyor) | LFA Rank | Ya sunucu `userId`yi cevaba geri koyar ya bacak kaldırılır — **karar gerekli, araştırma değil** |
| 6 | **Flagged koşuda payload'da "sıralandı mı" alanı yok** (tek dolaylı iz `currentStreak == nil`) | LFA sonuç yüzeyi (kapsam dışı) | Payload'a `ranked` alanı. İşaretin **elle** kaldırılana dek sürmesi [unflag-lfa-user.ts:8, 34] bu borcu acil kılar |
| 7 | **İlk-isimde `renameCost` doluyor mu?** | IdentityClaim §A5 | Backend `hasNamed:false` yanıtının incelenmesi. Doğrulanana dek `identity.claim.freeNote` AYNEN kalır, `.priced` varyantı YAZILMAZ |
| 8 | **`INSUFFICIENT_GOLD` reddi ödeme ÖNCESİ mi?** | IdentityClaim vaka 3 | Hata dalında cevap gövdesinin okunması / sunucu sırasının doğrulanması. **O ana dek "hiçbir şey harcanmadı" güvencesi YAZILMAZ** |
| 9 | **`grantsLFABuff`ın sunucudaki karşılığı bulunamadı** (hangi tier neyi ne kadar açıyor) | PackReveal | Sunucu tarafında buff tablosunun bulunması. Bu belge buff **miktarı** hakkında tek cümle önermiyor; hand-off tetikleyicisi bu yüzden bayrağa değil **İÇERİĞE** bağlandı |
| 10 | **`PnlAnalysisSubData.trend`ın değer kümesi** — decode ediliyor, hiç kullanılmıyor | PnlInfoCard | Sunucu sözleşmesi. Doğrulanana dek renk kaynağı `value` işaretidir |

### B2 · İKİ DEFTER — tek başına bir yüzeyi kilitliyor

**LFA Rank ödül merdiveni (1 → Primal, 2-3 → Ancient, 4-10 → Paragon, 11-25 → Normal, 26-100 → Basic) BU YÜZEYE YAZILAMAZ.** Ekranın okuduğu Postgres defteri "dönemin EN İYİ koşusu"nu tutar [KANIT: leaderboard.handler.ts:309-325]; ödülü dağıtan worker **Redis** zset'ini okur ve o zset her koşuda eski anahtarı `ZREM` edip **SON koşuyu** `ZADD` eder [KANIT: lfa.leaderboard.ts:14-53 · lfa-leaderboard-reward.worker.ts:44-55, 106]. **Gösterilen sıra ile ödüllenen sıra aynı olmayabilir.**
**Kapatmak için:** iki defter tek gerçeğe indirilir (mühendislik kararı, copy kararı değil). İndirildiği an bu merdiven yüzeyin **en güçlü arzu kaldıracıdır** ve `lfa.rank.rewards.*` anahtarlarıyla filtre barının altına girer.

### B3 · MAĞAZA / CANLI KATALOG (açılıştan önce bir kez doğrulanır)

| # | Açık kalem | Bağlı iddia |
|---|---|---|
| 11 | **Canlı DB'de GOLD top-up ürünlerinin `status`u ve fiyat tier'ı** | `forge.tut.cost.gold.desc` ve `forge.cost.short.gold` — ikisi de **fiyat söylemiyor**, yalnız varlığı söylüyor; katalog boşsa cümle yalan olmaz ama ölü kapı üretir |
| 12 | **Canlı katalogta P1X top-up var mı?** (`purchase.service.ts:493` else dalı GOLD-dışı top-up'ı memoryCore'a yatırabiliyor) | Compliance metni "P1X is NEVER sold" [DisclaimerViewModel.swift:112] ↔ kervan rayının USD→P1X ilanı [CaravanTopupsViewModel.swift:187, 199-200]. **SUBMISSION BLOKER ADAYI** — kararı The Reader verir |
| 13 | **Mağaza kataloğu Primal seviyeli bir item satıyor mu?** | `forge.primal.body` — "It cannot be bought — you forged it." |
| 14 | **17+ derecelendirme + Simulated Gambling bayrağı** (App Store Connect ayarı, depodan görülemez) | İlgili satır tutorial'dan **düşürüldü**, mağaza sayfasına bırakıldı |

### B4 · CİHAZDA ÖLÇÜM (screenshot / tek satırlık test yeter)

| # | Açık kalem | Nasıl kapanır |
|---|---|---|
| 15 | Boş `Group`'a takılı `.onAppear` soğuk açılışta çalışıyor mu? (RewardedAdsRail.swift:34-35) | Cihazda tek ölçüm — çalışmıyorsa flag AÇIKKEN kalıcı karanlık (BLOKER-0). Düzeltme bedava: çağrı `CaravanSection`ın mevcut `.onAppear`'ına taşınır |
| 16 | TierSystem hero → ilk kart fold ölçümü (iPhone Air baseline) | Cihaz screenshot'ı (Canvas Stateless kuralı: şüphede screenshot) |
| 17 | PnlInfoCard 22pt değerin 0.5 katsayısıyla 11pt'ye inip alt satırla aynı puntoya düşmesi | Cihazda ölçüm |
| 18 | SF Mono harf-başına ilerleme (M2'nin 18 karakter künye bütçesi) | Geometri kanıtlı (≈151pt); yalnız advance ölçülmedi — bütçe marjlı seçildi |
| 19 | Geri butonu gizliyken kenar-çekme jesti çalışıyor mu? (`PnlAnalysisView` çıkmaz sokak riski) | Tek satırlık cihaz testi |

### B5 · ÖLÇÜM ALTYAPISI YOK (puanlamanın sınırı)

| # | Açık kalem |
|---|---|
| 20 | **Forge yüzeyinde tek analytics/logEvent çağrısı yok**; `.gameActionPerformed` yalnız BAŞARI dalında post ediliyor [RefinementViewModel.swift:488-491] → sistem başarısızlıkları hiç görmüyor |
| 21 | **Ray impression event'i yok** (yalnız tap + completed/dismissed) → RewardedAds sinyal eşiği ölçülemez |
| 22 | **PackReveal töreninin gösterildiği/düştüğü sayılmıyor**; satın alma başarısı sayılıyor [PurchaseScreen.swift:480] → `pack_reveal_shown` / `pack_reveal_dropped` / `handoff_dropped` eklenir |
| 23 | **SSV callback'inin gerçek gecikme dağılımı ölçülmedi** → "delta gelmezse tören yok" kuralı bu yüzden süre değil, **OLAY** temellidir |
| 24 | `forgeBoost` / `lfaRevive` / `energyRefill` için hiçbir çağrı yeri bulunamadı; `energyRefill`in tarif ettiği enerji sistemi oyunda bulunamadı |

> **Bu belgedeki HER puanlama kod okumasına ve `referans/13` kalibrasyon kuralına dayanır, ÖLÇÜME DEĞİL.** B5 kapanana dek eşik sayıları yeniden kalibre edilemez.

### B6 · THE READER'A AÇIK KARAR (araştırma değil, karar)

| # | Kalem |
|---|---|
| 25 | **Mono-HUD etiketleri İngilizce mi kalacak?** StreakHub'da "STREAK PROTOCOL", CHAINS/EFFORT, LONGEST/TOTAL PLAYS sabit İngilizce; bu bilinçli bir tasarım kararı OLABİLİR ama **karar olarak hiçbir yerde yazılmamıştır.** Aynı soru CoinStatsCard'ın `5M VOL / NET VOL / 24H TRAVERS` notasyonu için de geçerlidir |
| 26 | **Cümle-anahtar süpürmesi ayrı iş kolu mu?** Repoda cümle-anahtarlar canlı [en:459, 467, 1047, 1109]; Ç7 leaderboard borcunu buraya devretti |
| 27 | **`RefinementViewModel.generateLocalPreview` üç noktada backend'den sapıyor** (satır 220-225 taban şans, 230 Copy Scroll, 232 RefineMaster seviyesi) — copy doğrusunu yazıyor, fallback ayrıca hizalanmalı. Ayrı iş kolu |
| 28 | **`REFORGE_TRIAL_ENABLED` açılırsa** `forge.tut.gate.desc` ve `tier.tut.rule.refinemaster.desc` YENİDEN YAZILMALIDIR [trial.service.ts:19-21, :52-54 · refinement.service.ts:156-160] — bu not **flag runbook'una bağlanır** |

---
---

# 6. UYUM BEYANI (birleşik belge için)

- **Her olgu** `[KANIT: dosya:satır]` ya da `[ARAŞTIRILMADI]`; kaynak spec'lerin kanıtları birebir taşındı, yeni satır numarası üretilmedi.
- **LFA mekanikleri DONUK:** combo, drop oranları, tier eşikleri, quantum, faz süresi, cap, şelale sırası, streak merdiveni — hiçbirine dokunulmadı. Tek "sayı kalemi" StreakHub drop kartındaki **sunucuda karşılığı olmayan istemci çarpımının sökülmesidir** [KANIT: StreakHubView.swift:696 vs lfa.waterfall.ts:43-44]; bu mekanik değişikliği değil, kaynaksız sayının kaldırılmasıdır.
- **Zahmetsizlik dili sıfır:** "instant / passive / effortless / skip the grind / otomatik / zahmetsiz" — tüm tabloda 0 kullanım. Tek sınır vakası tutorials'ın *"reachable by playing"* ifadesidir; kısa yol değil **yol** tarif ediyor, korundu. RewardedAds'in `forgeBoost.line = "Speed up the Forge"` sızıntısı ray dışı olmasına rağmen düzeltme listesindedir.
- **Uydurma sayı / fiyat / geri sayım yok.** Her rakam bir `dosya:satır`a bağlı; endpoint olmayan yerde (reklam cap'i, ödül merdiveni, buff miktarı) **kart render edilmez / satır yazılmaz.**
- **P1X kuyruğu kanonik ve TEK:** "earned in play." / "oyunda kazanılır." (Ç5).
- **Kazanılmamış işaret gösterilmez:** LEVEL statsRow'dan çıkar, VIP tacı `hasScore` kapısına bağlanır, `dailyWheel.accent` brandGold'dan amber'a iner, kilitli Copy Scroll'a parıltı verilmez, kilitli çerçevelere nabız eklenmez.
- **Boş durum şablonu** (glif → başlık → **SEBEP** → yönlendiren buton) sekiz yüzeyde uygulandı; **butonsuz yüzeylerde** (PnlInfoCard, dokunulamayan tören host'ları) SEBEP satırı **yolu adıyla söyler** — bu, şablonun yazılı istisnasıdır.
- **Yeni ekran / yeni overlay ÖNERİLMEDİ.** Tüm hükümler mevcut view'lar, mevcut host'lar, mevcut rotalar ve mevcut sheet'ler üzerindedir.
- **Yeni dizelerin hepsi nokta-anahtar ve hepsi EN + TR.** Cümle-anahtar yalnız MEVCUT anahtarların yeniden kullanımında geçiyor (§3.J) ve o borç Ç7'de açıkça kaydedildi.
- **⭐ Tetikleyici satırı:** kaynak spec'lerin tamamında dolduruldu; K-D'de sayılan beş boş kapanış bu belgede kapatıldı.