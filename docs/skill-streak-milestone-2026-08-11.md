# STREAK MILESTONE ÖDÜLLERİ — TASARIM VE UYGULAMA

**Tarih:** 2026-08-11 · **Kaynak:** iki hasım-denetimli rapor + bu oturumda bağımsız kod doğrulaması
**Direktif:** *"Streak ödülleri de olmalı… milestone'lar ile ödüller olmalı. Authenticity is True Power."*
**Bağlı direktif:** doktrin **karakterleri** drop değil, **etkinlik başarısı** + **sıralama rank ödülü**; BUSHIDO/TEMPEST/TETSU artık **kostüm**.

**Kanıt disiplini:** her satır `[KANIT dosya:satır]` · `[HİPOTEZ + TEST]` · `[ARAŞTIRILMADI]`. Bu oturumda 40+ referans birinci elden açıldı; iki rapordan devralınan ve bu oturumda açılmayanlar `[DEVRALINDI]` işaretlidir.

---

## §0 BUGÜNKÜ GERÇEK

### 0.1 · Streak neyle artıyor — ve bu bir bug değil, bir ŞARTNAME

```
auth.ts:84-86     void ensureDailyStreak(decodedToken.uid);   ← HER REST isteği
wssOnline.ts      aynı çağrı                                   ← WS connection accept
      ↓
ensureDailyStreak (mission.progress.service.ts:~290-300)
      ↓  in-memory cache (userId → utcDateKey), günde 1 DB hit
recordActivity(userId, 'EXECUTE', 0)
```

`[KANIT src/core/middlewares/auth.ts:83-86]` — yorumu birebir: *"2026-05-05 — Daily streak gateway. User spec: günde herhangi bir action = +1 streak."*
`[KANIT mission.progress.service.ts:267-273]` — aynı spec daha uzun: *"tier1 için 1280 day streak; **lfa or cryptomarket or daily challenge or terminal** — daily ANY action streaks accumulate 1 per day."*

**Bu iki yorum aynı şeyi söylemiyor.** Spec **dört eylem sayıyor**; gerçekleme **her HTTP isteğini** eylem sayıyor. Token yenileme, arka plan WS reconnect, push-tap — hepsi streak veriyor. Yani bugünkü kapı, Reader'ın kendi spec'inin **aşırı geniş** bir okumasıdır. Bu ayrım §10/K1'in tamamıdır: mesele "bug mı" değil, **"ANY action" hangisi** sorusudur.

### 0.2 · Streak bugün NE ödüllendiriyor (üç canlı kanal)

| # | Kanal | Formül | Kanıt |
|---|---|---|---|
| 1 | **Günlük P1X** | `streakDays × 1.000`, **tavansız**, günün ilk chain'inde | `[KANIT mission.progress.service.ts:32-35]` `DAILY_STREAK_P1X_PER_DAY = 1000` |
| 2 | **Omegatsu combo çarpanı** | `max(1, currentStreak)` — per-tap, Omegatsu fazında | `[KANIT :23-24]` + dosya yorumu `:12-21` |
| 3 | **signalLevel** | 316 → Lv2, 640 → Lv3 — **ama `paidTier===4` anında 4** | `[KANIT :8-9, :55-59]` |

**Kanal 1'in büyüklüğü:** 100 günlük streak = **günde 100.000 P1X**. Aynı gün Daily Challenge'ın en cömert modifier'ı 150 P1X öder `[KANIT daily-challenge.service.ts:246,289 · config bonusMultiplier 0.5…1.5]`. Yani **streak zaten oyunun en büyük P1X musluğudur ve lineer büyür.** Bu, §1'in ödül kararının temelidir.

**Kanal 3 zehirlidir:** `computeLevel` `paidTier===4` ise streak'e **hiç bakmadan** 4 döner `[KANIT :55-59]`; `paidTier 2/3` yalnız 14 günlük recovery ister `[KANIT :10]`. Yani `signalLevel` **satın alınabilir bir ilerleme sayısıdır** ve StreakHub'da "LEVEL" tile'ı olarak gösterilir `[DEVRALINDI StreakHubView.swift:487]`. **Milestone merdiveni bu sayıya ASLA bağlanamaz.**

### 0.3 · Milestone bugün var — ama ödülsüz VE pratikte ateşlenmiyor

`[KANIT StreakHubView.swift:156, :168]` iki ayrı yerde aynı dizi: `[7, 30, 100, 316, 640, 1000]`.
Geçişte `AchievementUnlockPayload` post edilir, ceremony host çalışır — **hiçbir şey verilmez**, yalnız `icon: "flame.fill"` + `"Sustained focus. The path holds."`.

İki yapısal kusur:
1. **Tetik istemci-çıkarımlı.** `.onChange(of: signalProgress?.currentStreak) { old, new in guard let new, new > 0, old != new }` ve seremoni dalı `guard let oldVal = old, oldVal > 0`. Artış **sunucuda, günün ilk isteğinde** olur → `/intel/progress`'in **ilk** cevabı zaten artmış değeri taşır → `old == nil` → **seremoni ateşlenmez.** Yalnız oyuncu UTC gece yarısını uygulama açıkken geçirirse tetiklenir. `[KANIT StreakHubView.swift:151-194]` + `[HİPOTEZ + TEST: 23:59 UTC'de uygulama açık bırak, gözle; ya da fetchSignalProgress'i login zaman damgasıyla logla]`
2. **Tekrar-koruması uçucu.** `lastMilestonePosted` bir `@State` — relaunch'ta sıfırlanır. `[KANIT StreakHubView.swift:44]`

**Sonuç: "milestone'lar olmalı" direktifi yalnız ödülsüzlüğü değil, VAR OLAN kutlamanın da çalışmadığını kapsıyor.**

### 0.4 · Merdiven ÇELİŞKİSİ — oyunda beş ayrı streak merdiveni var

| Kaynak | Basamaklar | Kanıt |
|---|---|---|
| **Reader'ın yazılı spec'i** | 7 / 30 / 90 / 365 / 730 / **1280** | `[KANIT StreakBadge.swift:9-19]` — *"2026-05-05 user spec: Rank 1 = 1280 days (subscription DIŞI gerçek streak hedefi). İç eşikler milestone-aligned: hafta / ay / çeyrek / yıl / 2 yıl."* |
| `StreakTier.forStreak` (canlı kod) | 7 / 30 / 90 / 365 / 730 / 1280 | `[KANIT StreakBadge.swift:52-60]` |
| `StreakTier` enum **yorumu** | 2 / 3 / 6 / 11 / 26 / 76 | `[KANIT StreakBadge.swift:25-31]` — **bayat, kodla çelişiyor** |
| StreakHub milestone dizisi | 7 / 30 / 100 / 316 / 640 / 1000 | `[KANIT StreakHubView.swift:156,168]` |
| StreakHub "Streak Frames" | 0 / 316 / 640 / 1000 | `[KANIT StreakHubView.swift:~641-660]` — yorumu itiraf ediyor: *"Backend signalLevel threshold'larına göre"* |
| Tutorial "Streak Frames" | 1 / 316 / 640 / 1000 | `[KANIT StreakTutorialSheet.swift:~80-83]` |

**Kanonik olan birincisidir** — çünkü tek yazılı Reader spec'i odur, tek çalışan kod odur, ve **yedi sanat varlığı diskte ona göre kesilmiştir**: `Assets.xcassets/StreakBadgeT1…T7.imageset` `[KANIT: ls ile 7/7 doğrulandı]`.

### 0.5 · SIRALAMA ÇELİŞKİSİ — "streak" adı altında İKİ ayrı defter var

```
GET /intel/leaderboard/streak         → mission.leaderboard.service.ts:getStreakLeaderboard
                                         kaynak: UserMissionProgress.longestStreak
                                         CANLI · iOS: SignalLeaderboardSheet.swift
                                         [KANIT mission.route.ts:166]

GET /leaderboards?title=streak        → leaderboard.service.ts case 'streak' → getTmeLeaderboard
                                         kaynak: TmeState.mindScore (MIND LEAGUE)
                                         TME_ENABLED KAPALI → boş
                                         [KANIT leaderboard.service.ts:~78-82]
```

Kod TME için kendi hükmünü yazmış: *"SALT-OKUNUR ve ÖDÜLSÜZ… TME hiçbir para birimi vermez"* `[KANIT leaderboard.service.ts:~518-532]` ve *"`ACTIVE_LEADERBOARDS`'a KASITLI OLARAK EKLENMEZ: o liste ödül dağıtım cron'unu besler"* `[KANIT leaderboard.config.ts:~64-74]`.

`ACTIVE_LEADERBOARDS = ['minerift','fightarena','mergefall','market','lfa']` `[KANIT leaderboard.config.ts:3]` — **streak yok.** iOS dropdown'da ise `case streak = "Streak"`, slug `"streak"` `[KANIT LeaderBoardFilterModel.swift:17-40]` → oyuncu "Streak" seçer, **boş bir Mind League** görür.

### 0.6 · Gerçek streak tahtasının üç kusuru

`[KANIT mission.leaderboard.service.ts:~20-51]`
```ts
where:   { longestStreak: { gt: 0 } },
orderBy: [{ longestStreak: 'desc' }, { updatedAt: 'asc' }],
```

