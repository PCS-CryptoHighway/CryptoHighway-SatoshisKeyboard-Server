# UZLAŞTIRILMIŞ YÜRÜTME PLANI — 2026-08-11

> **Etiket sözleşmesi.** `[KANIT]` = bu oturumda kodda/git'te birebir doğrulandı · `[KANIT-R1…R6]` = ilgili hasım denetim raporunun doğruladığı, bu turda çürütülmeyen olgu · `[HİPOTEZ+TEST]` = kapanış testi yazılı · `[ARAŞTIRILMADI]` = dayanak yok, iş üretmez.
> **Boyut:** XS ≤3 satır · S tek dosya/≤30 dk · M çok dosya veya davranış · L yeni sistem / cihaz oturumu / >2 sa.
> **İşaret:** Ⓤ = The Reader kararı bekler · ⚠ = demir kural teması var · ⏰ = süreli.

---

## §1 UZLAŞTIRMA ÖZETİ — çelişki / mükerrer / eksik, sayılarla

### 1.1 Girdi hacmi

| Rapor | Kapsam | Nihai kalem | Düşen | Eklenen |
|---|---|---|---|---|
| R1 | Chrome uzlaştırma (§0 6 dalga + navigatör grubu) | 40 (F-01…F-40) | 5 | 9 |
| R2 | Anlatım uzlaştırma (§2b-d + ekonomi grubu) | ~45 (FAZ 0-5) | 9 | 7 |
| R3 | Zincir uzlaştırma (13 kopma + para hattı) | ~50 (FAZ 0-6) | 7 | 5 |
| R4 | Dil cephesi | ~110 (KAPI 0 → YAPISAL) | 14 | 13 |
| R5 | 120FPS cephesi | 30 (BLOK A-D + backlog) | 8 | 6 (+5 ihlal) |
| R6 | İlk oturum cephesi | 21 (İ-1…İ-21) | 12 | 8 |
| **Toplam** | | **~296 ham kalem** | **55** | **48** |

### 1.2 ÇAKIŞMA SÜPÜRMESİ — 38 grup tekilleştirildi

Aynı `dosya:satır`a ≥2 rapordan dokunan **38 çakışma grubu** bulundu. Beşi üç ya da daha çok rapordan:

| Çakışma | Raporlar | Tekilleştirme hükmü |
|---|---|---|
| `AppDelegate.swift:109,111` (A-40 gömülü Türkçe) | R1 F-01 · R3 FAZ2 · R4 P0 | Tek kalem; R4'ün anahtar adları (`notif.fallback.title/body`) kullanılır |
| `Text(String)` sınıfı — `OrderHubView:651/665/672/733-748` · `DojoReturnCardHost:98,105,124,141` · `DailyReturnSceneHost:292,490` · `ReaderLoadingView:74` | R1 F-27 · R3 FAZ4 B-01/B-02 · R4 KAPI 1 | **Tek yapısal kalem** (§7/Y1). Her metin kaleminin ön koşulu |
| `tr.lproj` 58 mükerrer + 40 çelişen anahtar (G37) | R2 FAZ0.1 · R3 FAZ4 · R4 P0 | Tek kalem + CI `uniq -d` kapısı |
| `NewTerminalView.swift:113` (G21 köken satırı) | R2 FAZ2 · R3 FAZ1 · R6 İ-15 | **Hüküm çelişkisi** — aşağıda Ç-2 |
| `LFAPlayView.swift` (1876 satır) — 14 kalem | R2 · R4 · R5 · R6 | **Tek dosya sözleşmesi** — aşağıda 1.4 |

Kalan 33 çakışma grubu (özet): `HeaderView:66` · `:68-70` · `:100` · `:494` · `TopNavigatorBar:80` · `:123` · `:225-231` · `AppDelegate:118-123` · `PushDeepLinkHost:39-40` · `SideMenuView:117-133` · `:164/:170-193` · `MainTabView:313` · `UserViewModel:446,473` · `DailyReturnReminderScheduler:80-83` · `GlobalLoadingOverlayHost:17` · `CreateStoreItem:47/:91` · `TerminalCaravanView:404-407` · `LFAPlayView:1069/1114/1192` · `CryptoView:211` ⊕ `LongShortSheet:371-387` · `LFALaserView:91,96,194` · `LFATutorialView:88` ⊕ `tr:964` · `Inventory` boş durumlar · `QuantumForgeView` ailesi · `LFAOmegatsuResultHost:109-160` · `CoachmarkEngine:166-197` · `CelebrationExclusion:86` · `MainTabView:947-995` · `CaravanSection:431,436` · `:766` · `GraphicsSettingsView` lokalizasyonu · `Settings.swift` S1-S4 · `ErrorMapper` S13 · `NotificationsSettingsView:417`.

**Sonuç: ~296 ham kalem → 38 grup tekilleştirildikten sonra ~247 tekil kalem.**

### 1.3 ALTI GERÇEK HÜKÜM ÇELİŞKİSİ (aynı satıra zıt karar) — hepsi bu turda kapatıldı