1. **Ölçü yanlış.** Reader **"daily streak sıralaması"** dedi; tahta **`longestStreak`** (all-time rekor) sıralıyor. Streak'i 300 günde kırılmış oyuncu, 299'u **canlı** olan oyuncunun önünde **sonsuza kadar** durur.
2. **Tie-break canlı bug.** `updatedAt:'asc'` = **en bayat oyuncu yukarı**. Lansmanda herkes 1 günlükken tahtanın tepesi "en uzun süredir dokunmayan"a göre sıralanır.
3. **Bot ve misafir filtresi YOK.** `getExcludedRewardUserIds` / `withoutBots` **hiç çağrılmıyor** — oysa emsal LFA tarafında yazılı: *"bot sıra da işgal etmemeli — yoksa insandan gerçek değer çalınır"* `[KANIT lfa-leaderboard-reward.worker.ts:~115-129]`.
   **Botlar defterin içindedir, pozitif yol kanıtlı:** `bot.runner.ts:41` `import { handleLFAAction }` → `:108` çağrı → `lfa.socket.ts:152` `recordActivity` `[KANIT, üçü de açıldı]`.

### 0.7 · MİSAFİR MUSLUĞU — canlı kural ihlali (bu oturumda birinci elden doğrulandı)

`grep -rn "assertLinkedAccount" src/features/mission/` → **SIFIR eşleşme.**
`recordActivity`'nin günlük P1X dalı `tx.memoryCore.update({ p1xBalance: { increment } })` + `memoryCorePoolBalance.upsert` yapıyor — **fasad yok, misafir kapısı yok, audit satırı yok** `[KANIT mission.progress.service.ts:~180-207]`.

Karşılaştır: `season.service.ts:claimAll` ilk satırı `await assertLinkedAccount(userId)` — yorumu *"MİSAFİR S2 — ÇEKEN ödül kapısı"* `[KANIT]`. Kapı metni: *"Kalıcı kimliğe bağlanmamış (misafir) hesap parayla/ödülle temas edemez"* `[KANIT account-link.guard.ts:~30-38]`. GUEST %100 canlı (MEMORY, 2026-08-09).

**Bugün bir misafir, hiç oynamadan, uygulamayı 7 gün açarak 1.000+2.000+…+7.000 = 28.000 P1X alır.**

### 0.8 · Ödül boru hattı fasad DIŞINDA

Oyunun tüm grant yolları `applyMutationTx` üzerinden geçmek zorunda: P1X-satılmaz invaryantı + `idempotencyKey @unique` + `EconomyMutation` audit satırı `[KANIT memoryCore/economy.service.ts:1-18 ve gövde]`. Union'da `'STREAK_DAILY_REWARD'` **yok**; günlük streak P1X'i bu üç garantinin **hiçbirinden** geçmiyor.

### 0.9 · Temiz sicil (kayda geçer — gelecek turlar için otomatik RET zemini)

- Streak **dondurma / telafi / kurtarma** ürünü: repo genelinde **sıfır** `[DEVRALINDI, iki bağımsız denetim aynı sonuç]`
- Streak **hatırlatma/uyarı push'u**: `src/features/notification` + `src/workers` → **sıfır** `[DEVRALINDI]`
- `DailyReturnSlot` şema yorumu: *"P1X alanı YOK — şema seviyesinde P1X grant temsil EDİLEMEZ"* `[KANIT schema.prisma:~2516-2527]`; `OfferTemplate`: *"P1X teklifi ŞEMA seviyesinde temsil edilmez"* `[KANIT ~:2529-2536]` → **yasağı şemaya yazma emsali VAR.**
- `resetStreak` (streak'i 0'a çeken tek fonksiyon) **hiçbir yerden çağrılmıyor** `[KANIT: grep, tek eşleşme tanımın kendisi, :399]`. Kodun gerçek kuralı `newStreak = 1` — yani "kaçırmak birdir", eski seri yok olur ama o günkü eylem yeni günü 1 yapar. Bu, "bir gün kaçırmak sıfırdır" vaadiyle **çelişmez** (eski seri gerçekten sıfırlanır), ama `resetStreak`'in ölü durması kuralın hiç ifade edilmediğini gösterir.

### 0.10 · Canlı yanlış vaatler (copy borcu)

| Yer | Söylenen | Gerçek |
|---|---|---|
| `en.lproj/Localizable.strings:403` | *"Each day adds **+5% drop rate**"* | Etki **multiplicative** ve **dolaylı** (combo üzerinden) `[KANIT :403 + mission.progress.service.ts:12-21]` |
| `:649` | *"Each streak day **multiplies tier drop rates**. Cap 1M%."* | Streak **drop rate'e doğrudan dokunmuyor** |
| `:442` | *"×60 at 60-day streak"* | Bu **doğru** — combo çarpanı `[KANIT :23-24]` |
| `:1123` | *"Ultimate hands you the gear on day one. It cannot hand you the streak — that one is only ever yours."* | **DOĞRU ve bu tasarımın mühürlü tezi** — canlı copy'de zaten var |
| `StreakHubView.swift:6` | *"Streak = günde en az 1 kez LFA Omegatsu tamamlamak"* | **YANLIŞ** — auth isteği yeter |
| `StreakTutorialSheet` §Streak | *"Complete 1 Chain (Omegatsu) per day → streak +1"* | **YANLIŞ** |
| `StreakTutorialSheet` §Daily Reward | *"First chain of the day grants P1X bonus"* | **YANLIŞ** — ilk **istek** |
| `StreakTutorialSheet` §Anti-Cheat | *"APS > 35 flags account → **no streak**/leaderboard"* | **YANLIŞ** — flag yalnız `lfa.socket` dalını atlar; auth yolu streak'i **ve P1X'i** vermeye devam eder |
| `daily-challenge.config` STREAK_DAY | *"Streak multiplier doubled"* | `bonusMultiplier: 0.75` yalnız P1X'i ölçekler → **75 P1X**, "Precision" gününden (1.0 → 100 P1X) **%25 DAHA AZ**, ve streak çarpanına **sıfır** etki `[KANIT daily-challenge.service.ts:246,289 + config:~106-110]` |

---

## §1 MERDİVEN

### 1.1 · ÖDÜL SINIFI KARARI — materyal ödül YOK, ve bu bir kısıtlama değil ÇÖZÜMDÜR

Merdivenin **currency (Gold/P1X/item) vermemesi** dört bağımsız sebeple zorunludur:

**(a) Streak zaten materyal ödülünü HER GÜN ödüyor.**
`streakDays × 1.000 P1X`, tavansız, lineer `[KANIT :32-35]`. Gün 30'da bu **30.000 P1X/gün**. Tek seferlik bir milestone ödülü ancak 30.000'i geçerse hissedilir; geçerse günlük musluğu anlamsızlaştırır; geçmezse gürültüdür. **Merdiven ikinci kez ödeyemez — birincisi zaten oradadır ve büyüyor.**

**(b) Gold sayısal olarak hakaret eder.** `$0,99 = 1.000 Gold` `[satis-katalogu §2.4]`. 300 Gold ≈ **$0,30**. Aynı katalog: Ultimate ayda **10.000.000 Gold** basıyor = **günde 333.333** `[satis-katalogu §2.2]`. 30 gün kesintisiz disiplin = bir Ultimate gününün **%0,09'u**. Bir merdivenin fiyatı olamaz; Gold verirse **40 sent** olur ve `:1123`'teki *"It cannot hand you the streak"* cümlesi yalan olur.

**(c) Materyal ödül misafir/bot musluğunu ANINDA para musluğuna çevirir.** §0.6/§0.7 kapatılmadan tek Gold satırı ship edilemez; kapatılsa bile grant yüzeyi kalıcı bir farm hedefi doğurur.

**(d) Ödül cron'una girmek yasak.** `streak`'i `ACTIVE_LEADERBOARDS`'a eklemek `[leaderboard.config.ts:3]` ödül dağıtımını streak'e bağlar — kodun TME için yazdığı hükmün birebir tersi.

> **Merdivenin ödediği şey, günlük ödülün ASLA ödeyemeyeceği şeydir: KALICILIK.**
> P1X harcanır. İşaret harcanmaz.

### 1.2 · MERDİVENİN ÖDEDİĞİ ÜÇ ŞEY (üçü de satın alınamaz, üçü de bugün kodda var)

| Ödül | Nedir | Neden satın alınamaz | Maliyeti |
|---|---|---|---|
| **İŞARET** (MARK) | `StreakBadgeT{n}` rozetinin bir üst kademeye geçmesi | `StreakTier.forStreak` **yalnız gün sayısı** okur; `paidTier` girmez `[KANIT StreakBadge.swift:52-60]` | **SIFIR** — 7 SVG diskte, 2026-05-05 |
| **KAYIT** (RECORD) | Profilde kalıcı, tarihli tek satır: *"Day 30 · sealed 2026-09-14"* | Tarih geriye üretilemez; hiçbir SKU tarih basamaz | Yeni tablo (§5), sıfır sanat |
| **DURUŞ** (STANDING) | WALKING TODAY tahtasında satır (§2) | Tahta `currentStreak` okur; ödül dağıtmaz | §2'deki onarımlar |

**Dördüncü ödül — KARAKTER — uzak basamaklarda, ama BUGÜN ADLANDIRILMAZ.** Gerekçe §4.3.

### 1.3 · BASAMAKLAR — her sayının kaynağı

| # | Gün | Ad EN | Ad TR | İşaret | Sayının KAYNAĞI |
|---|---|---|---|---|---|
| 1 | **7** | THE WEEK | HAFTA | T7 → **T6** | Reader spec *"hafta"* `[StreakBadge.swift:9-19]` + `forStreak case 7..<30` `[:53]` + `StreakBadgeT6.imageset` diskte |
| 2 | **30** | THE MONTH | AY | T6 → **T5** | Reader spec *"ay"* + `case 30..<90` `[:54]` + T5 diskte |
| 3 | **90** | THE QUARTER | ÇEYREK | T5 → **T4** | Reader spec *"çeyrek"* + `case 90..<365` `[:55]` + T4 diskte |
| 4 | **365** | THE YEAR | YIL | T4 → **T3** | Reader spec *"yıl"* + `case 365..<730` `[:56]` + T3 diskte |
| 5 | **730** | THE SECOND YEAR | İKİNCİ YIL | T3 → **T2** | Reader spec *"2 yıl"* + `case 730..<1280` `[:57]` + T2 diskte |
| 6 | **1280** | RANK ONE | BİRİNCİ RÜTBE | T2 → **T1** | Reader spec *"Rank 1 = 1280 days (subscription DIŞI gerçek streak hedefi)"* + `default` `[:58]` + T1 diskte |

**TR not:** "rütbe" bilinçli seçildi — **"sıra" (leaderboard rank) ile karışmasın**. 1280 bir işarettir, bir sıralama pozisyonu değildir.

**Uydurulmuş tek sayı yok. Her basamak üç bağımsız kaynağın kesişimidir:** (i) Reader'ın 2026-05-05 yazılı spec'i, (ii) canlı `forStreak` kodu, (iii) diskte hazır sanat varlığı. **Yeni sanat harcaması: SIFIR.**

### 1.4 · 1 ile 7 ARASINDA BASAMAK YOKTUR — ve olmamalıdır

En yüksek churn penceresi gün 1-7'dir; oraya bir "gün 3" basamağı koymak cazip. **RET:** gün 3'ün **hiçbir kaynağı yok** — ne spec, ne kod eşiği, ne varlık. Onu koymak, bu dokümanın yasakladığı uydurmanın ta kendisi olur.

**Yerine geçen mekanizma — eşik modelinin kendi çözümü:** skill'in üç-eşik modeli *"önemli olan iki sayı değil, aradaki MESAFE"* der ve *"mevcut seviyeyi yükselt VEYA eşiği düşür"* iki kaldıraç verir `[KANIT ~/.claude/skills/strategic-marketing/referans/13-esikler.md]`. Gün 1'deki oyuncunun eksiği ödül değil, **görünürlük**. Çözüm: THE ROAD kartı **gün 1'den itibaren tüm merdiveni ve bir sonraki basamağa kalan mesafeyi** gösterir. Boşluğu kapatan şey yeni bir ödül değil, boşluğun **görülmesi**dir.

Ayrıca gün 1-7 zaten materyal ödeniyor: 1.000 → 7.000 P1X/gün `[:32-35]`.

### 1.5 · 316 / 640 / 1000 — SÖKÜLÜR (hizalanmaz)

`316` ve `640` **streak eşiği değildir**; `signalLevel` eşikleridir `[KANIT :8-9]` ve `paidTier===4`'te **tamamen bypass edilir** `[KANIT :55-59]`. `1000` ise hiçbir yerde tanımlı değil — yalnız iOS'ta "visionary tier Diamond" olarak duruyor `[KANIT StreakHubView.swift:~641-660]`.

**Hüküm:** bu üç sayıyı 365/730'a "hizalamak" YANLIŞTIR — ücretsiz yolu zorlaştırır, satın alınan anlık yolu değiştirmez, yani **"streak" etiketli bir yüzeyde pay-gap'i genişletir.**
**Doğru iş: AYRIŞTIRMA.** `STREAK_LEVEL_2/3` backend'de **dokunulmaz** (signalLevel'e aittir). 316/640/1000 aynaları **streak yüzeylerinden sökülür**.

---

## §2 SIRALAMA KARARI

### Tek öneri: **AÇ — ama ödülsüz, canlı-ölçülü, ve adı düzeltilmiş olarak.**

#### 2.1 · İsim çatışması çözümü

| Uç | Bugün | Karar |
|---|---|---|
| `GET /leaderboards?title=streak` | MIND LEAGUE (TME, karanlık, boş) `[KANIT leaderboard.service.ts:~81]` | `case 'streak'` → **`case 'mindleague'`**. TME_ENABLED kapalı olduğu için **görünür kayıp SIFIR** — hiç `TmeState` satırı yok. |
| iOS dropdown `LBModule.streak` | slug `"streak"` → yukarıdaki boş uca gider `[KANIT LeaderBoardFilterModel.swift:17-40]` | **`case mindleague = "Mind League"`**, slug `"mindleague"`. Lock-step zorunlu: kaçırılırsa `default: throw new HttpError(400, 'Invalid leaderboard title')` `[KANIT leaderboard.service.ts]` → **400**. |
| `GET /intel/leaderboard/streak` | Gerçek streak tahtası, canlı `[KANIT mission.route.ts:166]` | **Kalır**, ölçüsü ve kapıları değişir (aşağıda). |

#### 2.2 · Tahtanın ölçüsü — `currentStreak`

Reader **"daily streak sıralaması"** dedi. Bugünkü `longestStreak` bir **mezar taşı defteridir**: kırılmış rekorlar canlı yürüyüşün önünde durur. Değişiklik iki satır:

```ts
// mission.leaderboard.service.ts — getStreakLeaderboard
where:   { currentStreak: { gt: 0 } },                    // longestStreak → currentStreak
orderBy: [{ currentStreak: 'desc' },                      // canlı yürüyüş
          { longestStreak: 'desc' },                      // rekor tie-break — kayıp yok
          { userId: 'asc' }],                             // deterministik, updatedAt DEĞİL
```

`updatedAt:'asc'` **kaldırılmalıdır**: eşitlikte **en bayat** oyuncuyu tepeye koyar (§0.6). `@@index([currentStreak])` **zaten var** `[KANIT schema.prisma:~975]` → migration gerekmez.
`getUserStreakRank` de aynı alana çevrilir (bugün `longestStreak` sayıyor) — yoksa tahtadaki sıra ile "senin sıran" **farklı sayılar** gösterir.

**Ad:** `WALKING TODAY` / `BUGÜN YÜRÜYENLER`. Satırda iki sayı görünür: **canlı gün** (büyük) + **rekor** (küçük, gri).

#### 2.3 · Tahta ÖDÜLSÜZDÜR — ve bu kod yorumuna yazılır

`streak` **`ACTIVE_LEADERBOARDS`'a EKLENMEZ** `[leaderboard.config.ts:3]`. Gerekçe kodun kendi TME emsalinden alınır ve `mission.leaderboard.service.ts` başlığına birebir yazılır:

```
/**
 * WALKING TODAY — canlı streak tahtası. SALT-OKUNUR ve KALICI OLARAK ÖDÜLSÜZ.
 * `ACTIVE_LEADERBOARDS`'a ASLA eklenmez: o liste ödül cron'unu besler ve
 * streak oyunun satın alınamayan tek ekseni olarak kalmalıdır — sıraya para
 * bağlanırsa "varlık"ı otomatikleştirmek kârlı hale gelir.
 * Emsal: leaderboard.config.ts TME_LEADERBOARD_SORT_CFG yorumu.
 */
```

#### 2.4 · Tahta kapıları — açılmadan önce ZORUNLU

`getExcludedRewardUserIds()` + `withoutBots(..., sıra kaydırmalı)`, LFA emsali birebir `[KANIT lfa-leaderboard-reward.worker.ts:~115-129]`. **Null semantiği aynen korunur** (bilinmeyen küme boş küme sayılmaz) `[KANIT account-link.guard.ts:~60-80]`.
Botlar defterde olduğu kanıtlı (`bot.runner.ts:41,108` → `lfa.socket.ts:152`); misafirler de. Filtresiz tahta = **insanın sırasını çalan tahta**.

#### 2.5 · Direktifin "rank ödülü" maddesi nereye gidiyor

Reader: *karakterler etkinlik başarısı ve sıralama rank ödülü olarak kazanılacak.* Bu **hangi tahta** demiyor. Karar:

- **Karakter (doktrin) rank ödülü → LFA tahtası + etkinlikler.** Zaten oradadır: `lfa-leaderboard-reward.worker.ts` rank ödülünü item havuzundan çekiyor `[KANIT grantRewardItem, tüm non-consumable item'lardan rastgele]`. Yapılacak iş §4.2'de.
- **Streak tahtası → yalnız DURUŞ.** Ödül olarak verilebilecek tek şey, gelecekte, **para olmayan bir işaret** olabilir ("Top 10 of the walk, Sezon N"). Bu bile **DEFTER B doğana kadar ilan edilmez** (§4.3).

**Gerekçe tek cümle:** sıralamaya ödül bağlamak, oyuncuyu **var olmayı otomatikleştirmeye** iter; streak zaten §0.1 yüzünden otomatikleştirmeye en açık eksendir. Ödül eklemek §10/K1'i çözmeden yapılırsa **bot yazmayı kârlı hale getirir.**

---

## §3 KAÇIRMA ANI

### 3.1 · Kural — değişmez