**Ç-1 · `MainTabView.swift:313` (A-19, rozetli LFA sekmesinin ilk tapı Activity'ye).**
R1 F-38: *"Reader Ⓤ"*. R3: *"rozet kalır, ilk tap LFA kalır, çift-tık → Activity korunur; plan/demir kural > skill A-19."*
**HÜKÜM: R3 kazanır — kalem REDDEDİLDİ-by-design, Reader'a SORULMAZ.** Gerekçe: memory'nin geri-alınmışlar listesi *"Activity-tab transform"*ı adıyla yasaklıyor (`f317a38` reverti). R1 bu kalemi karar kuyruğuna koyarak **demir kuralın kendisini ihlal ediyor** — geri alınmış yaklaşım bir daha önerilmez, tekrar sorulmaz da.

**Ç-2 · `NewTerminalView.swift:113` (G21 köken satırı).**
R2: koşulsuz iner (Ç6 koşulu düştü). R3: koşulsuz, FAZ 1. R6 İ-15: **koşullu** (`wallet.gold > 0` VE vendor ilanı ayakta), risk YÜKSEK, aksi hâlde misafiri çıkmaza yollar.
**HÜKÜM: satır iner, ama `wallet.gold`'a DEĞİL — prod sorgusuna (FAZ0.5/A-1) kapılanır.** Gerekçe: cümle *"What the dōjō dropped, the market prices."* bir **köken beyanıdır**, satın alma daveti değil; sıfır Gold'lu misafir için de doğrudur. Yalan olacağı tek koşul **pazarın hiç olmaması**dır — onu `MarketDeployment WHERE userId='system_caravan_trader'` sorgusu söyler. R6'nın misafir bulgusu (`guest.service.ts:78` · `reward.service.ts:276-286` · `early-user-reward.service.ts:65-68`) `[KANIT-R6]` doğru ve **CTA'lı kalemlere** (#15/#17, E17 sınıfı) uygulanır — köken cümlesine değil.

**Ç-3 · `CoachmarkEngine.swift:166-197` — tur kaç adım?**
Skill #13: 2 adım. R3: Adım 7 (kapsam kararı) `dac9f59` ile **indi** `[KANIT]`; kalan yalnız 5→2 kararı, Ⓤ. R6 İ-1: **1 adım** — çünkü (a) buton adları BUGÜN ekranda `[KANIT: LFAPlayView.swift:1068 "TAP" · :1114 "ULTI" · :1192 canOmegatsu ? "OMEG" : "ONE"` — bu oturumda birebir doğrulandı`]`, yani "üç isimsiz buton" dayanağı çürük; (b) önerilen 2. adım (el kitabı kapısı) **ölü butondur** — spotlight deliği yalnız görsel (`CoachmarkEngine:580 blendMode(.destinationOut)`), dim katmanı tam ekran tap yakalıyor (`:586`).
**HÜKÜM: savunulabilir sayı 1'dir (`lfa.game`). Karar The Reader'ın (tek-değişken kuralı).** #10/#11/#12 metin yazımları bu karara bağlı — 1 adımda İPTAL, içerik G14 alt-etiketleri + `showUltimateHint`/`showOmegatsuHint` + el kitabına gider.

**Ç-4 · `CaravanSection.swift:766` — plan §4.5 hükmü #2.**
Plan: *"Provisions for the road ahead." kazanır*. Kodda inen: *"Monthly plans. What they deliver is listed before you pay."* R2: plan hükmü sessizce düşürülmüş, ya iptal edilsin ya borç yazılsın. R3 E4b: 🟡45 kazanır, plan hükmü RET.
**HÜKÜM: 🟡45 kazanır; plan hükmü #2 KAYDA GEÇEREK İPTAL. İŞ YOK — kod zaten kazanan cümleyi taşıyor.** Gerekçe: "Provisions" bulanık ve ölçülemez; kazanan cümle teslim vaadini ödeme öncesine bağlıyor (Aşama-5 dili). Bu bir borç değil, kayıt işidir.

**Ç-5 · Çekmece/mağaza dili — TR mi EN-kanonik mi?**
R4 D1/D2/D3: `SideMenuView.swift:799/:702/:919`'un TR'ye çevrilmesi **geri alınmış kararı geri getirir** (`da8c527`, 2026-08-10, gerekçesi `:915-918`'de yazılı). R1 F-18/F-20 aynı dosyaya EN+TR anahtar çifti yazıyor (A-13 `"2/5 KUŞANILDI"`, A-15/A-16 a11y cümleleri).
**HÜKÜM: ikisi de kısmen haklı, ayrım netleşir.** (a) **a11y etiketleri her zaman oyuncunun dilinde** — F-18 (A-15/A-16) EN+TR yazılır, `da8c527` görsel çekmece başlıklarını kapsıyor, ses katmanını değil. (b) **Görünen çekmece dizeleri** (`:799` satır başlıkları, `:702` kategori başlıkları, `:74` `WORN/KUŞANILDI` kesiri) tek bir Reader kararına bağlanır (§8/K3). Karar gelene kadar dokunulmaz.

**Ç-6 · Cihaz karnesi: kapı mı, kuyruk mu?**
R1 F-33: sıranın 33. kalemi, F-07…F-32'den sonra. R3 E3: **FAZ 0 kapısı** — *"cihaz karnesi ⇒ yeni chrome dokunuşu yok."*
**HÜKÜM: ikiye bölünür — TABAN ölçümü kapıdır, KARNE kuyruktur.** Tam gerekçe §6'da.

### 1.4 EN BÜYÜK ÇAKIŞMA: `LFAPlayView.swift` — beş rapor, 14 kalem, tek dosya

| Kalem | Satır | Rapor | Sınıf |
|---|---|---|---|
| Koç havuzlarında karışık dil | `:112-152, :174` (11 TR dizesi) | R4 A1 | dil / Ⓤ |
| `lfa.mantra.base` ikinci varyantı | `:418, :422` | R4 A4 | dil |
| Ulti/Omeg kapsül metinleri | `:1155, :1234` | R6 İ-6 | dil |
| G14 kalıcı alt-etiketler | `:1068 / :1114 / :1192` | R2 FAZ3 · R6 İ-18 | anlatım |
| G23 "No prices here" kapsülü | `:396` | R2 FAZ3 | anlatım / Ⓤ |
| Dōjō retry bütçesi | `:226-235` | R6 İ-3 | akış |
| İlk `canUltimate` üçlü çakışma | `:734-735` | R6 İ-10 | akış |
| Gövde-içi iki `Timer.publish` | `:647, :665` | R5 A3 | perf |
| `coachTapCounter`/`apsTaps` ref-box | `:102, :189, :1330, :1514-1519` | R5 A4 | perf |
| 5 zincirli shadow → 4 offset Text | `:983-986` | R5 A5 | perf |
| `coachmarkAnchor` → `onGeometryChange` | `:472, :484` | R5 A9 | perf |
| Tap-zone `coachmarkAnchor`'ları | `:1092, :1158, :1237` | R5 B6 | ⚠ perf |
| `pumpScale` 3-tur bounce | `:1307-1316` | R5 B5 | perf |
| Dosyanın struct'lara bölünmesi (~150 satır) | tüm dosya | R5 A10 | L refactor |

**Tek dosya sözleşmesi (bağlayıcı):**
1. **A10 (dosya bölme) EN SONA.** Her metin/akış kalemi diff'i A10'dan önce iner; A10 önce inerse yukarıdaki 13 kalemin `Edit` eşleşmeleri toptan kırılır.
2. **B6 İ-1'e bağımlı ve İ-1'den sonra SINIFI DÜŞER.** Tur 1 adıma inerse `lfa.tap`/`lfa.ulti`/`lfa.omeg` anchor'larının tüketicisi kalmaz → B6 "koşullu montaj (ORTA risk)" olmaktan çıkıp **ölü kod silme (SIFIR risk)** olur. Bu, iki cephenin birbirini ucuzlattığı **tek sinerjidir** ve hiçbir rapor görmedi.
3. **İ-18 (G14) ⇒ İ-1.** Etiketler inmeden tur kısaltılmaz.
4. Perf kalemleri (A3/A4/A5/A9) piksel-farksızdır ve metin kalemleriyle **aynı build'de ama ayrı commit'te** iner; her biri tek başına revert edilebilir.

### 1.5 STALE SINIFI — raporların göremediği 23 kalem ZATEN İNMİŞ

Altı raporun beşi, 2026-08-10 akşamı ve 11'i sabahı inen commit'leri okumadı. `[KANIT: git log]`

| Commit | Ne kapandı | Etkilenen rapor kalemleri |
|---|---|---|
| `ff522a8` (iOS) | Vitrin yalanları: `PurchaseScreen:580/612/646/681` + 3 `grindSkipLine` + 2 rozet + `CaravanSection:431,436` + `VIPStatusView:386/399/402` + `HighwayPassView:730` + hata başlığı + teslim töreni | Satış grubu 🔴1-12, 🟡13-14 |
| `ca0ede9` (iOS) | `SubscriptionCompareStrip` — olmayan LFA buff satırı söküldü + 2. ay gerçeği + "Paragon+" düzeltmesi | 🟡15,16,17,18,19 |
| `7a12b61` (iOS) | **Sıralama satılmıyor** — VIP cümlesi kanıtla güçlendirildi | 🔴6'nın gerekçesi ters döndü |
| `161c885` (iOS) | `Onboarding.swift:326` yaldız kanonu | Skill #1 · **Katalog §5/S2 KAPANDI** |
| `4c1bc6b` · `e4370b7` (iOS) + `7ef1d68` · `423b2c0` (BE) | Disclaimer başlığı + abonelik maddesi + Binance ticari markası | Giriş grubu A1, A2, #5 |
| `9d861e7` · `2900b18` · `dadb114` · `b7bd5ce`+`2243d08` (BE) | T0-5 ITEM FK · T0-7 seed hattı · T0-8 kayıt kapısı · T0-4 kalkan | **Plan §5 madde 1 + madde 4** |
| `LiveEventDetailView.swift:351-364` `[KANIT: bu oturumda okundu]` | T0-6 Event Pack kimliği — `transaction.productID` gönderiliyor | Plan §5 madde 1 |
| `e385c57` (BE) | Sezon bitince ödenmiş şeridin ödülü yanmıyor | **Katalog Kova-1/#1 backend yarısı** |

**Sayı: 23 rapor kalemi artık ölü.** R2 bunların ikisini (A1/A2), R3 üçünü (T0-5/7 + kalkan) yakaladı; kalan 18'ini kimse görmedi.

### 1.6 EKSİK SINIFI — altı raporun hiçbirinde olmayan 8 kalem

| # | Kalem | Kaynak | Neden ağır |
|---|---|---|---|
| X-1 | `avatar.service.ts:19` allowlist'te sahiplik filtresi yok + `User.avatarUrl` sunucu doğrulaması yok | Katalog Kova-1/#10 | **Canlı UGC istismar yüzeyi** — istemci istediği URL'i yazabiliyor |
| X-2 | Katalog Kova-1/#3 — abonelik grant'ından `equipment`/`masters` tip-seviyesi sökümü | Katalog | Yeni olguyla **yeniden çerçevelenmeli** (§8/K1) |
| X-3 | Katalog Kova-1/#4 — Ultimate $44.99 kararı | Katalog §2.2 / §5 S1 | Submission kapısı |
| X-4 | Katalog Kova-1/#5 — `mission.progress.service.ts:330-340` + `vip.service.ts:33-44` | Katalog | T0-3'ün kök nedeni |
| X-5 | Katalog Kova-1/#6 — Gold merdiveni orta basamağı (§0/D3) | Katalog | Ölü SKU, negatif değer |
| X-6 | Katalog Kova-1/#11 — ASC user-task'ları (T0-1/T0-2) + `activate-t0-packs.ts` | Plan §5/6 | **Gelirin kendisi**, Reader-only, sıfır dev maliyeti |
| X-7 | `getSeasonHome:185` arşiv görünürlüğü — 🟡7/🟡26/🟡37'nin ship koşulu | Skill satış grubu | Cümle Sezon 2'nin ilk günü yalana döner |
| X-8 | Misafir ilk-oturumunun uçtan uca numunesi | R6 E-A (açık bıraktı) | İ-15 ve CTA'lı her kalem buna bağlı |

### 1.7 En büyük tek olgu düzeltmesi: **sıralama satılmıyor**

`[KANIT — bu oturumda dört dosyada birebir doğrulandı]`
- `lfa.redis.ts:190-200` + `scoreBN += 1n` — Omegatsu fazındaki **çiğ tap sayısı**; combo/damage çarpanı yok.
- `lfa.socket.ts:133-137` — `bestScore = finalState.score` (çiğ tap), `mr = peak_aps`.
- `lfa.service.ts:322-337` — combo, Ultimate'ta `consumed_combo × 1 P1X` olarak **P1X'e** döner.
- `lfa.waterfall.ts:43-45` — `applyComboBonus(base) = base × combo × 0.0001 + base` → combo **drop oranını** büyütür.

**Bunun uzlaştırmaya üç etkisi var:**
1. Kataloğun §2.2'deki *"4 master lvl10 sıralama ve drop oranı satıyor"* önermesinin **yarısı çürüdü**. Sıralama satılmıyor; **drop oranı ve P1X kazanma hızı** satılıyor.
2. Skill 🔴6 (`VIPStatusView:386`) artık bir yalan düzeltmesi değil — cümle zaten doğruydu ve `7a12b61` onu kanıtla güçlendirdi.
3. **Ultimate kararı (S1) yeniden çerçevelenmeli** — §8/K1.

---

## §2 PLANIN §5'İ — GÜNCELLENMİŞ YÜRÜTME SIRASI

### 2.1 Eski 12 maddenin akıbeti

| Eski # | Madde | Akıbet | Gerekçe |
|---|---|---|---|
| 1 | T0-8 + T0-5 + T0-6 + T0-7 | **DÜŞTÜ** | Dördü de indi `[KANIT: dadb114, 9d861e7, LiveEventDetailView:351-364, 2900b18]` |
| 2 | BUILD 232 paketi (sinyal + anlatım + chrome 0-1) | **KISMEN DÜŞTÜ → artıkları yeni #4** | Chrome D0-D1, K4 primer, boş durum kuyruğu, P1X kuyruğu indi. Artık: A-7/A-11/A-14/A-17 (rollup + yaprak) + 10 boş durumun kalanı |
| 3 | Chrome Dalga 2-3 | **DÜŞTÜ → deltaları yeni #5** | `f367dfe` indi; skill A-1…A-22 deltaları kaldı |
| 4 | T0-4 kalkan | **DÜŞTÜ** | `b7bd5ce` + `2243d08`; kalkanın **kör noktası** SONRAKİ'ye |
| 5 | T0-3 çift abonelik | **YER DEĞİŞTİRDİ → yeni #1'in içine** | Prod sorgusunun (A-2) tek çıktısıyla kapanıyor |
| 6 | T0-1 + T0-2 ASC | **YUKARI TAŞINDI → yeni #2** | Gelirin kendisi, Reader-only, dev maliyeti sıfır, paralel yürür |
| 7 | Chrome D4-5-6 + anlatım adım 7 | **KISMEN DÜŞTÜ → kalanı yeni #6** | D4 `755d354`, D6+adım7 `dac9f59`, D5 **sim yarısı** `386d73d` indi. Kalan: **cihaz yarısı + hiç yapılmamış Terminal karnesi** |
| 8 | Bug-avı turu 1 | **KISMEN DÜŞTÜ → yeni #12** | `33a8a74` + `ac5693d` dalga A/B indi |
| 9 | Recla-skill copy uygulaması | **DÖNÜŞTÜ → yeni #3/#5/#7/#8'in kendisi** | Dört gruplar-arası bulgunun üçü indi; kalan bu belgenin kovaları |
| 10 | Misafir giriş S1-S2 | **DÜŞTÜ → yerine yeni #13** | S1-S10 landed, GUEST %100 canlı; yerine **misafir ilk-oturum numunesi** |
| 11 | Fable vitrin onayları | **YERİNDE, kuyrukta** | yeni #14 |
| 12 | GZE protokolü | **YERİNDE, paralel** | yeni #15 |

### 2.2 YENİ §5 — 15 madde

```
 0.  ÖLÇÜ VE GERÇEK (hepsi paralel, hiçbiri diğerini beklemez)
     0a. PROD SORGUSU — tek SSH oturumu, ~15 dk         [T0-3 + 6 kalemin kapısı]
     0b. install_id → AnalyticsManager                   [XS; olmadan hiçbir tur oran üretmez]
     0c. 120FPS TABAN ÖLÇÜMÜ — iPhone Air/Release/HUD    [önce-okuma; §6]
     0d. .storekit ×2 fiyat senkronu                     [her QA bugün yanlış fiyat okuyor]

 1.  ŞİMDİ — submission engelleyici · yalan · CANLI HATA       (§3 tablosu)
 2.  ASC USER-TASK — T0-1 + T0-2 → activate-t0-packs.ts        [Reader; paralel]
 3.  DİL ALTYAPISI — Text(String) sınıfı + 58 mükerrer + CI kapısı   [40+ kalemin ÖN KOŞULU]
 4.  BUILD 232 ARTIKLARI — sinyal ağı yaprakları + boş durum kuyruğu
 5.  CHROME DELTALARI — navigatör grubu A-1…A-22'nin inmemiş yarısı
 6.  ZİNCİR HALKALARI — H1→H2 (oda cümlesi · Barbell/klavye · köken satırı)
                        + H5 dönüş (parkur sürekliliği · teslim saati · deeplink)
 7.  İLK OTURUM TÖRENLERİ — iki tören kurtarılır + FOUNDER teslim yüzeyi
 8.  PARA VİTRİNİNİN KALANI — 🟡20-52 + Ⓤ53-59 + Gold merdiveni
 9.  ANLATIM/EKONOMİ METİNLERİ — L3 kapsülleri, forge/envanter/vendor
10.  120FPS BLOK A → KAPI 1 → BLOK B → KAPI 2                  (§6)
11.  DALGA 5 CİHAZ KARNESİ + TERMINAL KARNESİ + TabBarItem terfisi
12.  BUG-AVI turu 1 kalanı (veri bütünlük) + kalkanın kör noktası
13.  MİSAFİR İLK-OTURUM NUMUNESİ → sonra misafir CTA kalemleri
14.  Fable vitrin onayları + Giriş Zinciri + LFA çerçevesi
15.  GZE protokolü — paralel
```

**Neyin DÜŞTÜĞÜ:** eski 1, 3, 4, 10 tamamen; 2, 7, 8, 9 kısmen.
**Neyin GİRDİĞİ:** 0c (120FPS taban), 0d (storekit), 3 (dil altyapısı — planda hiç yoktu), 6 (zincir halkaları — plan sinyal ve isimlendirmeyi kapsıyordu, halkaları değil), 7 (ilk oturum törenleri), 8 (para vitrini — katalog planın dışındaydı), 13 (misafir numunesi).
**Neyin YER DEĞİŞTİRDİĞİ:** ASC user-task'ları 6 → 2 (yukarı); T0-3 5 → 0a (prod sorgusunun içine); cihaz karnesi 7 → 11 (aşağı) ama **taban ölçümü** 0c'ye (yukarı) — bölünerek.

**Bağımlılık kilitleri (ihlal edilirse kalem ölü kod olarak iner):**
`0a ⇒ G4 · #15 · #17 · Inventory:456-461 · G21 · T0-3 · Ultimate kararı` ·
`0b ⇒ her ölçüm turu` · `0c ⇒ her chrome/hareket dokunuşu` ·
`3 ⇒ 4, 5, 6, 7, 8, 9'un HER metin kalemi` ·
`İ-18 (G14) ⇒ İ-1 (tur) ⇒ B6 (anchor silme)` ·
`E4 (CurrencyPrimerSheet) ⇒ #11, #37` · `FAZ0.4 boş-durum şablonu ⇒ 10 boş durum` ·
`İ-4 (disclaimer gate) ⇒ A-42 (toast gate)` · `A10 (dosya bölme) ⇐ LFAPlayView'un HER kalemi`.

---

## §3 ŞİMDİ — submission engelleyici · yalan · canlı hata

> Kapı kuralı: bu kovada **hiçbir kalem Reader kararı beklemez** (tek istisna işaretli). Kova kapanmadan §4 açılmaz.

| # | dosya:satır | iş | boyut | bağımlılık | kaynak |
|---|---|---|---|---|---|
| **N-01** | `src/features/app/disclaimer.config.ts:31` **ÖNCE**, sonra `DisclaimerViewModel.swift:109` (+`:136`), sonra `AppStoreSubmission/review-notes.md §5` | *"(P1X, Gold, virtual USD used in simulated trade pairs)"* → *"(P1X and Gold)"* / TR *"(P1X ve Gold)"*. **Backend ÖNCE deploy** — iOS fallback yalnız fetch düşerse okunur | S | — | R6 İ-11 + E-E · `[KANIT: iki dosyada da bugün mevcut]` |
| **N-02** | `Components/LFAGame/FocusChamberEnvironment.swift:483` | `guard EffectsSettings.ambientOn` → `guard AmbientGate.legacyLoopAllowed`; `stopAmbient()` aynen | XS | — | R5 A1/İ2 · `[KANIT: :483 tek kapı; emsal LFAPlayView:596]` — **listenin en yüksek değer/maliyet oranlı kalemi** |
| **N-03** | `CryptoHighway.storekit` + `CryptoHighwaySynced.storekit` | premium 4.99→**1.99**, pro 14.99→**8.99** | XS | — | Ⓤ56 / katalog §0-D1 · `[KANIT: .storekit:218 "4.99", :243 "14.99" bugün]` |
| **N-04** | `View/MainTabView.swift:739` | `-uiProbe lfa` → `.streak` (bugün `.lfa`, `showLfaTab=false` → hiç kayıtlı değil) | XS | — | R1 E-B · `[KANIT]` |
| **N-05** | `Components/MainTab/PushDeepLinkHost.swift:39-40` | `case "/lfa": … = .streak` + yeni `case "/activity": router.pushActivity()` | XS | — | A-20/A-38 · `[KANIT: :39-40 ölü rota]` |
| **N-06** | `AppDelegate.swift:109,111` | Sabit kodlu iki Türkçe cümle → `notif.fallback.title/body` (EN+TR) | XS | — | A-40 · R1 F-01 ⊕ R3 ⊕ R4 · `[KANIT]` |
| **N-07** | `ViewModel/UserViewModel.swift:446,473` | Hesap-silme reauth akışındaki gömülü Türkçe → `errors.auth.reauthFailed` / `.reauthWrongPassword` (EN+TR) | XS | — | S15 · R1 E-C ⊕ R4 P0 |
| **N-08** | `NewComponents/Activity/HeaderView.swift:100` | a11y etiketi `:66`'nın dürüst sözleşmesine hizalanır — göz "RECONNECTING", ses "0 online" diyemez | XS | — | A-2 · R1 E-2 ⊕ R3 E2 · `[KANIT: :66 dürüst, :100 koşulsuz]` |
| **N-09** | `HeaderView.swift:68-70` **+** `NewComponents/Common/TopNavigatorBar.swift:225-231` | `pushLeaderBoard` **her iki bardan** sökülür; gereksiz `dismissNavLoading()` de. İptal jesti onaya çevrilemez | S | — | A-3 · R1 F-09 ⊕ R3 E1 · `[KANIT: kodun kendi itirafı :225-230]` |
| **N-10** | `Components/Animations/CelebrationExclusion.swift:86` | `quietForAutoPresent`'a `&& !firstLaunchDisclaimerBlocking`; bayrak `DisclaimerModal` onAppear/onDisappear'da | S | — | R6 E-B — **canlı kusur, hiçbir rapor bulmamıştı** |
| **N-11** | `Routing/MainFlowRouter.swift:494-496` | `MaintenanceView`'a `onRetry:` (bugün nil → buton hiç çizilmiyor); emsal `AppCoordinator.swift:158` | XS | — | S17 |
| **N-12** | `View/.../UpdatePasswordView.swift:143-148` | Hata alert'indeki `router.pop()` silinir; ekranda kalınır, yalnız "Current Password" temizlenip odaklanır | S | — | S7 · R1 E-E |
| **N-13** | `View/Main/LiveEventDetailView.swift:288` | `pack.priceCurrency ?? "$"` → StoreKit `displayPrice` yoksa fiyat **hiç basılmaz** (`"BUY"` fallback) | XS | — | R6 İ-16 · `[KANIT: bugün hardcoded "$"]` |
| **N-14** | `Components/CryptoMarket/CustomRoundedTextField.swift:10` | Default `placeholder = "$118.000"` → `""` (tüm canlı çağrı yerleri zaten placeholder geçiyor → sıfır görsel değişim) | XS | — | R6 İ-17 |
| **N-15** | `src/features/user/avatar.service.ts:19` + `User.avatarUrl` yazımı | Allowlist'e **sahiplik filtresi** + sunucu tarafı URL doğrulaması | S | — | **Katalog Kova-1/#10 — altı raporun hiçbirinde yok** |
| **N-16** | `src/features/mission/mission.progress.service.ts:330-340` + `src/features/vip/vip.service.ts:33-44` | `syncPaidTier` aktif sub'lar üzerinde `max(tierLevel)`; `hasActiveSubscription` plan kimliğine kapılanır; ikisi de mutasyon-kanıtlı testle pinlenir | M | ⇐ N-19 | Katalog Kova-1/#5 · `[DOĞRULANMADI: 536a286 yarısını kapatmış olabilir — önce okunur]` |
| **N-17** | `Service/…/AnalyticsManager` | Kalıcı `install_id` + her `track`'e eklenir | XS | — | M-0 · **tüm ölçüm turlarının ön koşulu** |
| **N-18** | cihaz oturumu (iPhone Air · Release · `FpsDebug.on = true`) | **TABAN OKUMASI** — LFA Play · Terminal · Side Navigator açık, 60 sn × 3, min fps + hitch ms/s kaydı | S | — | §6 · plan `:871-872` · `[KANIT: FpsCounterOverlay.swift:14 on=false]` |
| **N-19** | prod SSH, tek oturum | `Item LIKE 'BUSHIDO_%'/'TEMPEST_%'/'TETSU_%'` · `MarketDeployment WHERE userId='system_caravan_trader' AND status IN ('OPEN','PARTIAL')` · `UserSubscription` grup-by (T0-3) · `OfferTemplate.active` · `Season.endsAt` + claim edilmemiş premium tier sayısı · `QUESTS/SEASON` env | S | — | Katalog Adım 0 ⊕ skill A-1…A-5 ⊕ R2 FAZ0.5 |
| **N-20** Ⓤ | ASC: T0-1 (Season Premium) + T0-2 (`starter_099`) → `ALLOW_ACTIVATE=1 npx ts-node scripts/activate-t0-packs.ts` | **The Reader'ın iki ASC adımı**; script hazır (`90d7fcb`) | — | — | Katalog Kova-1/#11 · plan eski §5/6 |
| **N-21** | `src/features/season/season.service.ts` `getSeasonHome:185` | Arşiv, aktif sezonun **yanında** da sunulur — yoksa 🟡7/🟡26/🟡37'nin ekrandaki cümlesi Sezon 2'nin ilk günü yalana döner | S | ⇐ N-19 (A-4) | X-7 · skill 🔴7 ship koşulu |

**Kova hükmü:** N-01…N-21 = **21 kalem, hiçbiri L**. Toplam tahmini yük: 14 XS/S + 3 M + 2 oturum + 1 Reader adımı.

---

## §4 BU BUILD

### 4.A — DİL ALTYAPISI (her metin kaleminin ön koşulu; TEK SEFER)

| # | dosya:satır | iş | boyut | bağımlılık | kaynak |
|---|---|---|---|---|---|
| **Y-01** | `OrderHubView.swift:651,665,672,733-748` · `DojoReturnCardHost.swift:98,105,124,141,242-257` · `DailyReturnSceneHost.swift:292,490` · `ReaderLoadingView.swift:74` | `Text(String)` → `String(format: NSLocalizedString(...))`. **Metinler aynen korunur** — yalnız teslim yolu açılır | M | — | A-50/A-51/A-27 · R1 E-D ⊕ R3 B-01/B-02 ⊕ R4 KAPI 1 |
| **Y-02** | `Localization/tr.lproj/Localizable.strings` | 58 mükerrer + 40 çelişen anahtar tekilleştirilir. **Kural: son yazılan kazanır** (`plutil -extract` ile kazanan seçilir, sonra teki bırakılır) | M | ⇐Y-01 | G37 · üç rapor · `[KANIT-R4: tr=58/40, en=1]` |
| **Y-03** | yeni `tools/i18n/strings_doctor.py` + `tools/i18n/missing.tsv` | C1 mükerrer=0 · C2 çelişen=0 (bloklayıcı) · C3 ölü=0 · C4 `Text("literal")` TR'de var · C5 EN↔TR küme eşit (uyarı) · **C6 aynı dizede TR diakritiği + EN kelime yasak** | L | ⇐Y-02 | R4 D11/A5/A1 |
| **Y-04** | yeni `.swiftlint.yml` — `no_raw_text_string` | İki muafiyet: veri taşıyan çağrılar `Text(verbatim:)` **zorunlu**; `LocalizedStringKey` sarma yalnız sabit sözlük dizelerinde; backend metni **asla** LSK'ye sarılmaz | M | ⇐Y-03 | R4 D13 |
| **Y-05** | `LFATutorialView.swift:88` + `tr.lproj:964`; `en:422`+`tr:421` **silinir** | Literal + anahtar **birlikte** yeniden yazılır (#10b metni); "instant" sözlükten çıkar | S | ⇐Y-02 | #10b (G8+G9 katlandı) · R2'nin `:964` düzeltmesi |
| **Y-06** | `View/Main/Game/LFAPlayView.swift:418,422` | **Yeni dize YAZILMAZ** — mevcut `lfa.mantra.base` `.line1/.line2` olarak ikiye bölünür | S | ⇐Y-02 | R4 A4/D9 · `[KANIT: en:902 / tr:898 mevcut, kod ikinci kez hardcoded]` |
| **Y-07** | `Service/…/ErrorMapper.swift` `backendErrorMap` + `:287-308` | `PRODUCT_NOT_DELIVERABLE` + `case 410` → nötr varsayılan (bugün dördü "An error occurred") | S | ⇐Y-02 | S13 |
| **Y-08** | `ViewModel/Notifications/NotificationsDevicesViewModel.swift:79` + `Components/Settings/NotificationsSettingsView.swift:417` | `Locale.current.identifier` → `app_language` → `tr-TR`/`en-US` normalize | S | — | R4 A11 · region=TR + dil=EN telefonda push yanlış dilde |
| **Y-09** | `Service/Core/APIClient.swift:165` **⊕** `src/middleware/resolveLocale.ts` (yeni) **⊕** `template.service.ts:207-222` | `Accept-Language` başlığı + backend'de okuyucu + şablon eşleşmesine prefix turu (`tr-DE`→TR, `en-TR`→EN, `de-DE`→EN). **Üçü AYNI PR** | M | — | R4 P0/A12 |
| **Y-10** | `src/seed/notification-template.seed.ts:27,35,43,52,166,174,208,228,261,301,333` | 11 blok diakritiksiz TR düzeltilir (`:192` listeden çıkar — orada diakritik var) | S | — | A-36 · R4 ölçümü |

### 4.B — CHROME DELTALARI (navigatör grubunun inmemiş yarısı)

| # | dosya:satır | iş | boyut | bağımlılık | kaynak |
|---|---|---|---|---|---|
| C-01 | `HeaderView.swift:74-86` | `liveSegment` sabit genişlikli yuvaya; **emsal `TopNavigatorBar.swift:165-168` birebir kopyalanır** (icat değil kopya) | S | — | plan `:195-198` · R1 F-07/E-I |
| C-02 | `HeaderView.swift:66` | Üçüncü durum `isSocketConnected && online == 0` → `"LINKING"` | XS | ⇐C-01 | A-1 · `[KANIT: :66 bugün iki durumlu]` |
| C-03 | `TopNavigatorBar.swift:123` | Koşul `isSocketConnected && online > 0 ? "\(online)" : "—"`. **R3 haklı: yarısı indi; R1 haklı: kalan delta bu** | XS | C-02 ile aynı semantik | A-6 · `[KANIT: bugün yalnız isSocketConnected]` |
| C-04 | `TopNavigatorBar.swift:80` | `"LIVE"` düşer (`SyncPulseDot :75`'in tekrarı); 9pt'de üç iddia okunmaz | XS | — | A-5 · `[KANIT: :80 üç iddia]` |
| C-05 | `HeaderView.swift:95-99` çevresi | Sağ kenara statik `chevron.down` (overlay — layout kaymaz) | XS | ⇐N-09 | A-4 |
| C-06 | `HeaderView.swift:479-494` | `case "PRO": return (.deep, nil)`; `"CRYPTO MARKET"` dalı mühürlenerek kalır | XS | — | A-21 · R1 F-13 ⊕ R3 |
| C-07 | `Components/MainTab/SideMenuView.swift:117-133` **+ `:423-442`** | Activity-Hub akordiyonu kalkar; `sectionTitle(for: .activityHub)` **aynı commit'te** — aksi hâlde `autoExpandCategory` erken-return'ü `lastSection` dalını gölgeler, sinyal + hafıza birlikte ölür | M | — | A-7 · R1 D-4 (mekanizma düzeltilmiş) ⊕ R3 |
| C-08 | `Model/PulseLedger.swift:75` ↔ `:112-115`, **sonra** `SideMenuView.swift:164-193` | Önce `reforgeTrial` kategori↔rota çelişkisi kapatılır (`.tryTrain` kategorisi ↔ `pushActivity()` rotası), **sonra** rozet yaprağa iner. `:164` bayat yorumu düzeltilir (`showTrialPulse = true`, `6287560`) | M | — | A-11 yerine geçen · R1 D-2 · **skill reçetesi olduğu gibi uygulanamaz** |
| C-09 | `SideMenuView.swift:396-407` | `onChange(of: isShowing)`'e `userVM.userItems` **ve** `getUnreadNotificationCount()` | XS | C-10'un ön koşulu | A-14 + R1 E-G |
| C-10 | `PulseLedger.swift:29-36,:233-239` + `SideMenuView.swift:150,:437-442` | Okunmamış bildirim **defter yaprağı** olur (`.notice`, yeni `.accountManagement` kategorisi + `sectionTitle` dalı); doğrudan `PulseMark` YASAK (`count(category)` = Σ çocuklar, plan `:457`); kök nokta eşiği yazılır | M | ⇐C-09 | A-17 · R1 E-H |
| C-11 | `SideMenuView.swift:770-857` | `MenuRowButton` a11y + kilitli satır cümlesi — **yeni** EN+TR anahtar çifti (`menu.section.a11y.ready` kategori anahtarıdır, satır anahtarı değil) | S | ⇐Y-02 | A-15/A-16 · R1 D-3 |
| C-12 | `SideMenuView.swift:576-578` | Store butonu nötr/çelik (`brandTunes500`) — kimlik aksanı satın-alma CTA'sını süsleyemez | XS | — | A-18 · katalog §K3 renk yasası |
| C-13 | `SideMenuView.swift:188` · `:210-219` · `:264-277` | Pro → Trade-Forge; Fun-Games tek SEALED satıra; Marketplace VIP karanlıkken tek satıra | S | `glossary_naming` kontrolü | A-8/A-9/A-10 |
| C-14 | `SideMenuView.swift:540-543` altı | *"Two roads to a line. Both are long."* (yalnız `activeLine == nil`), tapı `navigateToTerminal(.item)`; satır/chevron tapı `pushProfile` KALIR | S | ⇐C-09 | A-12 · katalog §K5 |
| C-15 | `MainTabView.swift:238-269` | `.activity`/`.lfa` dalları **ölü işaretlenir** (silinmez); emsal `:284-291` | XS | — | A-22 |
| C-16 | `AppDelegate.swift:118-123` | Ön plan toast'ına **`deepLink`** (büyük L — 32 sunucu şablonunun anahtarı) + tap → `PushDeepLinkRouter.shared.handle`. **`deeplink` küçük-l yalnız yerel Daily Return dalıdır** | S | ⇐N-05 | A-41 · R1 E-F · `[KANIT: :137 "deeplink" / :145 "deepLink"]` |
| C-17 | `AppDelegate.swift:122,126` | `"00BFFF"` → RDL token; `CelebrationExclusion.quietForAutoPresent` kapısı | XS | ⇐C-16, ⇐N-10 | A-42 |
| C-18 | `LFAStreakReminderScheduler.swift:48-56` + `AppDelegate.swift:137` yeni dal | `userInfo["deeplink"] = "lfa_play"` (kardeşindeki asimetri kapanır) | XS | ⇐N-05 | A-33 |
| C-19 | `Components/Common/GlobalLoadingOverlayHost.swift:17` + `MainFlowRouter.swift:162,199` + `ReaderLoadingView.swift:70-79` | Dört rota-ailesi notu bağlanır **ve** worn/note dışlaması karara bağlanır (bugün nota yalnız kuşanmamış oyuncuya çizilir) | M | ⇐Y-01 | S14 · R1 D-5 |
| C-20 | `MainFlowRouter.swift` push ailesi | Gerçekten bekleyen rotalar (IAP/HighwayPass/LiveEvents) `extendLoading` kullanıyor mu — **sayımla** kapanır | S | ⇐C-19 | plan §0 D1 (`:163-168`) |
| C-21 | `glossary_rdl.md` + `RDLMotion.swift:12-16` | İki hareket yasası + **dört maddelik okunabilirlik sözleşmesi** RDL'ye (bugün yalnız dosya yorumu) | S | ⇐C-01 | plan `:155-157, :195-199` |

### 4.C — ZİNCİR HALKALARI

| # | dosya:satır | iş | boyut | bağımlılık | kaynak |
|---|---|---|---|---|---|
| Z-01 | `Components/LFAGame/LFAOmegatsuResultHost.swift:20-160` | Önce **yapısal**: ~20 satırlık gate view (`omegatsuResult != nil` + `showOmegatsuResult`) + ağır gövde ayrı struct (emsal `LFAOnegetsuOverlayHost` 26 satır) | S | — | R5 A8 · **metin kalemlerinden ÖNCE** (Text(String) dersi) |
| Z-02 | `LFAOmegatsuResultHost.swift:738` altı | *"The chamber is still open."* / *"Oda hâlâ açık."* — 3,2 sn timer'ın (`:333`) yerine gerçek çıkış tetikleyicisi | S | ⇐Z-01 | G18 · KOPMA-4 · **tek-değişken turu** |
| Z-03 | `LFAOmegatsuResultHost.swift:109-126, 489-526, 558, 1116-1119` | `tryAgainMessages` 15 dize + `statColumn` imzası + zirve rozetleri anahtarlanır. `MUGETSU`/`Omegatsu`/`MVP` **[K]** | M | ⇐Z-01, ⇐Y-02 | G16/G17 · R4 P1 |
| Z-04 | `View/Main/Terminal/CryptoView.swift:211` üstü (tetikler `:193, :208, :777`) ⊕ `NewComponents/Terminal/LongShortSheet/LongShortSheet.swift:371,378,387` | Barbell + Klavye/kaldıraç sözleşmesi coachmark'tan **ekrana taşınır** (`CoachmarkEngine:133,136`); kaldıraç sözleşmesi TR'de hiç yok | M | ⇐Y-02 | G24+G26 · R2 ⊕ R3 |
| Z-05 | `Components/Market/MarketBottomControls.swift:44-45` | Sessiz `disabled + opacity 0.4` → sebep + rota (emsal `LongShortSheet.swift:89 goToEquipScreen`) | S | ⇐Z-04 | G24 türevi |
| Z-06 | `CryptoView.swift:459,463,470` | *"Barbell is off."* → uyarı değil AYAR; `exclamationmark.shield.fill` → `switch.2`, amber → cyan | S | ⇐Z-04 | G25 |
| Z-07 | `View/Main/Terminal/NewTerminalView.swift:113` altı | Köken satırı *"What the dōjō dropped, the market prices."* — **koşul: N-19'un `MarketDeployment` sorgusu POZİTİF** | S | ⇐N-19 | G21 · **Ç-2 hükmüyle** |
| Z-08 | `CryptoView.swift:220` üstü | *"Real prices. Simulated money. The decisions are yours."* | XS | ⇐Y-02 | G22 |
| Z-09 | `Components/Animations/ItemDropPopup.swift:152,311` | `earned` → `celebrate.drop.earned`; `"OWNED · TRADE AT TERMINAL"` → `celebrate.drop.owned`. **Rota EKLENMEZ** — Z-02 devraldığında çift davet olmaz | S | ⇐Y-02 | R3 · R4 P1 |
| Z-10 | `Components/Animations/PnLCelebrationOverlay.swift:278-280,295-299` + `:188-198` | `pnl.first.fall` / `pnl.liquidated` / `pnl.lesson.*` anahtarlanır; `RealizePayload.subtitle` anahtar taşır. ⚠ **KISIT: tören zamanlaması / spring / ölçek / opaklık / ses / `omegatsuResult` gating AYNEN; PR'a önce-sonra ekran kaydı zorunlu** | M | ⇐Y-01 | G19 · R4 D12 · `feedback_celebration_gold_standard` |
| Z-11 | `Components/DailyReturn/DailyReturnSceneHost.swift:315` altı | *"The streak reset. The track did not — you resume at Day N of M."* Sayılar `today.cycleDay`/`track.count`'tan | S | ⇐Y-01 | A-23 · **grubun en büyük tek kaldıracı** · **tek-değişken turu** |
| Z-12 | `DailyReturnSceneHost.swift:211-218` · `:226-237` · `:444-459` | Dönüş itirafı (kuşanmış/kuşanmamış iki dal, kendi `daysAway` anahtarı) · *"A break does not erase them."* · **"BACK TO THE MAT"** (yalnız `HighwayPassProximityNudge` çizilmediğinde — iki CTA = zincir kuralı 4 ihlali) | M | ⇐Y-01 | A-24/A-25/A-26 |
| Z-13 | `Components/DailyReturn/DailyReturnReminderScheduler.swift:80-83` | Teslim saati `min(max(reset, ilk yerel 10:00-21:00), reset + 20h)` — UTC gece yarısı = TR 03:00 | S | ⇐N-17 | A-30 · **grubun en yüksek getirili maddesi** · **tek-değişken turu** |
| Z-14 | `DailyReturnReminderScheduler.swift:66-89` (+2 slot) ⊕ `LFAStreakReminderScheduler.swift:53-54` ⊕ `NotificationsSettingsView.swift:133,:186` | 48h/7d merdiveni + streak bildirimi + **ayarlar satırının aynı cümleyi alıntılaması** (bugün `:186` hiç gönderilmeyen bir cümleyi tırnak içinde vaat ediyor) | M | ⇐Z-13 | A-31/A-32/A-34/A-35 |
| Z-15 | `DailyReturnActivityCard.swift:51-54` | *"Sealed for today — the gate reopens at \(localTime)"* + *"Day N is still yours."* (sahne göreli, kart UTC → iç tutarsızlık) | S | ⇐Y-02 | A-28/A-29 |
| Z-16 | `Notifications.swift:23-26, :71-100, :127-145, :209` | Başlık tekrarı · "Mark all read" onayı + `.success`→`.step` · sil onayı + a11y · filtre 6→3 · eksik TR satırı | M | ⇐Y-02 | A-43…A-47 |

### 4.D — İLK OTURUM TÖRENLERİ

| # | dosya:satır | iş | boyut | bağımlılık | kaynak |
|---|---|---|---|---|---|
| İ-01 | `LFAPlayView.swift:1068 / 1114 / 1192` | G14 kalıcı alt-etiketler: `ATTACK` · `BURN COMBO` · `1M P1X` ↔ `BOSS · 3.7s`. Reçete `ProActionPanel.swift:35-39,52-58`; **56pt hesabı önce**, taşarsa L1 kapsülü. Sayılar `lfa.service.ts:23` = 1.000.000 · `lfa.config.ts:3` = 3700ms | M | ⇐Y-02 | G14 · R2 ⊕ R6 İ-18 · **İ-04'ün ÖN KOŞULU** |
| İ-02 | `LFAPlayView.swift:226-235` | Dōjō retry: `blocked` iken bayrak yakılmaz; tavan 8 deneme → süre-tabanlı (≈60 sn) ya da tek gözlemci. Bugün 8,2 sn bütçeyi **disclaimer'ın kendisi** yiyor | S | ⇐N-10 | R6 İ-3/D10 |
| İ-03 | `MainTabView.swift:947-955` | FOUNDER retry aynı süre-tabanlı desene + `coachmark.complete()` tetiği (`CoachmarkEngine:471`) | S | ⇐İ-02 | #7 · R6 İ-5 |
| İ-04 Ⓤ | `CoachmarkEngine.swift:166-197` (gövdeler `:174/:179/:184/:189/:195`, anchor'lar `:168/:177/:182/:187/:192`) | `.lfaPlay` dizisi **1 adıma** iner: yalnız `lfa.game`. `lfa.tap`/`lfa.ulti`/`lfa.omeg`/`lfa.score` blokları silinir. #10/#11/#12 metin yazımları İPTAL | M | ⇐İ-01 · **Reader** | R6 İ-1/D1/D2 · Ç-3 hükmü |
| İ-05 | `LFAPlayView.swift:1155, 1234` | Kapsül metinleri anahtarlanır: `lfa.hint.ulti` EN **"BURN THE COMBO"** / TR **"COMBO'YU YAK"** (G14 ile **tek fiil**) · `lfa.hint.omeg` | S | ⇐İ-01, ⇐Y-02 | R6 İ-6/D3 · G15 revize |
| İ-06 | `LFAPlayView.swift:734-735` | İlk `canUltimate`'ta coach prompt yalnız `ultimateHintShown == true` iken — ilk seferde kapsül tek başına konuşur (bugün üç metin üst üste) | XS | ⇐İ-05 | R6 E-C · kutlama-clutter kuralı |
| İ-07 | `MainTabView.swift:962` | subtitle `"BASIC — YOURS FOR LIFE"` → `"3,000 GOLD · KEYBOARD · TWO MASTERS"` (klavye yoksa kısa form) + TR | S | ⇐Y-02 | #8′ · R6 D5 ayrıştırması |
| İ-08 | `MainTabView.swift:983-995` | İkinci vuruş (`heroText:"KEYBOARD"`) **tamamen silinir** | XS | ⇐İ-07 | #8b′ |
| İ-09 | `CryptoView.swift:542-563` (üç `startIfNeeded(.pro)`) | Üçüne de `userVM.wallet?.isBarbellActive == true` koşulu | S | — | R6 İ-8 |
| İ-10 | `NewTerminalView.swift` — `.terminal` turunun `startIfNeeded` çağrı yeri | `firstSessionLanded && !lfaFirstDropSeen` iken auto-start etmez; `CoachmarkReplayButton(screen:.terminal)` PULL kalır | M | çağrı yeri okunur | R6 İ-7/D9 |
| İ-11 | `Components/Disclaimer/DisclaimerModal.swift:91-101` ⊕ `DisclaimerViewModel.swift:79-82` | Alt kenara 24pt **statik** fade + modal açıkken `disclaimerData` yazımı ertelenir (bugün okurken metin takas edilebiliyor) | S | — | #30 / #30b |
| İ-12 | `Service/FunnelTelemetry.swift:104-111` (+emit `LFAPlayView:242`, `MainTabView:956`) | `case ceremonyShown = "ceremony_shown"`, props `["k":"dojo"/"founder"]` | S | ⇐N-17 | R6 E-F/İ-9 |
| İ-13 | `Components/Onboarding/WelcomeCarouselHost.swift:184-196` | SEE PLANS bloğu kaldırılır (`carousel.cta.plans` anahtarı kalır). **Kesmeden ÖNCE** `onboarding_carousel_complete{method:"plans"}` oranı okunur | S | ⇐N-17 | #3d · R6 İ-12 |

### 4.E — EKONOMİ / BOŞ DURUM / ANLATIM

| # | dosya:satır | iş | boyut | bağımlılık | kaynak |
|---|---|---|---|---|---|
| E-01 | `View/Main/Profile/ProfileSubViews/Inventory.swift:546-570` | Altın-standart boş durum **gerçekten anahtarlanır** — bugün `Text("Inventory Empty")` ham EN; `empty.cta.openLFA` yalnız `CreateStoreItem.swift:78`'de kullanılıyor. **Bu, 10 boş durumun şablonudur** | S | ⇐Y-02 | R2 M5 çürütmesi · 18-D |
| E-02 | `Components/Silkroad/CreateStoreItem.swift:47` (+3. dal `:91`) | `userItems.isEmpty` yetmez — **listelenebilir küme** boşsa da boş durum çizilir | M | ⇐E-01 | E2 · R2 D2 (**raporun en güçlü bulgusu**) |
| E-03 | `NewComponents/Common/CurrencyPrimerSheet.swift:53` | Birincil çıkış kapısı (`pushPurchase(tab:.gold)`) + ikincil metin bağlantı; bugün tek çıkış `xmark` | S | — | E4 · **#11 ve #37'nin ön koşulu** |
| E-04 | `Components/Silkroad/ScoreHeading.swift:69-71` | GOLD çipi `pushPurchase` yerine `showCurrencyPrimer` — bakiye okuması satın-alma butonuna dönüşmez | XS | ⇐E-03 | #37 |
| E-05 | `Components/Silkroad/InsufficientBalanceSheet.swift:105` · `:60-75` | Primer kapısı · kimlik-aidiyet baskısı **kaldırılır** (ödeme butonunun 40pt üstünde baskı aracı olamaz) | XS | ⇐E-03 | #11, #12 |
| E-06 | `View/Main/Terminal/TerminalCaravanView.swift:404-407` | **Kod hatası**: ilan para birimi GOLD değilse Gold mağazasına yönlendirme yapılmaz | S | — | #13 · R2 ⊕ R3 |
| E-07 | `Components/Silkroad/MerchantItems.swift:47,49,51` (+`onListTap`, `TerminalCaravanView.swift:71`) | "The Caravan Is Restocking" → dürüst boş durum; CTA "LIST FROM YOUR INVENTORY"; filtreli dal "NOTHING MATCHES" | S | ⇐E-01 | #1/#2/#3/#3b · **yol düzeltildi (`Components/Silkroad/`)** |
| E-08 | `NewComponents/Terminal/CaravanSection.swift:436` | G4 gövdesi — *"…they drop in play, or a merchant sells them for Gold."* **YALNIZ N-19 pozitifse**; bugünkü inen metin (*"free, for everyone, right now"*) bushido ilanları canlıysa yanlış | XS | ⇐N-19 | G4 · R2 E4 |
| E-09 | `NewComponents/Terminal/CaravanSection.swift:50` | Bayat `REWARDED_ADS_ENABLED` yorumu → `ADS_ENABLED` (plan §2a adım 9'un kapanmamış yarısı) | XS | — | R2 (yeni) |
| E-10 | `Inventory.swift:312-327` · `:456-461` · `:514` · `:462-466` · `:406` | Tier-filtre boş durumu + CTA · bayat "DROP-ONLY" yorumu · köken cümlesi · iki-seçenek sheet — **son üçü N-19'a bağlı** | M | ⇐E-01, ⇐N-19 | #14/#15/#16/#17 |
| E-11 | `View/Main/Forge/QuantumForgeView.swift:288,292,420,558,940,944,951,1046` | Örs boş durumu · Copy Scroll kilidi · `<%100` dürüstlük cümlesi · yol sonu. **Yol düzeltildi** | M | ⇐E-01 | #24…#30 |
| E-12 | `View/Main/Profile/ProfileSubViews/ItemStageView.swift:308-310, 316-323` | GILDED yalnız `BUSHIDO_/TEMPEST_/TETSU_` prefix'inde; sayaç **mevcut MASTERY hücresine** `/25` eki — **yeni hücre yok** (R2 düzeltmesi) | S | — | 19-D/20/21 · R2 |
| E-13 | `Wallet.swift:650-660` · `:365` | Ambar boş durumu (glif + CTA) + Aşama-5 satırı | S | ⇐E-01 | 22-D/23 |
| E-14 | `Components/LFAGame/LFAPairSelectCard.swift:228` (`LFAModeSelectSheet` gövdesi) | 6 düz seçenek → `PLAY` / `PREPARE` / `MEASURE`; **rota silinmez.** Planın §4.5 2-küme (OYNA/YÖNET) kararını yener: `rank`=ölçüm, `information`=el kitabı ayrımı 3'ü haklı çıkarır | S | — | G5 · R2 (halüsinasyon suçlaması SİLİNDİ — `LFAPairSelectCard.swift:208` `struct LFAModeSelectSheet` var) |
| E-15 | `NewComponents/Activity/InstantComboView.swift:76` · `:176-183` | *"Instant Click."* → *"Begin the work."* (hüküm 1) · `idleInviteCopy` dört satırı anahtarlanır. ⚠ **toplam-pop KORUNAN — yalnız metin** | S | ⇐Y-02 | G1/G32 |
| E-16 | `View/Main/Game/LFALaserView.swift:91,96,171,194` ⊕ `PassiveHarvestSheet.swift:47,78` ⊕ `LFAGame.swift:195-205` | Pasif register sökülür (12 saat beyanı **zaten var**, korunur); `CPS` → `APS` | M | ⇐Y-02 | G2/G27 · R2 düzeltmesi |
| E-17 | `View/Main/Game/LFATutorialView.swift:65` başı **⊕** 15 eksik TR anahtarı | *"Why this hurts"* bölümü + G28 — **AYNI COMMIT**. Ayrılırsa TR cihazda el kitabının tepesinde yeni bir İngilizce duvar doğar (C3 fix'inin çözdüğü hatanın aynısı) | M | ⇐Y-02 | G29+G28 · R2 Ç8 **kilit** |
| E-18 | `NewComponents/Activity/LFAActivityCard.swift:204` | `"READY"` rozeti → **REDDEDİLDİ-şartlı**. Durum rozetini besleyecek sunucu alanı adıyla gösterilene kadar dokunulmaz | — | — | G31 · R2 E5 açık hükmü |

---

## §5 SONRAKİ

| # | dosya:satır | iş | boyut | bağımlılık | kaynak |
|---|---|---|---|---|---|
| S-01 | `View/Main/Game/LFAPlayView.swift` (1876 satır) | Header/gameArea/scoreBubble/comboDisplay/actionButtons ayrı struct'lara | L | ⇐ **§4'ün TÜM LFAPlayView kalemleri** | R5 A10 · 1.4 sözleşmesi |
| S-02 | `Components/LFAGame/FocusChamberEnvironment.swift:646-719` | `ChwWarpEmblem` → `UIViewRepresentable` + `CAShapeLayer` + `CABasicAnimation`; `onDisappear`'da `removeAllAnimations()` **ZORUNLU** | L | ⇐ KAPI 2 | R5 C2 |
| S-03 | `Components/LFAGame/LFASlashFX.swift:154-276` | 5 darbe → tek `Canvas`; `Mote.seed` hash'i **aynen** (Canvas-stateless kuralı) | L | ⇐ KAPI 2 | R5 C1 |
| S-04 | yeni `.metal` + `FocusChamberEnvironment.swift:222-303` | Zemin katmanları → tek `colorEffect`, **feature flag'li** (`chamberRenderer = .swiftui \| .shader`), eski yol yan yana (dönüştür-silme) | L | ⇐ KAPI 2 | R5 C3 |
| S-05 | `Model/LFAStore.swift` + 15 call-site | `ObservableObject` → `@Observable`; **15** `@Published` (12 değil) | M | ⇐S-01 | R5 C3(eski)/D4 |
| S-06 | `prisma/schema.prisma` yeni `ContentTranslation` + `hydrateTranslations` okuma katmanı | Backend içerik i18n. **Okuma katmanının hangi serviste hangi satır olduğu listelenmeden PR açılmaz** | L | ⇐Y-09 | R4 §4.2/A12 |
| S-07 | `scripts/seed-content-translations.ts` (yeni) | quest 6 · event 3 · sezon 1 · item 26 · pack 2 · VIP 5 · offer 4 = **46 TR satırı**. `bushido/tempest/tetsu` adları **[K]** | L | ⇐S-06 | R4 §4.2 |
| S-08 | yeni `Localization/*/Localizable.stringsdict` | Çoğullaşan her dize (`%d items`, `%d days`, `N ONLINE`, `Qty:`) — TR tek form / EN iki form | M | ⇐Y-03 | R4 A7 · `[KANIT-R4: find → 0 sonuç]` |
| S-09 | `Extensions&Enums/TrueScale.swift` ⊕ `HighwayPassView.swift:153-155` ⊕ `Inventory.swift:95` ⊕ `Wallet.swift:144` | **Sayı politikası tek geçit** — bugün iki zıt politika canlı (EN-sabit vs `LanguageManager.locale`) | M | — | R4 A8 |
| S-10 | `View/Main/Tutorials/` ×4 + `StreakTutorialSheet.swift` (215+254+149+245+185 satır, NSLoc=0) | Tümü nokta-anahtar + EN/TR. `SubscriptionTutorialView` faturalama paragrafı compliance → §3'e yakın öncelik | L | ⇐Y-03 | R4 P3 |
| S-11 | `Components/Inventory/RelicLore.swift` (41 dize) · `ViewModel/AchievementsViewModel.swift` (23×2) | `relic.lore.<code>` / `ach.<id>.title/desc`. **RelicLore sınıfı Ⓤ** — "kazanılan ses" mi? | L | ⇐Y-03 · K3 kararı | R4 P2 |
| S-12 | Push/pop zoom — 3 yer, `if #available(iOS 18)` | Hiç inmemiş plan kalemi `[KANIT-R1: repo-wide navigationTransition/matchedTransitionSource = 0]` | M | ⇐ KAPI 1 | plan `:173-174` |
| S-13 | `repeatForever` — **153 eşleşme / 72 dosya** (plan yazıldığında 149/~40) | B1/B2/B3 tasnifi; karne dışı kuyruk. **R5 D3: yorum-dışı gerçek isabet çok daha az — kapsam ölçülerek daraltılır** | L | ⇐ KAPI 1 | plan `:223-226` ⊕ R5 D3 |
| S-14 | `TabBarItem` ilk benimseme (LFA Play navigator şeridi) | DALGA 6'nın kalan yarısı — **yalnız önce/sonra HUD ile** | M | ⇐ cihaz karnesi | plan `:251-254` |
| S-15 | `Assets.xcassets` — `startBG` (2048², 7,86 MB) · `applySignalBG` (1572×3016, 1,9 MB) | 1290×2796'ya indir + `UIImage.prepareForDisplay` | M | ⇐ KAPI 1 | R5 B9/E4 |
| S-16 | `PurchaseScreen.swift` Ⓤ54/Ⓤ55/Ⓤ57/Ⓤ58/Ⓤ59 + `HighwayPassView.swift:177,292` + `MainFlowRouter.swift:351` | `highlightPackKey` imzası · `showStoreGuide` erişimi (104 ölü satır) Ⓤ · `GrantCollectionStrip` · fiyatsız buton çizilmez · kazanılmış tier sayacı | M | ⇐N-19, ⇐N-21 | satış grubu Ⓤ54-59 |
| S-17 | `topup.seed.json` `topup-002` + ASC + `.storekit` | Gold merdiveninin orta basamağı 5.000→**7.500** ya da basamak kaldırılır | S | ⇐N-03 · **Reader** | Ⓤ53 · katalog §0-D3 |
| S-18 | `storefront-guard.ts` `StorefrontViolation.surface` | Kalkanın kör noktası: "packKey → kanca var mı + hedef kolon yazıldı mı" | M | — | Katalog Kova-2 |
| S-19 | `season.service.ts:381-387` | `findFirst({ premiumPackKey })` ikinci SKU'yu eşleştiremiyor + `if (progress.premium) return` upgrade'i yutuyor → para alınır, hiçbir şey verilmez | S | — | Katalog Kova-2 (bug) |
| S-20 | `Market.swift` · `EmptyPositionsView.swift` · `CandleStickGraph.swift:52-58` · `CaravanBuyCard` · `CaravanCardBase` · `ProSearchView` · `StoreItemMarketBuyModal` · `NewCustomTabBar` · `MenuOptionRow` · `SuiteMenuSVGBackground` | 10 ölü/legacy yüzey **tarihli karar notuyla mühürlenir** (dönüştür-silme) | S | — | plan `:255-256` ⊕ R2 #38 |
| S-21 | K3 PATRON'S MARK · K4 THE MOUNT · K6 REAFFIRMATION · K2 giriş teklifi · Sezon 2 seed'i | Yeni SKU / yeni sistem — **hepsi Kova 2/3, hiçbiri ilk sürüme girmez** | L | ⇐ S3 kararı | Katalog §1/§3 |

---

## §6 120FPS HATTI — kalite kapısı mı, paralel hat mı?

### 6.1 Hüküm: **İKİSİ DE. Hat üçe bölünür.**

The Reader'ın cümlesi — *"kasmayacak hale ulaşmam gerekiyor"* — bir sıra sorusu değil bir **kabul kriteri**dir. Ama planın kendi yasası (`:871-872`: *"Cihazda önce/sonra HUD kanıtı olmadan hiçbir chrome değişikliği land edilmez"*) altı chrome dalgası inerken **hiç uygulanmadı** — sim yarısı var (`386d73d`), cihaz yarısı yok. Bu borç iki farklı şey ister ve raporlar ikisini birbirine karıştırdı:

| Parça | Sınıf | Sıradaki yeri | Gerekçe |
|---|---|---|---|
| **TABAN OKUMASI** (önce-değeri) | **KAPI — ŞİMDİ** | N-18 | "Sonra" okuması ancak bir "önce" varsa anlam taşır. Bugün elimizde tek bir cihaz sayısı yok; bir gün daha beklersek §4'ün 60 kalemi de ölçüsüz iner ve **borç ikiye katlanır.** Maliyet: bir oturum, sıfır kod. |
| **BLOK A — piksel farkı SIFIR** | **PARALEL HAT** | madde 10, §4 ile eşzamanlı | 12 kalemin hiçbiri görüntüyü değiştirmiyor → "önce/sonra HUD" yasası bunlara **uygulanmaz** (yasa görsel değişikliği koruyor, mekanik iyileştirmeyi değil). Metin kalemleriyle çakışmaz (tek istisna: LFAPlayView sözleşmesi, 1.4). |
| **BLOK B/C — piksel diff riski** | **KAPI — §4'TEN SONRA** | madde 10-11 | Bunlar görsel yüzeye dokunuyor. Yasa aynen geçerli: Adım-4 piksel diff kapısı (Δ>2/255 oranı >%0,1 → RET) + önce/sonra HUD. |
| **DALGA 5 CİHAZ KARNESİ + TERMINAL KARNESİ** | **KUYRUK** | madde 11 | Karne bir **doğrulama artefaktıdır**, bir ön koşul değil. Onu öne almak, doğrulanacak değişikliklerin hiçbiri inmemişken bir kez, sonra tekrar koşmak demektir. |

### 6.2 Neden R3'ün "FAZ 0 kapısı" hükmü olduğu gibi uygulanamaz

R3 E3 doğru bir borcu tespit ediyor ama yanlış ilacı yazıyor: *"cihaz karnesi ⇒ yeni chrome dokunuşu yok"* kuralı bugün uygulanırsa **§3'ün 21 kaleminin dördü** (C-01…C-06 sınıfı chrome) ve §4.B'nin tamamı, tek bir cihaz oturumu yapılana kadar durur. MONEY IN kuralı bunu kaldırmaz: kovada submission engelleyiciler ve **canlı hatalar** var. Doğru okuma — planın kendi cümlesi zaten bunu söylüyor — **"önce/sonra HUD kanıtı"**dır; "önce" bugün alınırsa kapı **açılır**, kapanmaz.

### 6.3 Neden R1'in "F-33, 33. sıra" hükmü de olduğu gibi uygulanamaz

R1, cihaz karnesini F-07…F-29'un **arkasına** koyuyor — yani 23 chrome dokunuşu ölçüsüz inecek, sonra tek bir karne hepsini birden yargılayacak. Bu, hangi dokunuşun hitch ürettiğini **yapısal olarak ölçülemez** kılar (çok değişkenli tur). Taban okuması öne alınırsa bu sorun kendiliğinden çözülür.

### 6.4 R1'in bulduğu ve hiçbir raporun görmediği ikinci borç: **Terminal karnesi hiç yapılmadı**

`[KANIT: Doctrine/KARNE_DALGA5.md:11-16` bu oturumda okundu`]` — karnenin altı satırı: LFA Play · Side Navigator · Activity · **Inventory** · Order Hub · Pro. Planın zorunlu altısı (`:238-241`): LFA Play · **Terminal (varsayılan iniş)** · Side Navigator · Activity · Pro · Order Hub.
**Terminal — oyunun varsayılan iniş ekranı — hiçbir yasadan geçmedi**; yerine listede olmayan Inventory kondu ve karne "6/6 PASS" ilan edildi. Yani "120 Hz akıcı" iddiası Terminal için **simülatörde bile** yapılmamıştır. Bu bir sim borcudur ve cihaz borcunun yanına eklenir.

### 6.5 Hat sırası

```
N-18  TABAN OKUMASI (ŞİMDİ)  ──►  BLOK A (12 kalem, piksel-farksız, §4 ile paralel)
                                   ├─ A1  FocusChamber ReduceMotion/LowPower  → §3/N-02'ye ALINDI
                                   ├─ A2  Normalize.swift:15-38 önbellek (6.867 çağrı)  ── TEK BAŞINA iner
                                   ├─ A3  LFAPlayView:647,665 Timer hoist
                                   ├─ A4  coachTapCounter/apsTaps ref-box
                                   ├─ A5  LFAPlayView:983-986 shadow → 4 offset Text (SEÇENEK A yalnız)
                                   ├─ A6  FocusChamber:326,469 → fxAmbientOn
                                   ├─ A7  LFASlashFX:81-83 ölü `theme` silinir
                                   ├─ A8  LFAOmegatsuResultHost gate view  → §4/Z-01'e ALINDI
                                   ├─ A9  LFAPlayView:472,484 → onGeometryChange
                                   ├─ A11 activity_background.imageset SİL (10.481.532 B, sıfır referans)
                                   └─ A12 project.pbxproj Release'e SWIFT_OPTIMIZATION_LEVEL = "-O"
        ▼
KAPI 1  ── S1/S2/S3 × 60 sn, hitch ms/s. §2.8 işlevsel testi: refreshAPS() 10 sn/15 APS'te 50'ye ulaşıyor mu
        ▼
BLOK B  (9 kalem, piksel diff ZORUNLU — Adım-4 kapısı)
        B1 emblem shadow → RadialGradient  ·  B2 grup opacity → stroke renklerine
        B3/B4 blur → gradient  ·  B5 pumpScale tek spring  ·  B6 tap-zone anchor'ları (⇐İ-04 sonrası SİLME)
        B7 katman raster  ·  B8 20-26 Circle → tek Canvas  ·  B9 varlık boyutları
        ▼
KAPI 2  ── Instruments Animation Hitches + Metal frame capture. **Hitch ≤ 5 ms/s ise DUR** — BLOK C gereksiz risk
        ▼
DALGA 5 CİHAZ KARNESİ (6 ekran) + TERMINAL SİM KARNESİ (atlanan ekran)  →  TabBarItem terfisi (S-14)
```

**R5'in düzeltilmiş sayıları (kayda geçer):** `repeatForever` gerçek kod isabeti **10** (13 değil; planın 149 figürü de bu ölçüyle daralır) · `LFAStore` `@Published` **15** (12 değil) · Glow tüketicisi **8** (11 değil) · `coachmarkAnchor` LFAPlayView'de **5** yer (2 değil) · SwiftUI `ImageRenderer` **0**, UIKit `UIGraphicsImageRenderer` **1** (`MainTabView:877`) · `LFASlashFX:81` `theme` **hiçbir yerden okunmuyor** → maliyet iddiası değil, ölü kod.

**Demir kural notu:** R5'in İ4'ü haklı — B6 `:1092/:1158/:1237` LFA tap zone'unun `background` alt-ağacındadır. Yeni gesture değildir (kural ihlali değil) ama **iki geri-alma geçmişi** gereği ayrı ve ayrı revert edilebilir kalem olarak, dokunuş-gecikmesi önce/sonra okumasıyla iner. İ-04 (tur 1 adıma) inerse bu kalem **ölü kod silmeye** dönüşür ve risk sıfırlanır.

**R5'in reddedilen hükmü:** *"AmbientBreath'e taşı önerisini REDDEDİYORUM"* blanket hâliyle geçersizdir — `AmbientBreath.swift` planın Dalga-4 **kanonik tek sürücüsü** ve kapıları dosyanın kendi başlığında yazılı `[KANIT: bu oturumda okundu, :4-25]`. Teknik argüman (CA interpolasyonu bedava) doğru ve **kapsamı `withAnimation` sürücüleriyle sınırlı bir bulgu** olarak kalır; `ChwWarpEmblem`'in TimelineView'ı zaten S-02'de CA'ya taşınıyor — rapor pratikte planla aynı yere varıyor.

---

## §7 DİL HATTI

### 7.1 Bağımsız yeniden üretilmiş envanter (R4'ün 97 iddiasından 93'ü tam isabet)

| Ölçüm | Değer | Not |
|---|---|---|
| Swift dosyası | 559 | ✓ |
| `Text("literal")` | 915 | ✓ |
| `Text(<değişken>)` | 505 çağrı / 235 ifade | ✓ |
| `Text(LocalizedStringKey(` | 108 | ✓ |
| `NSLocalizedString("` | 135 çağrı (toplam 159) | ✓ |
| `Text(verbatim:)` | **16** (R4 13 demişti, listesi 10'du) | ✗→düzeltildi |
| tr girdi / benzersiz / **mükerrer** / **çelişen** | 1013 / 955 / **58** / **40** | ✓ dört dört |
| en girdi / benzersiz | 939 / 938 | ✓ |
| EN-only / TR-only anahtar | 1 / 18 | ✓ |
| **Ölü TR anahtarı** | **158** (R4 164 demişti — %4 şişkin) | ✗→düzeltildi |
| **değer==anahtar (tr)** | **59** (R4 53 demişti — eksik saymış) | ✗→düzeltildi |
| **Nesir taşıyan eksik `Text` literali** | **373 çağrı / 336 benzersiz** | ✓ — **hattın gerçek büyüklüğü budur** |
| `.stringsdict` | **0** | çoğul kuralı hiç yok |
| Backend `accept-language` | **0** | okuyacak taraf yok |
| Prisma içerik `locale` kolonu (Item/Quest/Season/LiveEvent/Mission) | **yok** | backend içerik i18n altyapısı sıfır |

### 7.2 ÖZEL İSİM POLİTİKASI — tek yasa, iki liste

**Yasa (R4'ün kalıcı katkısı, kabul edilir):** *"Oyuncunun kazandığı ad tek dildedir; oyuncuya bir şey anlatan her kelime oyuncunun dilindedir."* Kodda emsali yazılı: `MantraVault.swift:42-48` — *"GÖRSEL TUR 3 KARARI (2026-08-10) … kazanılmış mantralar BİLEREK çevrilmez — ustanın sesi tek dilde konuşur."*

**[K] — ÇEVRİLMEZ (korunanlar listesine eklenir, her turda "eksik" diye raporlanmasın):**
`Streak` · `Trade` · `Leaderboard` · `Core` · `Store` · `Quantum` · `LFA` · `Orders` · `Pro` · `Laser Focus Again` (glossary_naming kanonik adları) · `Omegatsu` · `Onegetsu` · `MUGETSU` · `Master` · `P1X` · `Gold` · `Keyboard` · `Forge` · `Primal/Ancient/Paragon/Standard` · `CODEX` · `TP/SL` · `PnL` · `LONG/SHORT` (kripto dili) · `MantraVault.earnable` + `doctrineLine` (`SetCompletionHost.swift:57` = `MantraVault.swift:65` **aynı dize** — biri [K] biri [Ç] olamaz) · `ComboTier.label` · `chainTitle` bantları · unvanlar (`STILL HAND`/`STORMBORN`/`UNBROKEN`) · `DŌJŌ`.

**[Ç] — ÇEVRİLİR:** betimleyici chrome (`RECONNECTING`, `ONLINE`, `SEALED`, `Settings`, `Help`, `Tutorials`, `Daily`, `Achievements`, `Notifications`), tüm hata metinleri, tüm boş durumlar, tüm anlatım/tutorial nesri, tüm compliance metni, tüm a11y etiketi, sarmalayıcı cümleler.

**Düşen kalemler (R4'ün kendi yasasını ihlal ettiği yerler):** `STREAK → SERİ` ✗ ([K]) · `Leaderboard → Sıralama` ✗ · `Trade → Takas` ✗ · `Core → Çekirdek` ✗ · `Envanter/Cüzdan` kanonik ad kontrolüne tabi · `◇ THE DŌJŌ ◇ → ◇ DŌJŌ ◇` bir çeviri değil kelime silme — TR anahtarı `◇ DŌJŌ ◇` olur, EN dizesi aynen kalır · `"Null"` bir çeviri kalemi **değil, kod hatası** (kullanıcıya `Null` basan yol bulunur, anahtar silinir).

### 7.3 Sınıf-K teşhisi TERSTİ — düzeltilmiş mekanizma

> 🔒 **BU BÖLÜM TARİHSELDİR — 2026-08-22'de ölçümle çürüdü.** Aşağıdaki mekanizma
> tarifi (*"`NSLocalizedString` `Bundle.main` tablosunu önbelleğe alır, 135 çağrı
> yeniden açılana kadar bayat kalır"*) artık **geçerli değil**: kod tabanı
> `AppLocale.t`ye göç etti. Yorumlar sökülerek ölçüldü — gerçek
> `NSLocalizedString(` çağrısı **0**, `Bundle.main.localizedString` **0**,
> `AppLocale.t(` **1509**. `AppLocale.code` her erişimde okunuyor ve bundle
> önbelleği dil koduyla anahtarlı → **dil değişimi TAM**, bayat pencere YOK.
> Kazanım `tools/numbers/plan_hijyen_guard.py` madde 10 ile çivilendi.
> Gerekçe kaydı olarak duruyor; **buradan iş çekilmez.**

*(arşiv)*

R4'ün en değerli düzeltmesi (kabul): `AppCoordinator.swift:340-341,394` `.environment(\.locale, …) + .id(currentLangCode)` **+** `SceneDelegate.swift:18-23` observer → SwiftUI `LocalizedStringKey`'i environment locale ile çözer → **`Text("literal")` ve `Text(LocalizedStringKey(x))` ANINDA döner**; `NSLocalizedString` `Bundle.main` tablosunu kullanır ve süreç ömründe önbelleklidir → **135 çağrı yeniden açılana kadar BAYAT kalır** (`errors.*` 57 hata, `LFATutorialView` 9 çağrı, `lfa.mantra.base`).
**Doğru çürütme testi (D8'in yerine):** simülatör EN → Dil→Türkçe → **kapatmadan** aynı karede (i) `ProActionPanel` `pro.zone.realize` çipi ve (ii) bir `ErrorMapper` hata mesajı okunur. Beklenen: (i) TR, (ii) İngilizce. Bu tek test iki hipotezi birden ayırır ve **dil-onay diyaloğunun metnini belirler** — gerekçe *"her şey yeniden yüklenir"* değil, *"bazı yazılar yeniden açılana kadar eski dilde kalır"* olmalıdır (dürüstlük).

### 7.4 Yapısal çözüm — beş kapı (§4.A'daki Y-01…Y-10)

1. **`Text(String)` sınıfı kapanır** (Y-01) — teslim yolu olmayan çeviri ölü koddur.
2. **`strings_doctor` + CI** (Y-02/Y-03) — C1-C6; **C2 (çelişen) ve C6 (aynı dizede TR diakritiği + EN kelime) bloklayıcı**. Çıktı `tools/i18n/missing.tsv` olarak repoya yazılır → 373 kalemin tamamı adreslenebilir olur; R4'ün "ek küme" paragrafı (dosya:satırsız = uygulanamaz) yerine **dosya** geçer.
3. **SwiftLint muafiyet listesi** (Y-04) — veri taşıyan `Text(item.name)` **`Text(verbatim:)` olmalı**; LSK'ye sarmak "History" adlı item'ı TR'de "Geçmiş" yapar ve `%` içeren dizede format çökmesi üretir.
4. **`.stringsdict`** (S-08) — bugün elle string birleştirme var.
5. **Backend `ContentTranslation` + `resolveLocale` + `Accept-Language`** (Y-09 → S-06/S-07) — **üçü aynı PR ailesi**; tek yönlü değişiklik ölü kod üretir.

### 7.5 Teslim sözleşmesi (bağlayıcı)

Her yeni dil kalemi **üç parça birden**: `nokta.anahtar` + EN dizesi + TR dizesi. **Cümle-anahtarla yeni kalem land edilmez** — bugünkü 58 mükerrerin ve `tr:964` ölü anahtarının doğuş sebebi tam olarak budur.

### 7.6 Altın emsaller (regresyon referansı olarak mühürlenir)

`CoachmarkEngine.swift:94-136, 645-653` (32/32 anchor, buton katmanı dahil lock-step) · `errors.*` **57/57** her iki dosyada · `CryptoView.swift:232-306` boş durumlar. `strings_doctor` bu üçünü referans alır.

---

## §8 KARAR BEKLEYENLER — The Reader'ın önüne konacaklar

> Her madde: iki-üç cümle sade dil + seçenekler + **her seçeneğin bedeli**. Karar gelene kadar bağlı kalemler dondurulur.

### K1 · Ultimate $44.99 ve abonelik hattı — **YENİ OLGUYLA YENİDEN ÇERÇEVELENDİ**

Dün "abonelik LFA sıralamasını satıyor" diyorduk; kodu okuduk, **yanlıştı** — sıralama çiğ parmak sayısıdır ve satılamaz. Abonelikteki lvl10 master'lar sıralamayı değil **drop oranını ve P1X kazanma hızını** büyütüyor `[KANIT: lfa.waterfall.ts:43-45 · lfa.service.ts:322-337]`. Yani karar artık "pay-to-win'i sök" değil, "**endgame temposunun ne kadarı satılabilir**" sorusudur — ve sen bunun bilinçli tasarım olduğunu zaten söyledin (89-kat itirazı reddedildi).

| Seçenek | Bedeli |
|---|---|
| **(a) Ultimate ASC'de satıştan kalkar, mevcut aboneler grandfather** | Katalogdaki en yüksek fiyat noktası kapanır; 10M Gold grant'ının kendi Gold kataloğunu yeme sorunu (222.272 vs 2.503 Gold/$) tek hamlede biter |
| **(b) Kademe kalır, yalnız GOLD MİKTARI düşürülür** (10M → gold_tier3 kuruyla savunulabilir bir bant) | Ürün yaşar, kur çelişkisi kapanır; master'lara dokunulmaz (yeni olguyla artık gerekmiyor). **Bu, dünkü çerçevede mümkün değildi — yeni olgu bu seçeneği açtı** |
| **(c) Güç-içermeyen destekçi kademesine çevrilir** | En temiz kanon, ama satılan şey tamamen değişir ve mevcut abonelerin içeriği azalır (göç kuralı ihlali riski) |
| **(d) Hiçbir şey yapılmaz** | 222.272 Gold/$ kendi Gold merdivenini anlamsız kılmaya devam eder; §2.2'nin "içerik imkânsız" hükmü ayakta kalır |

**Bağlı:** X-2, X-3, S-16, abonelik copy'sinin **kalıcı** hâli (bugünküler geçici zorunlu düzeltmelerdir), 4→2 göçünün ilk sürümden önce mi sonra mı olacağı.
**Karar öncesi tek girdi:** N-19'un canlı abone dağılımı.

> 🔴 **İHLAL KAYDI (2026-08-12).** Bu karar VERİLMEDEN seçenek (b) uygulandı:
> `eb34e8e` sunucuda Ultimate firstGrant'ı 10M → 250K, monthly'yi 1M → 120K
> yaptı ve gerekçeye "K1 skil kararı" yazdı. İki kat yanlıştı:
> (1) planın yetki tablosu (ana plan §4.10.A) K1'i "skilin kapsamı DIŞINDA,
> girdi Reader'ın" diye işaretliyor; (2) bu maddenin kendi metni zaten
> **"89-kat itirazı REDDEDİLDİ"** diyor — yani The Reader 10M'in bilinçli
> tasarım olduğunu SÖYLEMİŞTİ.
>
> Sonucu: istemcinin YEDİ yüzeyi (strategic-marketing turunda yazılmış,
> DOĞRU olan taraf) 10M demeye devam etti, sunucu 250K verdi → katalogdaki
> en pahalı ürün 40× yanlış beyan edildi. `53e7df8` ile sunucu tasarlanmış
> teklife döndürüldü ve prod'a alındı (dist doğrulandı: `gold: 10_000_000`,
> `gold: 1_000_000`).
>
> **HÜKÜM:** "karar bekleyenler" kovasındaki hiçbir madde, kararı gelmeden
> uygulanamaz — skil gerekçesiyle bile. Reddedilmiş bir itiraz yeniden
> gündeme gelmez.

### K2 · Sezon 2 olacak mı, ne zaman, hangi ritimde?

Sezon 1 **19 Ağustos'ta bitiyor — 8 gün.** Highway Pass, katalogdaki tek gerçek tekrarlanan gelir hattı.

| Seçenek | Bedeli |
|---|---|
| **Sezon 2 var, 30 gün, aynı ritim** | Seed işi (S-21) + regalia şeridi kararı; hat yaşar |
| **Sezon 2 var, tarih belirsiz** | Ekranda "kapanmayan şerit" cümlesi yazılabilir ama "sıradaki ne zaman" yazılamaz → kadans vaadi verilemez |
| **Sezon 2 yok** | Pass hattı kapanır; katalog tek satın almalara + ritim aboneliğine iner. **Bu da geçerli bir karardır — ama bilinerek verilmelidir** |

**Bağlı:** K1'in şerit yarısı, S-21, N-21 (arşiv görünürlüğü), dürüst tavan copy'si.

### K3 · EN-kanonik yüzeyler politikası — **tek karar, beş yüzey**

Bugün dört yerde birbirinden habersiz "burada İngilizce kalsın" kararı var: çekmece (`SideMenuView:915-918`, `da8c527`), mağaza (`PurchaseScreen:168-170`), mono eyebrow'lar (`ThresholdBackdrop:70-73`), HighwayPass şerit etiketleri. Bir Türk oyuncu bu yüzeylerde İngilizce okuyor.

| Seçenek | Bedeli |
|---|---|
| **(a) Politika yazılı hâle getirilir, dört yüzey EN kalır** | Sıfır iş; ~40 dil kalemi kalıcı olarak düşer; TR oyuncu chrome'un dörtte birini İngilizce okur |
| **(b) Yalnız BETİMLEYİCİ satırlar TR'ye döner** (Help→Yardım, Settings→Ayarlar, Tutorials→Rehberler; kanonik feature adları EN kalır) | ~15 anahtar çifti; `da8c527`'nin gerekçesi (tek TR kelime karışıklığı) korunur çünkü kural artık tutarlı |
| **(c) Hepsi TR'ye döner** | ~40 anahtar; **`da8c527` geri alınmış olur** — geri alınmış yaklaşımı geri getirme riski |

**Bağlı:** R4 D1/D2/D3, A-13 (`SideMenuView:74` kesir kuyruğu), `PurchaseScreen:174/184/195` compliance satırları, S-11.

### K4 · Dōjō koçu Türkçe konuşacak mı?

`LFAPlayView:112-152, :174`'te **11 Türkçe dize İngilizce dizelerle aynı dizide** ve rastgele seçiliyor `[KANIT: bu oturumda okundu]` — yani her oyuncu, dil ayarından bağımsız, oyunun kalbinde karışık dil görüyor.

| Seçenek | Bedeli |
|---|---|
| **(a) Havuz EN-kanonik olur** (11 TR dizesi EN'e çevrilir) | S; karışık dil biter; koç sesi `MantraVault.earnable` gibi tek dilde kalır (korunan kararla tutarlı) |
| **(b) İki ayrı havuz** (EN + TR, dile göre seçilir) | M (51 dize + anahtarlar); koç TR oyuncuya kendi dilinde konuşur; ama "kazanılan ses tek dilde" yasasıyla gerilim doğar |
| **(c) Bugünkü hâl kalır** | App Review'da karışık dil yüzeyi; `TermsOfUseSheet.swift:7-9`'daki emsale göre **risk sınıfı** |

**Not:** (a) ve (b) ikisi de karışık hâli bitirir — asıl kırık **karışıklıktır**, çeviri eksikliği değil. G10-G13'ün metin yazımları bu karara bağlı.

### K5 · İlk oturum turu: 5 → 2 mi, 5 → 1 mi?

Bugün 5 adım, 180 sn bütçe, iki töreni (dōjō 8,2 sn · FOUNDER 15 sn) yiyor. Butonların adları **zaten ekranda** (`TAP`/`ULTI`/`OMEG`), ve önerilen "el kitabı" adımı basılamayan bir butonu işaret ediyor.

| Seçenek | Bedeli |
|---|---|
| **(a) 1 adım** (`lfa.game`) | Kendini göstermeyen tek mekanizma swipe=dash; onu `lfa.game` gövdesi taşır. İki tören kurtulur. #10/#11/#12 metin işi iptal olur |
| **(b) 2 adım** (skill #13) | İkinci adımın butonu tıklanamaz → "ölü kontrol" yasağı ihlali; ya adım yeniden tasarlanır (ek iş) ya kabul edilir |
| **(c) 5 kalır** | İki tören ilk oturumda görünmez kalmaya devam eder |

**Bağlı:** İ-04, İ-05, B6 (anchor silme), R5'in ORTA risk kaleminin SIFIR'a düşmesi.

### K6 · Gold merdiveninin orta basamağı

`$0.99 = 1.000` (1.010 Gold/$) · `$4.99 = 5.000` (**1.002**) · `$9.99 = 25.000` (2.503). Beş kere $0.99 = $4.95 aynı 5.000 Gold'u **4 sent ucuza** veriyor.

| Seçenek | Bedeli |
|---|---|
| **(a) 5.000 → 7.500** (1.503 Gold/$) | ASC + seed + `.storekit` üçü birlikte; merdiven monoton olur |
| **(b) Basamak kaldırılır** | İki basamaklı dürüst merdiven; $4.99 bandındaki dört ürünlü tıkanıklık da hafifler |
| **(c) Kalır** | Ölü SKU vitrinde durur; "en iyi kur" iddiaları savunulamaz |

### K7 · `showStoreGuide` — 104 satırlık kesinlik yüzeyi ölü

`PurchaseScreen.swift:68, :220`; `= true` repoda **0 sonuç**. Ya erişim yolu kazanır (`WHAT IS GOLD?` bloğu `:1561` emsali) ya tarihli notla mühürlenir. **Bedel:** açılırsa mağazanın en dürüst anlatım yüzeyi doğar; mühürlenirse 104 satır ölü kod olarak kalır ama envanterden düşer.

### K8 · `reforgeTrial` upsell hunisi mi?

Sinyal tasarlandı, `showTrialPulse = true` canlı (`6287560`), ama satır rotası kategoriyle çelişiyor (C-08). **Bedel:** upsell ise yaprak satır doğar ve sinyal yanar; değilse kategori `.activityHub`'a hizalanır ve rozet bedavaya doğru olur. **Karar verilmeden C-08 inmez.**

### K9 · Katalog Kova-1/#3 — abonelik grant'ından `equipment`/`masters` tip-seviyesi sökümü

Bu kalem "abonelik sıralama satıyor" önermesine dayanıyordu ve **o önerme çürüdü.** Bugün sattığı şey drop oranı + P1X hızıdır.
**(a)** Söküm iptal edilir, kalem kapanır (yeni olgu bunu destekliyor). **(b)** Söküm daraltılır: yalnız `masters` çıkar, `equipment` kalır. **(c)** Olduğu gibi uygulanır — **bedeli: abonelik ürününün içeriği boşalır ve K1'in (b)/(c) seçenekleriyle çakışır.** Öneri: **(a)**, ve karar K1 ile aynı oturumda verilir.

---

## §9 ÖLÇÜM — hangi iş bittiğinde neye bakılacak

> **Ön koşul:** N-17 (`install_id`). Bu olmadan aşağıdaki hiçbir satır oran üretmez.

| Biten iş | Olay / kanıt | Sinyal eşiği ve okuma kuralı |
|---|---|---|
| N-18 taban + BLOK A | `FpsDebug.on` HUD + Instruments | **min fps ≥110 VE hitch ≤5 ms/s.** KAPI 2'de eşik tutuyorsa BLOK C **koşulmaz** |
| N-02 (ambient kapısı) | Cihazda Low Power açık + Reduce Motion açık → LFA dōjō | `breath/drift/flicker` **hiç başlamamalı**; `stopAmbient` snap görsel |
| N-04/N-05 + C-16 (deeplink) | **YENİ** `push_open{template, route}` — `PushDeepLinkHost` girişinde | **≥150 açılış.** Ön planda gelen push'un `push_open` oranı bugün ≈0 olmalı; C-16 sonrası **>%15** değilse toast görünmüyordur, rota değil |
| Z-13 (teslim saati) | **YENİ** `reminder_fired{slot}` ↔ 30 dk içinde `app_open` | **≥300 `reminder_fired`.** Saat **tek değişken**; 30-dk-açılış oranı **+10 puan** artmazsa metin (Z-14) suçludur, saat değil |
| Z-11 (parkur sürekliliği) | `daily_return_scene_shown` / `daily_return_claimed` | **≥200 gösterim.** Claim oranı **+6 puan** artmazsa cümle değil zamanlama suçludur |
| C-09/C-10 (rozet defteri) | `pulse_badge_tap` / `pulse_badge_arrived` | **≥200 tap.** `arrived/tap` **<%90** ise rozet yanlış yere gidiyordur |
| İ-02/İ-03/İ-12 (törenler) | **YENİ** `ceremony_shown{k:dojo\|founder}` | Bugünkü oran **[ARAŞTIRILMADI]** — ilk okuma taban olur; hedef: ikisinin de ilk oturumda **>%80** gösterilmesi |
| İ-04 (tur 1 adıma) | mevcut `coachmark_step` / `coachmark_done` | **Tek değişken turu.** `done` oranı düşerse tur değil içerik suçludur |
| İ-13 (SEE PLANS) | `onboarding_carousel_complete{method:"plans"}` | **Kesmeden ÖNCE okunur.** Oran anlamlıysa blok kalır |
| E-03/E-04/E-05 (para primer'i) | **YENİ** `currency_primer_shown{source}` | Kaynak dağılımı; `ScoreHeading` payı **<%10** ise kavşak yanlış yerde |
| Y-02/Y-03 (dil kapısı) | CI `strings_doctor` çıktısı | **C1=0, C2=0 bloklayıcı.** `missing.tsv` satır sayısı her build'de azalmalı |
| N-19 sonrası G4/Z-07/E-10 | prod sorgusunun kendisi | Vendor ilanı **0** ise üç kalem de metin değiştirir, iner |
| N-20 (ASC) | `activate-t0-packs.ts` çıktısı + ilk canlı satın alma | **Gelir yolu CANLI satın alma kanıtıyla kapanır** (plan §Doğrulama) |
| N-03 (`.storekit`) | — | **Ölçülmez.** Yalnız yerel QA'yi etkiler; doğru olduğu için iner |
| N-01/N-15/N-16 (compliance/güvenlik) | — | **Ölçülmez.** Doğru olduğu için iner |
| Ayarlar/hata yüzeyleri (Z-16, Y-07) | **YENİ** `settings_row_tap{row}` · `error_shown{key}` + 60 sn terk · `restore_result` | ≥300 `screen_view{Settings}`; bir bölümün tüm satırları **<%3** ise bölüm katlanır. Terk oranı **>%30** olan hata anahtarı yeniden yazılır |

**Tek-değişken kuralının koruduğu beş tur** (aynı sürümde ikisi birden değişmez): İ-04 (coachmark) · Z-02 (oda cümlesi) · Z-13 (teslim saati) · Z-11 (parkur sürekliliği) · E-14 (mod sheet 3-küme).

**Ölçülemeyecekler (şimdi yazılıyor ki sonra "sonuç" sanılmasın):** tüm ARZU puanları `[HİPOTEZ]` kalır — CIA oyuncu görüşmesi yapılmadı (5 kişi, üçü ödemiş ikisi ödememiş; soru *"hangisine tıklardın ve neden"*).

---

## §10 [ARAŞTIRILMADI] KALANLAR — 🔴 **2026-08-21'DE KODA KARŞI ÖLÇÜLDÜ** (envanter [212])

> **Bu bölüm 2026-08-11'de donmuştu; kod 08-12 → 08-21 dalgalarıyla ilerledi.**
> 22 kalemin çoğu kapanmış olduğu hâlde "araştırılmadı" diye duruyordu — yani
> belge her okuyanı **bitmiş işe** gönderiyordu. Bu, planın kendi kayıtlı en
> pahalı kusuru (*"plan beni sürekli BİTMİŞ işe gönderiyordu"*).
>
> Her satır artık bir **hüküm** taşıyor: ✅ kapandı · 🔴 açık · ⚪ premisi düştü ·
> 👤 Reader'ın. Bulgular **sembolle** çapalı, satır numarasıyla değil
> ([[feedback-satir-referansi-curur]] — bu bölümün eski satır numaralarının
> **hepsi** kaymıştı).
>
> ⚠ **VE BİR ÖLÇÜM ARIZASI KAYDA GEÇER:** ilk turda `grep --include=*.swift`
> zsh'te tırnaksız yazıldı, `no matches found` verdi ve **her kalem `0` döndü**.
> `0`, "temiz" ile "bakamadım"ın aynı şekle sahip olduğu andır
> ([[feedback-vakum-basari]]). Aşağıdaki sayılar tırnaklı yeniden ölçümdendir;
> vakum kontrolü: iOS kaynak sayısı **572** (0 olsaydı yol yanlıştı).

### 10.A — Prod verisi olmadan kapanmaz — ✅ **BEŞİ DE KAPANDI (F0-B, 2026-08-11)**
1. ✅ Doktrin seed'i **15/15 ACTIVE** · `system_caravan_trader` **63 canlı ilan** → G4/Z-07/E-10 metinleri serbest; **E-08'in *"free, for everyone"* metni YANLIŞ çıktı** ve düzeltildi.
2. ✅ Abone dağılımı ölçüldü — **ve sonradan ÇÜRÜDÜ:** 2026-08-20'de 15 aktif aboneliğin **14'ü HEDİYE**, yalnız 1'i ödemeli. *"Merdivenin ortası satmıyor"* hükmü **dayanaksız**; doğru cümle **"henüz veri yok"**.
3. ✅ `OfferTemplate` 4 şablon / 2 aktif.
4. ✅ Sezon 1 `endsAt` okundu; **Sezon 2 SKU'suyla birlikte indi** ve devir nöbeti (C1.8) prod'da canlı.
5. ✅ Flag'ler okundu — `REFORGE_TRIAL_ENABLED` planın dediğinin **aksine `true`** çıktı.

### 10.B — Cihazda koşturulmadan kapanmaz
6. ✅ **KAPANDI** — `SplashVideoView`te `removeObserver` **var (1)**, joker `object: nil` gözlemcisi **0**. Sızıntı kapalı.
7. ✅ **SORU CEVAPLANDI, ve cevabı bir bulgu:** `pushMaintenance` çağıranı **0** — *rota ölü*. Ama `MaintenanceView` **canlı**: `AppCoordinator` çevrimdışı dalında doğrudan kuruyor ve kendi `onRetry`'sini veriyor. Yani **N-11'in düzeltmesi ulaşılamayan dala indi** (zararsız; GEREK-0065: ulaşılamayan yoldaki kusur canlı ihlal değil). Kalan iş rotayı **mühürlemek**, kovalamak değil.
8. 🔴 **AÇIK — İDDİA BAYAT, ve 2026-08-22'de YAPISAL OLARAK ÖLÇÜLDÜ.**
   Ana plan *"SE turu koşuldu (`karne/se/`)"* diyordu; **`karne/se` dizini YOK**
   (`karne/` altında 10+ başka dizin var). Kod tarafı **kısmi**: `GraphicsSettingsView`
   monospaced/`specRow` **10 isabet**, `LongShortSheet` `minimumScaleFactor`/`lineLimit`
   **6 isabet** → azaltıcı önlem VAR.
   **YAPISAL ÖLÇÜM (2026-08-22):** `SwitchAccountSheet` `.presentationDetents([.height(normalizeHeight(180))])`
   — **SABİT** yükseklik, yani metin uzadığında **büyüyemez**; dil ne olursa olsun bir
   noktada kırpar. `DeleteItemSheet` ise `.height(normalizeHeight(sheetHeight))` —
   **parametreli**, yüksekliği ÇAĞIRAN belirliyor, yani kusur sheet'te değil çağrı
   yerlerinde aranmalı. Ve EN/TR anahtar sayısı **2526/2526** (tam lock-step).
   🔧 **ALET BORCU — görsel kanıt bu yüzden alınamıyor:** bu iki sheet'e giden bir
   `-uiProbe` rotası **yok** (18 rota var, ikisi de listede değil) ve sheet'ler
   gezinmeyle açılıyor. Kalemin önerdiği **280/380** sayıları **kare olmadan tahmindir**;
   kare alınmadan uygulanırsa *"ölçmeden düzeltme"* olur. **Sıradaki adım sayıyı
   değiştirmek değil, rotayı açmaktır** — emsal: `-uiProbe streak` eklendiği turda
   F4.2'nin yedi iddiası ilk kez ölçülebilmişti.
9. 🔴 **AÇIK** — soğuk açılışta çevrimdışı + `savedViewController` etkileşimi; cihaz gerektirir.
10. ✅ **KAPANDI — PREMİSİ ÖLÇÜMLE ÇÜRÜDÜ.** §7.3 *"`NSLocalizedString` `Bundle.main` tablosunu önbelleğe alır → **135 çağrı** yeniden açılana kadar BAYAT kalır"* diyordu. Ölçüldü (**yorumlar sökülerek**): gerçek `NSLocalizedString(` çağrısı **0** · `Bundle.main.localizedString` **0** · `AppLocale.t(` **1509**. `AppLocale.code` her erişimde `UserDefaults`tan **okunuyor**, bundle önbelleği **dil koduyla anahtarlı** → bayat kalamaz. **Dil değişimi TAM.** Ve *"dil-değişim diyaloğunun metni dürüst olmalı"* kalemi de konusuz: `ChooseLanguageView`de **diyalog yok**, dokunuşta doğrudan `setLanguage`. ⚠ **HAM SAYI BURADA DA YANILTTI:** `NSLocalizedString` grep'i **19** isabet verdi ve **19'unun 19'u YORUMDU** (çoğu *"NSLocalizedString KULLANILMAZ"* diyen kurallar) — deponun kendi kayıtlı dersi: *"`grep -c` yalancıdır; depo yasağı yorumda tekrar yazdığı için sayım şişer."* Nöbet artık **kodu ayıklayarak** sayıyor (5/5 mutasyon, sonuncusu negatif: yorum yanlış alarm ÜRETMİYOR).

### 10.C — Kod okunmadı / numune yazılmadı
11. ✅ **KAPANDI — ve numune yazmak yerine İKİ CANLI KUSUR bulundu.** Ölçüldü: bağlama **aynı satırda** `updateMany` ile yapılıyor (`linkWithCredential` uid'i korur) → misafir ilerlemesi **yapı gereği taşınıyor**; `registeredBridge` **ilk adımda** ateşleniyor → oyuncu emek harcamadan öğreniyor (T0-8 sözleşmesi onurlandırılmış); `ACCOUNT_LINK_REQUIRED` köprüsü **var ve ilerletiyor**. 🔴 **AMA:** (a) kayıtlı-e-posta alert'i *"farklı bir e-posta kullan"* deyip **yolunu vermiyordu** — tek `OK`, yani **çıkmaz** (T0-8'in kök nedeni), üstelik dönüşümün **%0** olduğu yolun tam ortasında; (b) sheet sunucunun `409 EMAIL_TAKEN` / `403 EMAIL_PROOF_REQUIRED` kodlarını **tanımıyordu** → dürüst metin yazılıydı ama **ulaşılamıyordu**, oyuncu ham `localizedDescription` görüyordu; (c) `GuestEntryView`in bir alert dalı yerelleştirilmiş, **altındaki dal ham İngilizce** + cümle-anahtar (F3.2 ihlali) — misafir hunisinin **ön kapısında** karışık dil. **Üçü de kapatıldı**; ham `Text("OK")` süpürüldü (6 yer → 0). ⚠ **Ham sayı sınıflandırıldı:** 5 *"yalnız dismissButton"* alertinin **dördü çıkmaz DEĞİL** (arkadaki ekran kullanılabilir, yeniden deneme kontrolü orada); `StartView`inki **yazılı bir kararla bilinçli** — dokunulmadı. Nöbet: `tools/numbers/misafir_koprusu_guard.py` (4/4 mutasyon).
12. 🔴 **AÇIK** — §6 formatında yazılmamış 8 yüzey.
13. ✅ **KAPANDI** — `"IN 14 DAYS"` isabeti **0**; rozet sökülmüş.
14. ⚪ **PREMİSİ DÜŞTÜ** — aranan `journal.jsonl` bulunamamıştı; 16 rakip listesi o günden beri **§4.5 ADIM 2'de gövdesiyle** yazılı (16 App Store sayfası, URL'li). Kalem konusuz.
15. ✅ **KAPANDI** — `RelicLore` 41 dizesi **[K] mührüyle** sınıflanmış (dosyada 3 mühür isabeti); gerekçe F3.1'de yazılı.
16. ✅ **KARARLA KAPANDI** — K3 indi (`a240201`). Kalan `Text(verbatim:)` kullanımları **kuralın kendisi** (Y-04: veri taşıyan metin `verbatim` OLMALI). ⚠ **Ama ölçüm bir kuyruk bıraktı:** `LeaderBoardListView`'da `Text(verbatim: "RANK"/"USERNAME"/"SCORE")` — bunlar **veri değil literal**; [K] listesinde `Leaderboard` var ama `SCORE`/`RANK`/`USERNAME` **yok**. Ayrı, küçük bir [K]/[Ç] kalemi olarak kayda geçer.
17. ✅ **ÖLÇÜLDÜ — ve cevabı 120Hz hattının aradığı sayı:** `lfa:state_update` **sabit aralıkla DEĞİL, TAP BAŞINA** gidiyor (`lfa.socket.ts`, hemen ardından `lfa.tap.out` logu; batch/throttle **yok**). Yani frekans = **tap hızı: sn'de ~15, boss fazında ~30 mesaj/kullanıcı**. Her mesaj **15 `@Published`** taşıyan `LFAStore`'u nesne düzeyinde geçersiz kılıyor. İkinci yayıncı `lfa:decay_update` (worker tick'i). **T3 `@Observable` göçünün `LFAStore`'la başlaması bu sayıyla doğrulandı.**
18. ✅ **KAPANDI — ELEMAN SAYILARI ÖLÇÜLDÜ, KRİTERİ AŞAN YOK.** Kalemin ölçütü *">20 elemanlı non-lazy `ForEach` `LazyVStack`e"* idi. Yorumlar sökülerek tarandı: `ScrollView` bloklarında **ForEach var + Lazy yok** → **25 blok**. Hepsinin kaynağı sayıldı ve **hiçbiri 20'yi aşmıyor**: `IdentitySet.allCases` **3** · `CaravanSection` `.prefix(3)` **3** · yasal sheet'ler `sections` **12–15** · `MerchantSearchFilter` `games.count + 1` (avuç dolusu oyun) · kalanlar sabit çip/buton/segment dizileri. ⚠ **Ve bu ölçümde bir VAKUM yakalandı:** yasal bölümleri saymak için kullandığım ilk regex iç içe geçmiş `title:` anahtarlarını da saydı ve **EN/TR asimetrisi (13/12, 13/15)** gösterdi. Başlıklar tek tek listelenince gerçek **12/12** ve **15/15** çıktı — **tam lock-step, kusur YOK**. İddia edilmeden önce yakalandı.
19. 🔴 **AÇIK, sayı DÜZELTİLDİ:** `TransparentBlurView` **2 değil 3** canlı site — `HeaderView` · `CryptoMarketEquipSection` · `LFAItemEquipSection`. (`HeaderView` **ŞERİT** katmanında, yani en pahalısı.)
20. ⚪ **PREMİSİ ASKIDA** — `strokeWidth` bugün **yalnız 2 yerde** ve ikisi de `CharacterHeroCard`'da `strokeBorder(lineWidth:)`; `Text(AttributedString)+strokeWidth` kullanımı **0**. Soru ancak R5'in B seçeneği yeniden açılırsa anlam taşır.

### 10.D — Oyuncu görüşmesi olmadan kapanmaz — 👤 **READER'IN**
21. 👤 Altı grubun her ARZU puanı `[HİPOTEZ]`. Çıkış: kaynak *"Ben bunu seçerdim"* diyor.
22. 👤 Hedef oyuncu AVATAR'ı — sıfır görüşme; tek veri noktası kurucunun kendi doktrini.

**SAYIM:** 22 kalem → ✅ **13 kapandı** · 🔴 **4 açık** · ⚪ **3 premisi düştü/askıda** · 👤 **2 Reader'ın**.
Kapananların **hiçbiri** bugüne dek listeden düşülmemişti.

---

### TEK CÜMLELİK HÜKÜM

Altı raporun teşhisi ayakta — **oyunun metinleri iyi, kanonu sağlam, zinciri kopuk, parası ölçümsüz** — ama uzlaştırma üç şeyi ortaya çıkardı ki hiçbir rapor tek başına göremezdi: **(1)** raporların yazıldığı gün kodun altından 23 kalem çekildi (`ff522a8` ailesi) ve bunların 18'i hâlâ "yapılacak" diye listelerde duruyor; **(2)** düzeltilmiş LFACore olgusu — sıralama satılmıyor — kataloğun Ultimate hükmünü yıkmıyor ama **gerekçesini değiştiriyor**, ve bu, dünkü çerçevede kapalı olan bir seçeneği (yalnız Gold miktarını düşür) açıyor; **(3)** performans hattı ne kapı ne kuyruk — **taban okuması kapı, karne kuyruk**, ve arada 60 kalem paralel akabilir; çünkü ölçülmemiş bir "önce" değeri, ne kadar iş yapılırsa yapılsın, "kasmıyor" cümlesini kanıta değil iddiaya bağlar — reddedilen tam da budur.