Bir gün kaçırmak **eski seriyi yok eder**. Kodun bugünkü davranışı budur: `newStreak = 1` (o günkü eylem yeni günü açar), `streakBroken = lastActive !== null`, `newChainCount = 1` `[KANIT mission.progress.service.ts, recordActivity tx gövdesi]`. `longestStreak` **etkilenmez**: `newLongest = Math.max(progress.longestStreak, newStreak)` `[KANIT]`. Yani **rekor kalır, yürüyüş sıfırlanır.** Doğru ve dürüst.

**Kazanılmış İŞARET geri alınmaz.** Merdiven basamağı `max(longestStreak)` üzerinden anahtarlanır (§5.3) → kırılma işareti silmez.
**Ama işaret ÖMÜRDE BİR KEZDİR.** Kırılıp yeniden 7'ye yürüyen oyuncu seremoniyi **tekrar tetiklemez**. Kalıcılık kuralı ile tekrarlanamazlık kuralı ayrı iki kuraldır; ikisi de yazılır.

### 3.2 · Sunucu kırılmayı SÖYLEMEK ZORUNDA — bugün söylemiyor

`RecordActivityResult` yalnız `{ progress, dailyP1xReward, isFirstChainOfDay }` taşıyor `[KANIT :71-77]`. `streakBroken` transaction içinde **hesaplanıyor ama dışarı çıkmıyor**; `getProgress` de taşımıyor `[KANIT :412-430]`. Oyuncu 214 günlük serisini kaybettiğinde oyun ona **hiçbir şey söylemez** — sadece sayı 1 olur.

**Ekleme:** `streakBroken: boolean`, `brokenFrom: number` → `RecordActivityResult` → `/intel/progress`. Kırılma başına **tek atış** guard (bir kez okununca temizlenir).

### 3.3 · KIRILMA KARTI — dürüst kayıp, şantaj değil

DNA: `DojoReturnCardHost.swift` — dosya başlığında zaten mühürlü: *"para yolu yok — yalnız tab-switch"* `[DEVRALINDI]`. Kart:

- Söylediği: **kaç gündün, ne zaman kırıldı, rekorun duruyor, bugün yeniden 1'sin.**
- Söylemediği: fiyat yok · geri sayım yok · başka oyuncu yok · "kurtar" yok · "neredeyse başarıyordun" yok.
- Kapanışı: backdrop-tap + swipe + "Not now" (üç yol) + `quietForAutoPresent`.
- Kapı değişirse (K1) **tek seferlik kural-değişimi satırı**: *"Kuralı 11 Ağustos'ta değiştirdik: uygulamayı açmak artık saymıyor."*

### 3.4 · KALICI RET — dosya başlığına yazılır, plan dokümanına DEĞİL

```swift
// StreakBreakCardHost.swift
// KALICI YASAK (Reader kararı · satis-katalogu §4 · bu doküman §8):
// Bu karta ASLA eklenmez: streak dondurma, telafi, "kurtar", reklam-izle-geri-al,
// Gold ile onarım, geri sayım, "son şans", başka oyuncunun serisi.
// Kaçırmak sıfırdır. Bu kart yalnız GERÇEĞİ söyler ve kapanır.
// Bir denetim burayı "iyileştirilebilir" bulursa: REJECTED-by-design.
```

Emsal: `DojoReturnCardHost.swift`'in yaptığı gibi yasak **koda gömülür** — plan dokümanı okunmayabilir, dosya başlığı okunur.

### 3.5 · Bildirim disiplini

Bugün streak hatırlatma push'u **yok** `[DEVRALINDI: notification + workers → 0 eşleşme]` ve `LFAStreakReminderScheduler` yerel, tek atış, kendine-referanslı `[DEVRALINDI]`. Kapı sıkılaştığında (K1) hatırlatıcı **gerçek bir 22 saatlik kayıp deadline'ına** dönüşür — kayıp-kaçınma nagging'inin tam sınırı.

**Yazılı disiplin (ihlal edilemez):**
1. Günde **en çok bir** hatırlatma.
2. **SAYI ASLA yazılmaz.** *"214 günlük serin"* = kayıp-kaçınma çerçevesi → yasak. *"Your streak is at risk"* → izin.
3. Kendine-referanslı kalır (başka oyuncu, sıra, ödül geçmez).
4. Bir milestone'a yaklaşma bildirimi **YASAK** ("3 gün kaldı" = merdiveni şantaja çevirir).

---

## §4 KARAKTER / KOSTÜM BAĞLANTISI

### 4.1 · Üç katman, üç kazanma kanalı, sıfır çakışma

| Katman | Nesne | Kanal | Bugünkü kod |
|---|---|---|---|
| **BEDEN — KARAKTER** | Doktrin kimliği (BUSHIDO/TEMPEST/TETSU hattı) | **Etkinlik başarısı + LFA rank ödülü** (Reader direktifi) | Bugün **drop havuzundan rastgele** düşüyor + Gold ile vendor'dan alınıyor |
| **GİYSİ — KOSTÜM** | Doktrin **parçaları** (5×/hat) | **Gold** (caravan_trader) | `seed-bushido-line.ts` priceGold **25.000 / 40.000 / 60.000 / 90.000 / 120.000** `[KANIT]` — hat başına 335.000 |
| **NİŞAN — İŞARET** | `StreakBadgeT{n}` + tarihli kayıt | **YALNIZ STREAK** — satın alınamaz, düşmez, takas edilmez | `StreakBadge.forStreak` yalnız gün okur `[KANIT :52-60]` |

**Streak'in beslediği kanal ÜÇÜNCÜSÜDÜR ve yalnız üçüncüsüdür.** Nişan nameplate'te, kostüm avatarda, karakter bedende render olur — üçü yan yana görünür, hiçbiri diğerinin yerine geçmez.

**Yapısal ayrım kuralı:** işaret bir `Item` **değildir** → drop havuzuna giremez, pazarda listelenemez, yaldızlanamaz, skora dokunamaz. Emsal: `DailyReturnSlot`'un P1X'i şema seviyesinde temsil etmeyerek yasaklaması `[KANIT schema.prisma:~2516-2527]`.
**Karşı-emsal uyarısı:** `gildedAt` bir `UserItem` **kolonudur** `[KANIT identity-mastery.service.ts:19,44 — GILD_THRESHOLD=25]`, yani "satılabilir nesnenin üstünde satın alınamaz işaret". Bu **yapısal satılamazlık kanıtı değildir**; işareti korumanın doğru yolu ayrı tablodur.

### 4.2 · Karakter kanalının BUGÜNKÜ ihlali — direktif kazara kısmen gerçekleşiyor

`lfa.drop.ts resolveTieredDrop` ve `lfa-leaderboard-reward.worker.ts grantRewardItem` **ikisi de** `prisma.item.findMany({ status:'ACTIVE', consumable:false, itemCode:{ notIn: BASIC_CONSUMABLE_CODES } })` yapıp **rastgele bir tane seçiyor** `[KANIT, ikisi de açıldı]`. Doktrin parçaları `ACTIVE` non-consumable item olarak seed'li `[KANIT seed-bushido-line.ts]` → **havuzun içindeler.**

Sonuç: rank-1 bugün **rastgele** bir doktrin parçası alabiliyor (Primal level 11010) **ve onu Gold'a satabiliyor**. Direktifin ruhu ihlal, harfi kazara kısmen yerine gelmiş.

**Onarım (Reader kararına bağlı, §10/K3):** doktrin prefix'li item'lar (`BUSHIDO_`, `TEMPEST_`, `TETSU_`) drop havuzundan ve rastgele rank ödülünden **`notIn` ile çıkarılır**; rank ödülü **belirli** bir doktrin parçasına bağlanır (rastgele değil).

**Sayılmayan maliyet — ARZ ŞOKU:** havuzdan çıkarma bir arz kesme kararıdır. (i) Mevcut sahiplerin pazar fiyatı yükselir, (ii) yeni oyuncunun tek yolu Gold veya rank/etkinlik olur, (iii) `STOCK_QTY = 3` ve **yeniden-stok cron'u YOK** `[satis-katalogu K5]` → oyunun en büyük Gold sink'i üç satıştan sonra sessizce kapanıyor. **Havuz kesilmeden önce cron onarılmalıdır**, yoksa parça hiçbir yoldan alınamaz hale gelir.

### 4.3 · Uzak basamakların ödül sınıfı — BUGÜN ADLANDIRILMAZ

Cazip olan: *"365 gün = THE READER karakteri."* **RET.**
`Regalia` **var olan bir tablo değildir** — kataloğun **önerdiği** tablodur ve orada **DEFTER B = USD** olarak tanımlıdır `[satis-katalogu §1: "DEFTER B = Regalia (yeni tablo, USD, Item DEĞİL)"]`; `schema.prisma` grep: **0 sonuç** `[DEVRALINDI, iki denetim aynı]`.

Tablosu olmayan bir ödülü, hiçbir oyuncunun bir yıl boyunca ulaşamayacağı bir basamağa **ilan etmek**, "vaat = teslim" kuralının ihlalidir.

**Karar:** 365 / 730 / 1280 basamakları kartta **görünür** — gün + ad + işaret + **`SEALED` / `MÜHÜRLÜ`** etiketi. **Ödül sınıfı adlandırılmaz.** DEFTER B doğduğunda karar verilir ve o kararın şartı **şema seviyesinde** yazılır:

```prisma
/// Streak merdiveninden verilen regalia. source ZORUNLU 'EARNED_ONLY'.
/// Hiçbir mağaza / pass / etkinlik / USD SKU'su bu satırı yazamaz —
/// grant yolu yalnız streak-milestone seal'idir.
```

---

## §5 ŞEMA + KOD

### 5.1 · Tablolar

```prisma
/// THE ROAD — streak merdiveni tanımı. Data-driven, seed'li.
/// CURRENCY ALANI YOK — deltaGold/deltaP1x/itemsJson ŞEMA SEVİYESİNDE YOKTUR.
/// Emsal: DailyReturnSlot (schema.prisma:~2516) — "P1X alanı YOK, şema
/// seviyesinde temsil EDİLEMEZ". Bu merdiven para vermez; yasak buradadır.
model StreakMilestoneDef {
  id         String   @id @default(uuid())
  day        Int      @unique          // 7 | 30 | 90 | 365 | 730 | 1280
  code       String   @unique          // ROAD_WEEK | ROAD_MONTH | ...
  markAsset  String                    // "StreakBadgeT6" — iOS asset adı
  titleEn    String
  titleTr    String
  /// MARK = işaret + kayıt (7/30/90) · SEALED = sınıfı henüz adlandırılmadı (365/730/1280)
  rewardClass String  @default("MARK")
  /// DEFTER B doğduğunda doldurulur. Item DEĞİL — string kod.
  regaliaCode String?
  active     Boolean  @default(false)  // karanlık doğar
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
}

/// Mühürlenen basamak. Ömürde bir kez — @@unique garantidir.
model UserStreakMilestone {
  id        String   @id @default(uuid())
  userId    String
  day       Int
  /// Gerçekten o gün mühürlendi mi, yoksa geçmişten tanındı mı?
  /// retro=true satırlarda sealedAt = tanıma tarihidir, KAZANMA tarihi DEĞİL.
  /// Copy bu ayrımı yansıtır: "Earned {date}" vs "Recognized {date}".
  retro     Boolean  @default(false)
  sealedAt  DateTime @default(now())
  /// Bir gün currency eklenirse audit köprüsü. Bugün DAİMA null.
  mutationId String?
  /// Seremoni gösterildi mi (sunucu-otoriter; istemci çıkarımı YASAK).
  ceremonyShownAt DateTime?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, day])
  @@index([userId, ceremonyShownAt])
}
```

Emsal: `UserSeasonRewardClaim` — `@@unique([userId, seasonId, tier, track])` + `mutationId` audit köprüsü `[KANIT schema.prisma:~2756-2770]`.

### 5.2 · Idempotency anahtarı

Bugün currency yok → `applyMutationTx` çağrısı yok → `EconomyMutation` satırı yok. **Birincil savunma `@@unique([userId, day])`'dir.**
DEFTER B doğar ve regalia grant'i gerekirse, anahtar **şimdiden sabitlenir**:

```
idempotencyKey = `streak-milestone:${userId}:${day}`
kind           = 'STREAK_MILESTONE'      // EconomyMutationKind union'a eklenir
source         = 'GAMEPLAY'              // P1X-satılmaz invaryantı sağlanır
```

`EconomyMutation.idempotencyKey` `@unique` → replay ikinci kez iş yapmaz `[KANIT economy.service.ts]`.

### 5.3 · Mühürleme — nerede, hangi anahtarla

**Ev: `recordActivity`'nin mevcut Serializable transaction'ı.** Zaten doğru ev: retry loop'lu, atomik, günde bir kez geçiliyor `[KANIT :~95-115]`.

```ts
// recordActivity tx içinde, updated yazıldıktan hemen sonra:
const isGuest = await isGuestUser(tx, userId);          // T1 ile gelen yardımcı
let newlySealed: number[] = [];
if (!isGuest && await streakMilestonesEnabled()) {
  // ANAHTAR: max(longestStreak) — kırılma işareti silmez, tekrar da açmaz.
  const reach = Math.max(newLongest, newStreak);
  const defs  = await tx.streakMilestoneDef.findMany({
    where: { active: true, day: { lte: reach } }, orderBy: { day: 'asc' },
  });
  for (const d of defs) {
    const r = await tx.userStreakMilestone.createMany({
      data: [{ userId, day: d.day, retro: false }], skipDuplicates: true,
    });
    if (r.count > 0) newlySealed.push(d.day);
  }
}
```

**Üç garanti:**
- **Ömürde bir kez** — `@@unique` + `skipDuplicates`. Kırılıp yeniden 7'ye yürüyen ikinci kez mühürlemez.
- **Kalıcı** — `max(longestStreak)` anahtarı, `currentStreak` değil. Kırılma işareti geri almaz.
- **Retro kaskadı ücretsiz** — `day <= reach` olan **tüm** basamaklar aynı geçişte mühürlenir. Ayrı "claimAll" endpoint'i gerekmez (`season.service.claimAll` deseninin sadeleşmiş hâli `[KANIT]`).

**MİSAFİR:** `assertLinkedAccount` burada **throw ETMEZ**. `recordActivity` auth middleware'inden çağrılıyor `[KANIT auth.ts:86]`; throw etmek her isteği bozar. Doğru kalıp: **sessiz atlama** (`isGuest` → mühürleme yok, günlük P1X yok). Bu, `season.service.claimAll`'daki throw-eden kapıdan **bilinçli sapmadır** ve kod yorumuna gerekçesiyle yazılır.

### 5.4 · Retro-unlock (mevcut kullanıcılar için tek seferlik backfill)

```
scripts/backfill-streak-milestones.ts
  for each UserMissionProgress where longestStreak >= 7 and user not guest/bot:
    for each def where def.day <= longestStreak:
      createMany({ userId, day, retro: true, ceremonyShownAt: now() }, skipDuplicates)
```

**`retro: true` ve `ceremonyShownAt = now()` ZORUNLU:** (i) mühürleme tarihi kazanma tarihi değildir, copy bunu söyler (*"Recognized"* / *"Tanındı"*, `"Earned"` DEĞİL); (ii) aksi hâlde 40 günlük bir oyuncu uygulamayı açtığında **iki seremoni üst üste** patlar.

### 5.5 · Teslim boru hattı — seremoni sunucu-otoriter olur

```
recordActivity  →  newlySealed: number[]  →  RecordActivityResult
                                              (+ streakBroken, brokenFrom — §3.2)
        ↓
GET /intel/progress   →   pendingCeremony: [{ day, code, markAsset, titleEn, titleTr }]
        │                 (UserStreakMilestone where ceremonyShownAt IS NULL)
        ↓
iOS StreakHubView / uygulama açılışı
   → AchievementUnlockPayload (mevcut şekil, KORUNUR):
       id: "streak-milestone-\(day)"
       headerLabel: "◇  THE ROAD  ◇"
       icon: markAsset  ← "flame.fill" DEĞİL, basamağın kendi rozeti
       isMilestone: true
   → AchievementCelebrationHost (mevcut host, celebration-routing kuralı)
        ↓
POST /intel/streak/ceremony-ack { days: [7] }   →  ceremonyShownAt = now()
```

**Bu, §0.3'ün iki kusurunu birden kapatır:** tetik artık `old != nil` çıkarımına bağlı değil (ilk fetch'te de gelir) ve tekrar-koruması `@State` değil **DB kolonu**.

`.onChange(of: currentStreak)` dalındaki `milestones = [7,30,100,316,640,1000]` dizileri **silinir** (`StreakHubView.swift:156, 168`); istemci artık merdiveni **bilmez**, sunucudan alır.

### 5.6 · Flag

`PHASE_FLAG_SEED`'e ekleme `[KANIT feature-flag.service.ts:~31-48]`:
```ts
{ key: 'STREAK_MILESTONES_ENABLED',
  description: 'THE ROAD — streak merdiveni; işaret+kayıt, HİÇBİR para birimi vermez' },
```
`StreakMilestoneDef.active` de `false` doğar → **çifte karanlık** (`OfferTemplate` deseni `[KANIT schema.prisma:~2529-2536]`).

### 5.7 · Fasada taşıma (M-fazından ÖNCE)

Günlük streak P1X'i bugün fasad dışında `[KANIT §0.8]`. Merdiven inmeden önce:
```ts
await applyMutationTx(tx, {
  userId, kind: 'STREAK_DAILY_REWARD', source: 'GAMEPLAY',
  deltaP1x: rewardDecimal, pool: 'MAIN',
  idempotencyKey: `streak-daily:${userId}:${utcDateKey}`,
  description: `Daily streak ${newStreak}`,
});
```
`EconomyMutationKind` union'a `'STREAK_DAILY_REWARD'` eklenir. Kazanç: idempotency + audit + P1X-satılmaz invaryantı, üçü birden.

---

## §6 COPY EN+TR

**Lock-step kuralı:** her satır aynı commit'te `en.lproj` + `tr.lproj`.

### 6.1 · THE ROAD kartı — başlık ve tez

| EN | TR |
|---|---|
| `THE ROAD` | `YOL` |
| `This ladder has no price. It never will. Every rung is a day you showed up — and a day cannot be bought.` | `Bu merdivenin fiyatı yok. Hiç olmayacak. Her basamak, geldiğin bir gündür — ve bir gün satın alınamaz.` |
| `Day boundary is 00:00 UTC — the same clock for everyone, on every device.` | `Gün sınırı 00:00 UTC — herkes için aynı saat, her cihazda aynı.` |

*(İkinci satır `getToday()` gerçeğidir `[KANIT :37-40]`; bugün yalnız tutorial'da yazıyor, karta taşınır.)*

### 6.2 · Basamaklar

| Gün | EN başlık | EN satır | TR başlık | TR satır |
|---|---|---|---|---|
| 7 | `THE WEEK` | `Seven days. The first one that costs something.` | `HAFTA` | `Yedi gün. Bedeli olan ilki.` |
| 30 | `THE MONTH` | `Thirty days. This is where it stops being a mood.` | `AY` | `Otuz gün. Artık bir heves değil.` |
| 90 | `THE QUARTER` | `Ninety days. Most people are gone by now. You are not.` | `ÇEYREK` | `Doksan gün. Çoğu kişi çoktan gitti. Sen gitmedin.` |
| 365 | `THE YEAR` · `SEALED` | `A full year. What this rung gives has not been named yet — and will not be named before it exists.` | `YIL` · `MÜHÜRLÜ` | `Tam bir yıl. Bu basamağın verdiği şey henüz adlandırılmadı — var olmadan adlandırılmayacak.` |
| 730 | `THE SECOND YEAR` · `SEALED` | `Two years. The second is harder than the first. It always is.` | `İKİNCİ YIL` · `MÜHÜRLÜ` | `İki yıl. İkincisi birincisinden zordur. Hep öyledir.` |
| 1280 | `RANK ONE` · `SEALED` | `1280 days. The number you set yourself.` | `BİRİNCİ RÜTBE` · `MÜHÜRLÜ` | `1280 gün. Kendi koyduğun sayı.` |

**Mühür satırları (durum etiketleri):**

| Durum | EN | TR |
|---|---|---|
| Mühürlü (gerçek) | `Earned {date}` | `{date} tarihinde kazanıldı` |
| Mühürlü (retro) | `Recognized {date}` | `{date} tarihinde tanındı` |
| Kilitli | `{n} days to go` | `{n} gün kaldı` |

### 6.3 · Seremoni

| EN | TR |
|---|---|
| `◇  THE ROAD  ◇` | `◇  YOL  ◇` |
| `{TITLE} · DAY {n}` | `{BAŞLIK} · GÜN {n}` |
| `Sealed. It stays yours — even if the streak breaks.` | `Mühürlendi. Seri kırılsa bile senin kalır.` |

### 6.4 · Kırılma kartı

| EN | TR |
|---|---|
| `THE WALK ENDED` | `YÜRÜYÜŞ BİTTİ` |
| `{n} days. It ended on {date}.` | `{n} gün. {date} tarihinde bitti.` |
| `Your longest walk is still {longest} days. Nothing takes that.` | `En uzun yürüyüşün hâlâ {longest} gün. Onu kimse almaz.` |
| `Your marks stay sealed.` | `İşaretlerin mühürlü kalır.` |
| `Today is day one. Again.` | `Bugün birinci gün. Yeniden.` |
| `Not now` | `Şimdi değil` |
| *(kural değişimi, tek seferlik)* `The rule changed on {date}: opening the app no longer counts.` | `Kural {date} tarihinde değişti: uygulamayı açmak artık saymıyor.` |

### 6.5 · Tahta

| EN | TR |
|---|---|
| `WALKING TODAY` | `BUGÜN YÜRÜYENLER` |
| `Live streaks only. Nothing is awarded here — this board pays in standing.` | `Yalnız canlı seriler. Burada hiçbir ödül dağıtılmaz — bu tahta duruşla öder.` |
| `record {n}` | `rekor {n}` |
| `No one is walking yet.` | `Henüz yürüyen yok.` |

### 6.6 · Yanlış vaat onarımları (canlı copy)

| Dosya | Bugün | Olacak EN | Olacak TR |
|---|---|---|---|
| `en:403` / `tr:402` | `Each day adds +5% drop rate.` | `One action a day keeps the streak alive. Higher streak, faster combo, better tier rolls. Miss a day — it resets.` | `Günde bir eylem seriyi yaşatır. Yüksek seri, hızlı combo, daha iyi tier atışı. Bir gün kaçır — sıfırlanır.` |
| `en:649` / `tr:647` | `Each streak day multiplies tier drop rates. Cap 1M%.` | `Streak multiplies combo gain during Omegatsu. Tier is read from combo — the effect is real but indirect.` | `Streak, Omegatsu sırasında combo kazancını çarpar. Tier combo'dan okunur — etki gerçek ama dolaylı.` |
| `daily-challenge.config` STREAK_DAY | `Streak multiplier doubled` | `Streak day — 75 P1X on completion.` | `Streak günü — tamamlayınca 75 P1X.` |
| `StreakHubView.swift:6` (yorum) | `Streak = günde en az 1 kez LFA Omegatsu tamamlamak` | *(K1'in cevabına göre yeniden yazılır)* | — |
| Tutorial §Streak | `Complete 1 Chain (Omegatsu) per day → streak +1` | *(K1'e bağlı)* | — |
| Tutorial §Daily Reward | `First chain of the day grants P1X bonus` | `First qualifying action of the day grants the P1X bonus` | `Günün ilk nitelikli eylemi P1X bonusunu verir` |
| Tutorial §Anti-Cheat | `APS > 35 flags account → no streak/leaderboard` | *(T7'nin kararına göre: ya iddia geri alınır ya kod gerçekleştirilir)* | — |
| Tutorial §Streak Frames | `Bronze 1+ / Silver 316+ / Gold 640+ / Diamond 1000+` | **SİLİNİR** — yerine THE ROAD merdiveni | **SİLİNİR** |

---

## §7 FAZ TABLOSU

**Sıra bağlayıcıdır: K → T → İ → M. Bir sonraki faza öncekini atlayarak girilmez.**
**Sıra ihlalinin bedeli:** M'yi T1/T2'den önce yaparsan **misafir ve bot** basamak mühürler. T3'ten önce yaparsan yeni sistemi **audit'siz bir P1X musluğunun** üstüne kurarsın. İ1'den önce yaparsan oyuncu işareti kazanır, sıralamada **boş bir Mind League** görür. K1'den önce **tek satır copy** yazarsan yanlış gerçeği mühürlersin.

| Faz | # | İş | Dosya | Boyut | Açılışı geciktirir mi |
|---|---|---|---|---|---|
| **K** | K1 | **Kapı kararı** — "ANY action" = her istek mi, kasıtlı eylem mi | `mission.progress.service.ts:267-273` · `auth.ts:83-86` | karar | **HAYIR** (karar, kod değil) |
| **K** | K2 | **Ödül sınıfı onayı** — merdiven materyal ödül vermez | bu doküman §1.1 | karar | HAYIR |
| **K** | K3 | **Arz kararı** — doktrin parçaları drop havuzundan çıkarılsın mı | `lfa.drop.ts` · `lfa-leaderboard-reward.worker.ts` · `seed-bushido-line.ts` | karar | HAYIR |
| **T** | T1 | 🔴 **Misafir kapısı** — günlük P1X grant dalına sessiz `isGuest` guard | `mission.progress.service.ts` P1X dalı · emsal `account-link.guard.ts` | **S** | **EVET — canlı kural ihlali, açılıştan önce inmeli** |
| **T** | T2 | 🔴 **Tahta kapısı** — `getExcludedRewardUserIds` + `withoutBots` (sıra kaydırmalı) | `mission.leaderboard.service.ts:~20-51,~92-113` | **S** | **EVET** (tahta canlıysa) |
| **T** | T3 | **Fasada taşıma** — `applyMutationTx`, `STREAK_DAILY_REWARD`, idempotencyKey | `mission.progress.service.ts` → `memoryCore/economy.service.ts` | **S** | HAYIR ama M'den önce zorunlu |
| **T** | T4 | 🔴 **Yanlış vaat** — "Streak multiplier doubled" → 75 P1X gerçeği | `daily-challenge.config.ts` · `daily-challenge.service.ts:246,289` | **XS** | **EVET** (canlı yanlış mekanik vaat) |
| **T** | T5 | Copy yalanları — drop rate `+5%` / `multiplies tier drop rates` | `en:403,649` · `tr:402,647` | **XS** | **EVET** |
| **T** | T6 | Tutorial 4 yanlış iddia + Frames bloğu | `StreakTutorialSheet.swift` | **XS** | HAYIR (K1 sonrası) |
| **T** | T7 | Anti-cheat gerçeği — flag'li kullanıcının streak'i ya durur ya iddia geri alınır | `lfa.socket.ts` flag dalı vs `auth.ts:86` | **S** | HAYIR |
| **T** | T8 | Bayat `StreakTier` enum yorumları (`2/3/6/11/26/76`) → `forStreak` ile hizala | `StreakBadge.swift:25-31` | **XS** | HAYIR |
| **T** | T9 | `streakBroken` + `brokenFrom` → `RecordActivityResult` → `/intel/progress` | `mission.progress.service.ts:71-77` + `getProgress` | **S** | HAYIR |
| **T** | T10 | Kırılma kartı (DojoReturn DNA + dosya-başlığı yasağı) | yeni `Components/Streak/StreakBreakCardHost.swift` | **M** | HAYIR |
| **T** | T11 | `resetStreak` — sil ya da gerçekten kullan (K1'e bağlı) | `mission.progress.service.ts:399-410` | **XS** | HAYIR |
| **İ** | İ1 | `case 'streak'` → `'mindleague'` (TME ucu) | `leaderboard.service.ts:~81` · `leaderboard.route.ts` | **S** | HAYIR |
| **İ** | İ2 | iOS lock-step: `LBModule.streak` → `.mindleague`, slug + dropdown | `LeaderBoardFilterModel.swift:17-40` | **S** | **EVET** — kaçırılırsa canlı **400** |
| **İ** | İ3 | Tahta ölçüsü `currentStreak` + tie-break onarımı + `getUserStreakRank` hizalaması | `mission.leaderboard.service.ts:~20-51,~92-113` | **S** | HAYIR (T2 sonrası) |
| **İ** | İ4 | Tahta adı + kalıcı "ödül dağıtılmaz" caption'ı + **kod yorumuna ödülsüzlük hükmü** | `mission.leaderboard.service.ts` başlık · `SignalLeaderboardSheet.swift` | **S** | HAYIR |
| **İ** | İ5 | StreakHub'a "TAHTA" düğmesi → `SignalLeaderboardSheet` | `StreakHubView.swift` | **S** | HAYIR |
| **M** | M0 | 🔴 **Prod dağılım sorgusu** (salt-okunur): `currentStreak` + `longestStreak` histogramı, misafir/bot kırılımıyla | — | **XS** | HAYIR · **kalibrasyonsuz merdiven ship edilmez** |
| **M** | M1 | `StreakMilestoneDef` + `UserStreakMilestone` migration | `prisma/schema.prisma` | **M** | HAYIR |
| **M** | M2 | Seed script — merdiven kanonu (6 satır) | `scripts/seed-streak-milestones.ts` | **S** | HAYIR |
| **M** | M3 | Mühürleme mantığı `recordActivity` tx'i içinde + `newlySealed` | `mission.progress.service.ts` tx gövdesi | **S** | HAYIR |
| **M** | M4 | `STREAK_MILESTONES_ENABLED` flag (karanlık doğar) | `feature-flag.service.ts:~31-48` · `LAUNCH_FLAGS_RUNBOOK.md` | **XS** | HAYIR |
| **M** | M5 | `/intel/progress` → `pendingCeremony` + `POST /intel/streak/ceremony-ack` | `mission.route.ts` · `mission.controller.ts` | **S** | HAYIR |
| **M** | M6 | Retro backfill script (`retro:true`, `ceremonyShownAt=now`) | `scripts/backfill-streak-milestones.ts` | **S** | HAYIR |
| **M** | M7 | THE ROAD kartı (6 basamak, mesafe göstergesi, UTC satırı) | yeni `View/Main/Streak/StreakRoadCard.swift` | **M** | HAYIR |
| **M** | M8 | Seremoni sunucu-otoriter olur; `icon` = `markAsset`; `milestones` dizileri **silinir**; `lastMilestonePosted` **kalkar** | `StreakHubView.swift:44,151-194` | **M** | HAYIR |
| **M** | M9 | **AYRIŞTIRMA** — 316/640/1000 aynaları streak yüzeylerinden sökülür; `STREAK_LEVEL_2/3` backend'de **DEĞİŞMEZ** | `StreakHubView.swift:156,168,~641-660` · `SignalStreakBar.swift` · `StreakTutorialSheet.swift` | **M** | HAYIR |
| **BLOKE** | B1 | 365/730/1280 ödül sınıfı — DEFTER B (`Regalia`) doğana kadar İLAN EDİLMEZ; doğunca şema şartı `source: EARNED_ONLY` | `satis-katalogu §1` · `schema.prisma` (tablo YOK) | **XL** | HAYIR |
| **BLOKE** | B2 | Doktrin havuz kesimi + `STOCK_QTY` yeniden-stok cron'u (arz şoku) | `lfa.drop.ts` · `lfa-leaderboard-reward.worker.ts` · caravan restock | **M** | HAYIR (K3'e bağlı) |

**Açılışı geciktiren kalemler yalnız beştir: T1, T2, T4, T5, İ2.** Beşi de **onarımdır, yeni özellik değil** — toplam boyut S+S+XS+XS+S. Merdivenin kendisi (M fazı) **karanlık doğar ve açılışı geciktirmez.**

---

## §8 KORKULUKLAR — yapısal olarak imkânsız kılınacaklar

| # | Yasak | Nasıl yapısal olarak imkânsız kılınır |
|---|---|---|
| 1 | **Streak satın alınamaz / satılamaz** | Merdiven yalnız `currentStreak`/`longestStreak` okur. `signalLevel` **hiçbir yerde** anahtar değildir — çünkü `paidTier===4` onu anında 4 yapar `[KANIT :55-59]`. Kod yorumuna gerekçesiyle yazılır. |
| 2 | **Streak dondurma / telafi / kurtarma ürünü** | `StreakBreakCardHost.swift` **dosya başlığında** kalıcı RET + `satis-katalogu §4` + bu doküman. Emsal: `DojoReturnCardHost.swift`'in yaptığı gibi yasak koda gömülür. |
| 3 | **Merdiven para veremez** | `StreakMilestoneDef`'te `deltaGold` / `deltaP1x` / `itemsJson` kolonu **YOKTUR**. Bir gün eklenmek istenirse **migration gerekir** — yani bir insan kararı, bir kaza değil. Emsal: `DailyReturnSlot` `[KANIT schema.prisma:~2516-2527]`. |
| 4 | **Streak sıralamasına ödül bağlanamaz** | `streak` **`ACTIVE_LEADERBOARDS`'a girmez** `[leaderboard.config.ts:3]` + gerekçe `mission.leaderboard.service.ts` başlığında. Emsal: TME'nin kendi yorumu. |
| 5 | **Misafir ödül alamaz** | T1: günlük P1X dalında sessiz `isGuest` guard. T2: tahtada `getExcludedRewardUserIds` (bot ∪ misafir, **null semantiği korunur**). M3: mühürleme misafiri atlar. |
| 6 | **Bot sıra işgal edemez** | `withoutBots(..., sıra kaydırmalı)` — LFA emsali `[KANIT lfa-leaderboard-reward.worker.ts:~115-129]`. |
| 7 | **İşaret geri alınamaz VE tekrarlanamaz** | Anahtar `max(longestStreak)` + `@@unique([userId, day])`. İki kural, iki mekanizma. |
| 8 | **Seremoni istemci çıkarımıyla ateşlenemez** | `ceremonyShownAt` DB kolonu + `POST /ceremony-ack`. `@State lastMilestonePosted` **silinir**. İstemci merdiveni **bilmez**. |
| 9 | **Milestone yaklaşma bildirimi yok** | Bildirim disiplini §3.5: günde ≤1, **sayı asla**, kendine-referanslı, milestone'a **atıf yok**. |
| 10 | **Sahte tarih basılamaz** | `retro: true` kolonu + copy ayrımı (`Earned` vs `Recognized`). Backfill kazanma tarihi uyduramaz. |
| 11 | **Adlandırılmamış ödül vaat edilemez** | `rewardClass = 'SEALED'` + `regaliaCode = null`. Kart *"henüz adlandırılmadı"* der; boş bir vaat yazmaz. |
| 12 | **P1X satılamaz** | T3 sonrası günlük streak P1X'i `applyMutationTx`'ten geçer → `source:'GAMEPLAY'` → P1X-satılmaz invaryantı ve CI testi kapsamına girer `[KANIT economy.service.ts]`. |
| 13 | **LFA mekaniği donuk kalır** | Bu tasarımda `lfa.redis.ts` / combo / drop / tier / tap-zone'a **sıfır dokunuş**. Sıralama çiğ APS'dir (`scoreBN += 1n`, çarpan yok) `[KANIT lfa.redis.ts:~190-201]` — dokunulmaz. |
| 14 | **Yeni sanat harcaması yok** | 6 basamağın 6 rozeti de diskte: `StreakBadgeT1…T7.imageset` `[KANIT: ls, 7/7]`. Kart prosedürel. |
| 15 | **120Hz bütçesi** | THE ROAD kartı statik; tek animasyon **mevcut** `AchievementCelebrationHost`. `repeatForever` yok → `feedback_animation_lifecycle` konusu doğmaz. |

---

## §9 ÖLÇÜM

Skill'in üç-eşik modeli: her eşik **iki sayıdır**; ölçülen şey **aradaki mesafe**. Altın kural — *"seviyeler sandığından düşük, eşikler sandığından yüksek"* → her sayıyı **kendi aleyhine yuvarla** `[KANIT referans/13-esikler.md]`.

### 9.1 · Taban ölçüm (M0 — merdiven yazılmadan ÖNCE, salt-okunur)

```sql
-- Dağılım + misafir/bot kırılımı. Kalibrasyon buradan gelir.
SELECT u."isGuest",
       width_bucket(p."currentStreak", 0, 400, 20) AS cur_bucket,
       width_bucket(p."longestStreak", 0, 400, 20) AS lng_bucket,
       COUNT(*)
FROM "UserMissionProgress" p JOIN "User" u ON u.id = p."userId"
GROUP BY 1,2,3 ORDER BY 1,2;

-- E3 doğrulaması: misafirlere bugüne dek akan streak P1X'i
SELECT u."isGuest", COUNT(*), SUM(mc."p1xBalance")
FROM "User" u
JOIN "UserMissionProgress" p ON p."userId" = u.id
JOIN "MemoryCore" mc ON mc."userId" = u.id
GROUP BY 1;
```

**Kural:** gün-7'ye ulaşan **gerçek** (misafir/bot değil) oyuncu oranı bilinmeden merdiven ship edilmez. Bugünkü `currentStreak` dağılımı auth-gateway yüzünden **"varlık"ı** ölçüyor, "eylemi" değil — bu yüzden K1 kararından sonra taban **yeniden alınır** ve iki ölçüm arasında **21 gün beklenir**.

### 9.2 · Olay sözlüğü

| Olay | Alanlar | Nereden |
|---|---|---|
| `streak.milestone.sealed` | userId, day, retro, currentStreak, longestStreak | M3 mühürleme |
| `streak.milestone.ceremony_shown` | userId, day, latencyFromSealMs | `/ceremony-ack` |
| `streak.broken` | userId, brokenFrom, longestStreak | T9 |
| `streak.break_card.shown` / `.dismissed` | userId, dismissMethod (backdrop/swipe/button) | T10 |
| `streak.road_card.viewed` | userId, currentStreak, nextRungDistance | M7 |
| `streak.board.viewed` | userId, ownRank, ownCurrentStreak | İ5 |
| `streak.daily_reward.granted` | userId, streak, p1x, mutationId | T3 (bugün log var, mutationId yok) |

### 9.3 · Sinyal eşikleri — ne olursa ne yapılır

| Sinyal | Eşik | Karar |
|---|---|---|
| **Gün-7 mühür oranı** (K1 sonrası tabana göre, gerçek oyuncu) | **artış yok** | Merdiven görünürlük sorunu değil, **ödül sınıfı** sorunudur → §1.1 yeniden yargılanır (yine de currency değil; **karakter kanalı** öne çekilir) |
| | **≥ %15 bağıl artış** | Merdiven işini yapıyor; uzak basamaklar açılabilir |
| **Kırılma sonrası D+7 dönüş oranı** | kart öncesi/sonrası **fark yok** | Kart copy'si yeniden yazılır — **kurtarma yolu ASLA eklenmez** (§8/2) |
| | **≥ %10 artış** | Kırılma kartı DNA'sı diğer kayıp anlarına genişletilir |
| **Seremoni gecikmesi** (`sealed` → `ceremony_shown`) | **medyan > 24 saat** | Boru hattı bozuk (M5/M8 regresyonu) — pendingCeremony okunmuyor |
| **Retro mühür patlaması** | tek kullanıcıda **> 3 seremoni** | Backfill `ceremonyShownAt` yazmamış → **acil onarım** |
| **Misafir mühür sayısı** | **> 0** | T1/M3 guard'ı delinmiş → **BLOKER**, flag kapatılır |
| **Tahtada bot/misafir satırı** | **> 0** | T2 delinmiş → **BLOKER** |
| **Gün-1 → gün-7 hayatta kalma** (K1 kapı değişimi sonrası) | **> %40 düşüş** | Kapı fazla daraldı (örn. tek eylem tipi) → nitelikli eylem listesi genişletilir, kapı **geri alınmaz** |
| **`p1x` günlük grant toplamı** (T3 sonrası audit) | K1 sonrası **düşüş büyüklüğü** | Bu, "presence" musluğunun gerçek boyutunun tek dürüst ölçüsüdür — kayda geçer |

### 9.4 · Üç eşik — merdivenin kapatması gereken boşluk

| Eşik | Mevcut seviye | Gereken seviye | Merdivenin hamlesi |
|---|---|---|---|
| **ARZU** *"buna değer mi?"* | Düşük — gün 7'de görünür hiçbir şey olmuyor; rozet **sessizce** değişiyor | Bir günlük çabanın bedelini karşılayacak kadar | **Seviyeyi yükselt:** sessiz geçişi seremoniye çevir. **Eşiği düşür:** merdiveni gün 1'den göster, mesafeyi yaz |
| **KESİNLİK** *"gerçekten olacak mı?"* | **Negatif** — beş çelişkili merdiven + dört yanlış tutorial iddiası oyuncuyu yanıltıyor (§0.4, §0.10) | Tek, tutarlı, her yüzeyde aynı | **T4-T6, T8, M9:** tek kanonik merdiven. *Skill'in "üçüncü hata"sı: metnin kendi hatalarıyla seviyeleri kazara DÜŞÜRMESİ — bugün tam olarak bu oluyor* |
| **GÜVEN** *"satana güveniyor muyum?"* | Kırılgan — "satın alınamaz" denen sayfada satın alınabilir `signalLevel` duruyor (§0.2) | Vaat = teslim | **M9 ayrıştırma** + `en:1123`'ün zaten doğru olan cümlesini merdivene taşımak + `SEALED` etiketiyle **adlandırılmamış ödülü vaat etmemek** |

---

## §10 THE READER'IN KARARINA KALAN

Üç madde. Hepsi bekliyor; hiçbiri kod değil.

### 1 · KAPI — "günde herhangi bir action" hangisi?

Senin 2026-05-05 spec'in kodda iki yerde yazılı: *"lfa or cryptomarket or daily challenge or terminal — daily ANY action streaks accumulate 1 per day."*
**Bugünkü gerçekleme bunu "her HTTP isteği" diye okuyor** — uygulamayı açmak, arka planda token yenilemek, bildirime dokunmak: hepsi streak veriyor ve günlük P1X ödüyor.

- **(a) Böyle kalsın** — streak "geldin mi" ölçer. Bu durumda merdiven de "geldin mi"yi ödüllendirir ve *"her basamak, geldiğin bir gündür"* cümlesi teknik olarak doğru ama **zayıf** olur.
- **(b) Spec'in saydığı dört eyleme daralsın** *(önerim)* — Omegatsu tamamlama (zaten var) + manuel pozisyon kapatma + daily challenge tamamlama + market emri. Bu senin kendi cümlenin **birebir** okunuşudur. Maliyet **L** ve **canlı kullanıcıları etkiler**: bugün "açarak" seri biriktiren herkes ilk nitelikli-eylemsiz günde kırılır — bu yüzden **kırılma kartı önce iner**, kapı sonra, ve kartta tek seferlik "kural değişti" satırı görünür.
- **(c) Yalnız LFA** — **RET öneriyorum:** market-only oyuncuyu ve anti-cheat flag'li oyuncuyu satın alınamaz eksenden **kalıcı olarak atar** (sessiz ban).

**Bu karar her şeyin köküdür.** Cevap gelmeden tek satır streak copy'si yazılmaz — yoksa yanlış gerçeği mühürleriz.

### 2 · MERDİVEN PARA VERMEYECEK — onaylıyor musun?

Önerim: **hayır, hiçbir basamak Gold/P1X/item vermez.** Üç sayı:
- Streak **zaten** her gün `gün × 1.000 P1X` ödüyor, tavansız — gün 30'da **30.000/gün**. Merdivenin ikinci kez ödemesi ya gürültü ya da günlük musluğu anlamsızlaştırma olur.
- 300 Gold ≈ **$0,30**. Ultimate **günde 333.333 Gold** basıyor. Bir merdivene fiyat etiketi takmak, satın alınamaz eksene fiyat takmaktır.
- Merdiven bunun yerine **işaret + tarihli kayıt + tahtada duruş** öder — üçü de bugün kodda var, üçü de satın alınamaz, üçünün de sanat maliyeti **sıfır**.

**Eğer "hayır, bir şey verilsin" dersen**, tek kanon-temiz seçenek P1X'tir (`source:'GAMEPLAY'`) — ama o zaman T1 (misafir kapısı) ve T2 (bot filtresi) **açılıştan önce zorunlu hale gelir** ve merdiven bir farm hedefine dönüşür.

### 3 · DOKTRİN ARZI — parçalar drop havuzundan çıkarılsın mı?

Direktifin *"karakterler drop değil, etkinlik başarısı ve rank ödülü"* diyor. Bugün gerçek bunun tersi: doktrin parçaları **hem** rastgele drop havuzunda **hem** rastgele rank ödülünde `[KANIT lfa.drop.ts + lfa-leaderboard-reward.worker.ts: ikisi de "tüm non-consumable item'lardan rastgele" çekiyor]`.

Çıkarmanın **sayılmayan bedeli var:**
- Mevcut sahiplerin pazar fiyatı yükselir (arz kesilir).
- Vendor stoku `STOCK_QTY = 3` ve **yeniden-stok cron'u YOK** — üç satıştan sonra hat sessizce kapanıyor. **Havuz kesilmeden önce cron onarılmalı**, yoksa parça **hiçbir yoldan** alınamaz hale gelir.
- Bir hat 335.000 Gold; üç hat 1.005.000 — bu oyunun **en büyük Gold sink'i**. Kesim onu doğrudan etkiler.

**Önerim:** evet, çıkarılsın — **ama aynı turda restock cron'u insin** ve rank ödülü **belirli** bir parçaya bağlansın (rastgele değil). Bu, direktifi harfiyen yerine getirirken tek büyük Gold sink'ini de ayakta tutar.

---

### Bu dokümanın kendi korkuluğu

Bu tasarımda **hiçbir sayı uydurulmadı**: 7/30/90/365/730/1280 senin 2026-05-05 spec'inden, `StreakBadge.forStreak` kodundan ve diskteki yedi sanat varlığından **aynı anda** doğrulandı. Kaynağı olmayan tek bir basamak (gün 3 gibi) **bilerek eklenmedi** — eklemek, bu dokümanın §8'de yasakladığı şeyin ta kendisi olurdu.