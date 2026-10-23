# SEFER HATTI — “THE OUTBOUND”

**Tarih:** 2026-09-10 · **Kalem:** `21.6` yeni-sistem üretimi
**Kod:** `src/features/sefer/sefer.icerik.ts` (içerik) · `src/features/sefer/sefer.hesap.ts` (kural)
**Nöbet:** `tests/sefer/sefer-hatti.test.ts` (39 test · 10 yasa)
**Mutasyon defteri:** `tools/sefer/sefer-mutasyon-sonuc-2026-09-10.txt` (6 mutasyon + 1 kontrol)

---

## 0. Tek cümle

> **It only pays while it is gone.**

Oyuncu **kazandığı** bir parçayı aktif kurulumundan **çeker** ve 4/8/12 saatlik
bir yola yollar. O süre boyunca parça kurulumda **yoktur** — vuruş gücü
gerçekten düşer. Dönüşte gelen P1X üç **kazanılmış** girdiden türer ve üçü de
ekranda rakamla yazılır.

Bu hat **LFA’nın ETRAFINA** kurulur, içine değil. `tycoon.service.ts` satır
satır aynı kalır.

---

## 1. Neyi kapatıyor (ölçüm)

İ1 çaprazının `konuslandirma` fiili **KISMEN**: “dönüşünde hasadını al” canlı
(LFA Laser · CLAIM · 12 saat tavan · saatte 1.500.000), **“gönder” yarısı yok**.
Ve daha ağır olan yara şuydu: hasat **kazanımdan kopuk**. `tycoon.service.ts`
tek girdi kullanıyor (geçen süre); kuşanılan hiçbir şey çıktıya girmiyor. Yani
*“oynanmayan varlık ekonomiye katkı üretir”* faydasının bizdeki karşılığı **%0**.

Yokluk kanıtı (kapsam+yöntem): `grep -rniE "expedition|sortie|\bsefer\b" src/`
→ 1 isabet, o da bir deyim (`rift.config.ts` “bu sefer”). Süreli konuşlandırma
hattı gerçekten yoktu. `Deployment` / `ActiveMission` adları **alınmadı** —
onlar kaldıraçlı emir hattının adı.

---

## 2. Kazanım kanalları — beşi de bugün CANLI ve BAYRAKSIZ

| Kanal | Teslim mekanizması (sembolle çapalı) | Bayrak |
|---|---|---|
| `LFA_DROP` | `lfa.socket.ts` → `lfa.drop.ts#resolveDrop` → `kazanimIziniYukselt(…,'EARNED_DROP')` | yok (`app.use('/lfa', …)`) |
| `EARNED_RANK` | `lfa-leaderboard-reward.worker.ts#REWARD_TABLE`; worker `run-worker.ts` içinde ayakta | yok |
| `STREAK` | `mission.progress.service.ts#recordActivity` → `currentStreak` | yok |
| `QUANTUM_REFORGE` | `refinement.service.ts#refineItem` (%100 garantili yol) | yok |
| `ZINCIR` | `UserMissionProgress` zincir sayaçları · `daily-challenge.config.ts` ölçüsü | yok |

⚠ Hat **karanlık** hiçbir sisteme yaslanmaz: SEASON · VIP · EVENTS ·
FIGHTARENA · CLASH `PHASE_FLAG_SEED`’de kapalı doğuyor, QUESTS de bayrak
arkasında. Nöbet yasası **S1b** karanlık kanal adını içerikte yasaklar —
mutasyon M4b bunu tipi genişleterek delmeyi denedi ve **kırmızı yandı**.

---

## 3. Kural tablosu

### 3.1 Üç pencere — süre satılmaz, **kazanılır**

| Kod | EN | TR | Süre | Açan |
|---|---|---|---|---|
| `YAKIN_YOL` | NEAR ROAD | YAKIN YOL | 4 sa | seri 1. gün |
| `UZUN_YOL` | LONG ROAD | UZUN YOL | 8 sa | seri 3. gün |
| `UZAK_YOL` | FAR ROAD | UZAK YOL | 12 sa | seri 7. gün |

12 saat = `MAX_OFFLINE_HOURS`. **Tavan büyümez** — tavanı satmak yokluğu
satmaktır.

### 3.2 Getiri — üç kazanılmış girdi, yüz tabanlı tam sayı

```
toplam = floor( temelSaatlik × saat × kademeYüz × seriYüz × sıralamaYüz / 1.000.000 )
```

| Girdi | Değerler | Kaynak |
|---|---|---|
| kademe | STANDARD 100 · PARAGON 200 · ANCIENT 300 · PRIMAL 500 | eşikler `refinement.service.ts` (10 / 1010 / 11010) |
| seri | 100 + 10×gün, tavan 300 (20. gün) | `currentStreak` |
| sıralama | 1→300 · 2-3→250 · 4-10→200 · 11-25→150 · 26-100→110 · sırasız 100 | `REWARD_TABLE` dilimleriyle **aynı kesikler** |
| taban | K0 250.000 → K3 500.000 P1X/saat | kalibrasyon (§3.3) |

**Tek yuvarlama yasası:** çarpanlar ondalık değil **yüz tabanlı**; `Math.floor`
yalnız bir kez, en sonda. Sebep kayıtlı bir kusur sınıfı: adım adım yuvarlamak
sessiz para hareketi üretir.

### 3.3 Kalibrasyon — **sayaçtır, zamanlayıcı değildir**

| Basamak | EN | Saatlik | Bedel (P1X) | Sayaç |
|---|---|---|---|---|
| K0 | UNCALIBRATED | 250.000 | — | — |
| K1 | THE FIRST THRESHOLD | 320.000 | 25.000.000 | 50 zincir |
| K2 | THE MIDDLE OF THE LOOP | 400.000 | 120.000.000 | 150 zincir |
| K3 | THE LONG PATIENCE | 500.000 | 500.000.000 | 400 zincir |

Bu hattın **en pahalı tasarım kararı** burada: bir zamanlayıcı satılabilir
(referansta hızlandırma jetonları ayrı bir mağaza sekmesidir), bir **sayaç**
satılamaz. Mekanikten **zamanı çıkararak** satılacak yüzeyi yok ettik — jeton
yasaklayarak değil. Sayacı yalnız **zincir** ilerletir; GOLD, nakit ve beklemek
ilerletmez (`sayaciIlerletirMi`).

Zincir hedefleri deponun kendi ölçüsüne yaslı (`daily-challenge.config.ts`:
*50 chain ≈ 3 dk · 100 chain ≈ 6 dk kesintisiz oyun*) → 50/150/400 zincir ≈
3/9/24 dakika **kesintisiz odak**. Bekleme değil **antrenman**.

Bedel P1X’tir: emek parası, satılamaz — ve aynı zamanda bir **sink** (prod
ölçümünde ekonomi katrilyon mertebesinde şişmiş durumda).

**Motor (KARAR 128 · Blok 421, `sefer.kalibrasyon.ts`):** zincir = ALL_TIME
`LfaLeaderboard.playCount` (yalnız temiz LFA koşusu yazar; Gold dokunamaz).
`POST /sefer/kalibrasyon` sıradaki basamağın bedelini düşer ve pencereyi açar;
taban = o anki `playCount`, ilerleme `playCount − taban`. Hedef dolunca basamak
okuma anında mühürlenir (yalnız yukarı). Sırayla, iadesiz, tek açık pencere.
Bayrak `SK_SEFER_KALIBRASYON_ENABLED` kapalı doğar; kapalıyken K0.

### 3.4 Üç slot — hiçbiri satılmaz

1. seri 1. gün · 2. günlük tablo bir kez ödediğinde (sıra ≤ 25) · 3. K2’de.

### 3.5 Gerçek sayılar (`tools/sefer/ornek.ts` çıktısı, elle yazılmadı)

| Oyuncu | Toplam |
|---|---|
| 1. gün · Standard · sırasız · K0 · 4 sa | **1.100.000** |
| 7. gün · Paragon · 25. sıra · K0 · 12 sa | **15.300.000** |
| 20. gün · Ancient · 4. sıra · K1 · 12 sa | **69.120.000** |
| TAVAN · Primal · 1. sıra · K3 · 12 sa | **270.000.000** |
| *(karşılaştırma)* 12 saat pasif hasat | 18.000.000 |

Taban bilerek pasifin **altıda biri**: sefer pasifin **yerine geçmez, üstüne
gelir** — kimse “boş beklemek daha kârlıymış” demez, ama tavan yalnız üç kanıtı
birden taşıyana açılır (tavan = 12 saatlik pasifin 15 katı, ve o noktaya Primal
+ 1. sıra + 20 gün seri + K3 ile gelinir).

---

## 4. Kazanım eğrisi — hat 1. günde açılmaz

* **Ray A (sıralama): 1. gün.** Günlük tabloda ilk **25** kuşanılabilir parça
  alır (`consumableOnly:false`); 26-100 yalnız tüketilen alır — eşik **25**.
* **Ray B (drop): medyan ~6-11 gün.** Kuşanılabilir tier toplamı
  %0,11079 (`BASE_DROP_RATES`), combo 1.000’de ×1,1 → chain başına %0,1219;
  günde 100 chain → medyan ≈ 5,7 gün, günde 50 chain → ≈ 11,4 gün.

**Dürüstlük notu:** bu eğri **sabitlerden** türetildi, oyuncu davranışından
değil. Emin olduğum: mekanizma ve olasılık aritmetiği. Emin olmadığım: günde
kaç chain oynanacağı — 50-100 aralığıyla yönetiliyor çünkü oyunun kendi günlük
hedefi o (`daily-challenge.config.ts:29`: *“Gerçek kalibrasyon verisi ilk
kohortla gelir.”*).

⇒ Hat ~6. günde açılır (ya da ilk 25’e girilirse 1. günde). **Kusur değil
kapı:** kazanmamış oyuncunun gözden çıkaracak parçası yoktur.

---

## 5. UX

### 5.1 Yüzey ve dokunuş

| Ne | Nerede | Dokunuş |
|---|---|---|
| Hattı görmek | **LFA Laser** sayfası — `harvestCard`ın ALTINA üçüncü kart (`seferCard`), `equipFooter`ın üstü | Side-Navigator → LFA Laser (**2**) |
| Yollamak | kart → parça seç → pencere seç → **SEFERE YOLLA** | **3** |
| Toplamak | dönen kart → **TOPLA** | **1** |

Niye LFA Laser: hat pasif hasadın **kardeşi**, rakibi değil; aynı sayfada
durunca oyuncu “oran” fikrini tek yerde öğrenir. Yeni rota açılmaz — mevcut
rota (`pushLFALaser`) kullanılır.

### 5.2 Kart anatomisi (dürüst hâl)

```
SEFER                                   [1/3 slot]
─────────────────────────────────────────────────
UZAK YOL · 12 sa                    DÖNÜŞ  21:40
  ANCIENT relic  ·  kanıt rozeti (brandGold)
  TEMEL ORAN   320.000 /sa
  KADEME       ×3,00      SERİ  ×3,00
  SIRALAMA     ×2,00
  ──────────────────────────────────────────────
  BEKLENEN     69.120.000 P1X
  GÖZDEN ÇIKARDIĞIN  −%12 combo hasarı · ×0,8 mugetsu
```

* **Geri sayım YOK.** “Kalan 03:12” değil **“DÖNÜŞ 21:40”**. İki sebep:
  (1) geri sayan sayaç üretilmiş aciliyettir ve bu depoda yasaktır,
  (2) saniyede yeniden çizen bir sayaç **ölçülmemiş** bir kare maliyetidir.
* **Bedel rakamla yazılır.** `getEquippedItemEffects`in gerçek alanlarından
  (`comboDamageBonus` · `mugetsuMultiplier` · `phaseMultiplierBonus` ·
  `p1xBonusPercent`) türetilir. Feragat “hissettirilmez”, **gösterilir**.

### 5.3 Boş durum

> **EN** — *Nothing to send out yet. The road takes only what you won — gear
> dropped in LFA, or gear the board paid you.*
> **TR** — *Sefere yollayacak teçhizat yok. Yol yalnız kazandığını alır: LFA'da
> düşen ya da tablonun ödediği teçhizat.*
>
> Nesne teçhizat / gear (KARAR 124; Blok 408): sefer türe bakmaz, relic yalnız bir türdür
> ve LFA drop havuzu relic'i dışlar.
> Boş hâl genel «tablo» der; «günlük tablo» yalnız slot 2'nin açılış sözünde kalır
> (onay 98 §D-1; Blok 417).

Kart **gizlenmez** ve kilit ikonu ile susturulmaz: yolun ne istediği yazılır.
Sahte ilerleme çubuğu yok, “yakında” yok.

### 5.4 Kazanılan ≠ satın alınan — somut token

| Durum | Token | Nerede |
|---|---|---|
| `EARNED_*` parça | **`Color.brandGold`** kenar + köken etiketi (`sourceLabel`) | seçici + sefer kartı |
| satın alınmış / hediye / `UNKNOWN` | **`Color.brandMuted`** (nötr), seçilemez + sebep satırı | seçici |

`brandGold` bu depoda zaten yalnız kazanılana ayrılmış aksandır
(`HeaderView.swift`in kendi notu). Satın alınmış parça **gizlenmez**, sebebiyle
gösterilir: *“Bought gear does not go out. Only what you won.”* — zorluk
**gizlenemez**, ret de gizlenmez. Kod tarafında tek kaynak:
`rozetTokeni()` ile `seferEUygunMu()` **aynı** cevabı verir (nöbet S7).

### 5.5 Erişilebilirlik

* Parça çipi ve pencere çipi ≥ **44pt** dokunma alanı; çip görseli küçükse
  `contentShape(Rectangle())` ile hedef büyütülür, görsel büyütülmez.
* Her tap jesti VoiceOver’a **düğme** der (`.accessibilityAddTraits(.isButton)`).
* VoiceOver etiketi tek cümlede üç bilgiyi taşır: *“Ancient relic, kazanılmış,
  12 saatlik sefere yollar.”* Rozet rengi tek başına anlam taşımaz (renk körlüğü).
* Beklenen getiri `.accessibilityValue` ile okunur; kırılım satırları ayrı ayrı
  odaklanabilir — “nereden geldi” sorusu ekranı görmeyene de cevaplanır.

---

## 6. Hareket / efekt

### 6.1 Ne var

| An | Hareket | Token | Yaşam döngüsü |
|---|---|---|---|
| Kart girişi | opaklık + 8pt kayma | `RDLMotion.honest(RDLMotion.reveal)` (0,22 s) | tek atış |
| Kırılım satırları | kademeli varış (≤3 satır) | `.reveal` + `RDLMotion.staggerDelay(i)` | tek atış |
| Pencere seçimi | çip durum değişimi | `RDLMotion.honest(RDLMotion.state)` (0,14 s) | tek atış |
| Seçici paneli | çekmece | `RDLMotion.akici(RDLMotion.panel)` | tek atış |
| **SEFERDEN DÖNDÜ** kartı | oturma | `RDLMotion.honest(RDLMotion.arrive)` (0,45 s) | tek atış, ekran başına **bir** seremoni |

**Doğrudan `withAnimation(.easeInOut(duration: …))` YAZILMAZ** — Reduce Motion
kapısını atlar; hepsi `RDLMotion` üzerinden.

### 6.2 Kare bütçesi — **durağan hâlde sıfır**

Bu yüzeyin **sürekli** hareketi **yoktur**: `repeatForever` yok, `TimelineView`
yok, `Timer` yok, tıklayan sayaç yok. Durağan turda ana iş parçacığına eklenen
tekrar eden iş **sıfırdır** — bu bir tahmin değil, **kurulum gereği** ölçülebilir
bir iddia (mekanizma yok ⇒ maliyet yok).

Bu karar deponun **kendi ölçümüne** yaslanıyor: `LFALaserView.swift` künyesi
*“pulse animation kaldırıldı (per-tick @State idle bütçesi yiyordu). Static
aura”* diyor. Aynı sayfada tekrar eden bir animasyon **bir kez ölçülüp
atılmış**. İkincisini ekleyip “muhtemelen ucuz” demek bu deponun yasak
listesinde.

Tek atışlık geçişlerin **ms maliyeti ÖLÇÜLMEDİ** ve ölçülmüş gibi
yazılmayacak: iddia yalnız *“RDL sözlüğünde zaten yaşayan sınıftan, ekranda ≤6
görünüm animasyonu, hepsi tek atış”*tır. 120 Hz / 8,33 ms bütçesine karşı
gerçek ölçüm cihazda alınır.

### 6.3 🅿 PARK-OLCUM — dönüş seremonisinin “bloom”u

“SEFERDEN DÖNDÜ” kartının **parçacık/bloom** katmanı (PnLCelebrationOverlay’in
tam grameri: trauma-scale + ışık patlaması) **PARK EDİLDİ**. Sebep: bu yüzey
için taban ölçümü yok ve aynı sayfada tekrar eden bir efekt daha önce
**maliyet yüzünden sökülmüş**. Ölçülmemiş maliyet eklenmez.

**Bugün giden dürüst hâl:** kart `.arrive` ile oturur, üç kırılım satırı
`.reveal` ile gelir, sayı monospaced HUD ile yazılır. Bilgi **eksiksiz**;
eksik olan yalnız gösteri. Ölçüm geldiğinde bloom açılır — açılırken de
`PnLCelebrationOverlay` DNA’sı ve **achievement host** kanonu kullanılır,
izole ses **konmaz**.

### 6.4 Reduce Motion hâli (boşluk değil, dürüst hâl)

* `RDLMotion.honest(...)` yol alan geçişleri **0,12 s** çapraz geçişe indirir —
  kart yine gelir, yalnız yol almaz.
* Kademeli varış **kapanır**: `staggerDelay` yalnız
  `!UIAccessibility.isReduceMotionEnabled` iken uygulanır; üç satır aynı anda gelir.
  *(Gözlem — düzeltme değil: `SideMenuView` bugün `honest(...)?.delay(staggerDelay(i))`
  yazıyor, yani Reduce Motion açıkken gecikme duruyor. Başka bir yüzey, bu turda
  dokunulmadı; bu kart o deseni tekrar etmiyor.)*
* Dönüş kartı: seremoni yok, kart **anında** görünür ve sayı okunur.
* Hiçbir hâlde bilgi kaybı yok — Reduce Motion **daha az gösteri**, **aynı
  gerçek**.

### 6.5 Kutlama yönlendirmesi

Dönüş kartı **achievement host**’a bağlanır (izole overlay + izole ses =
gürültü). `omegatsuResult` açıkken **kuyruğa girer**, üstüne binmez —
overlay-exclusion kuralı. Tek seremoni yasası: bir ekran girişinde `.ceremony`
sınıfı en fazla bir tanedir; bu kart onu **dönüş anında** kullanır, açılışta
kullanmaz.

⚠ LFA’nın **tap zone**’una hiçbir jest eklenmez; hattın hiçbir parçası
`LFAPlayView` içine girmez.

---

## 7. Almadıklarımız (gerekçeli)

| Kod | Referanstaki hâl | Niye almadık |
|---|---|---|
| `SURE_SATISI` | süre kısaltan jeton ayrı mağaza sekmesi | *erteleme kolaylığı satılamaz* — mekanikte **zaman yok**, sayaç var |
| `HEMEN_BITIR` | “hemen bitir” paketi | bedeli kaldırmak kararı kaldırır |
| `EK_SLOT_SATISI` | ek slot satın alınır | paralel kapasite = kazanılmamış hız |
| `TAVAN_SATISI` | depo/tavan yükseltmesi | tavanı satmak yokluğu satmaktır |
| `KAYBEDIYORSUN_DILI` | dolan tavanda geri sayan kırmızı uyarı | `tycoon.service.ts`in kendi kararı: *capped bir aciliyet kaldıracı değildir* |
| `IP_ADLARI` | tesis adları · izometrik üs · birim sekmeleri | özel ad/ikonografi/sahne asla taşınmaz |

Alınan tek şey **mekanizma**: *sahadan çekilen birim orana dönüşür.*

---

## 8. Nöbet ve mutasyon

`tests/sefer/sefer-hatti.test.ts` — **39 test · 10 yasa**
S1 kanalsız içerik yok · S1b karanlık kanala yaslanma yok · S2 yalnız kazanılmış
parça girer (fail-closed) · S3 süre satılmaz · S3b mekanikte fiyat yok ·
S4 tavan büyümez · S4b kademe eşikleri refinement ile değerle bağlı ·
S5 LFA pasifi donuk · S6 tek yuvarlama/tam sayı · S6b ara çarpım güvenli ·
S7 kazanılan ≠ satın alınan · S8 sahte aciliyet yok · S9 getiri üç kazanılmış
girdiden türer · S10 EN kanonik + TR parite.

**Mutasyon koşusu** (`python3 tools/sefer/sefer_mutasyon.py`, defter diske
yazılır): M0 yeşil · **6 mutasyonun 6’sı kendi yasasını kırdı** · kontrol yeşil
kaldı.

| Mutasyon | Kırdığı yasa | Sonuç |
|---|---|---|
| M1 satın alınmış parça girebilsin | S2 (+S7) | KIRMIZI ✓ |
| M2 tavan 12 → 24 | S4 | KIRMIZI ✓ |
| M3 adım adım yuvarla | S6 | KIRMIZI ✓ |
| M4a kanal kanıtını boşalt | S1 | KIRMIZI ✓ |
| M4b karanlık kanala yaslan (**tipi genişleterek**) | S1b | KIRMIZI ✓ |
| M5 “son şans” baskısı ekle | S8 | KIRMIZI ✓ |
| KONTROL lore’u yeniden yaz | — | YEŞİL ✓ |

Defterde **hangi testin** kırıldığı adıyla yazılıdır — “kırmızı yandı” yetmez,
mutasyonun **kendi** yasasını kırdığı görünmelidir.

---

## 9. Kalan — bu turda ÜRETİLMEDİ

1. **Kalıcılık (Prisma modeli + migration).** `SeferGorevi` (userId ·
   userItemId · saat · baslangicAt · donusAt · toplandiAt · kirilimJson) ve
   sefer süresince `UserItemEquipment` kilidi. Para yazan bir servis
   yazılmadı — bu tur **saf kural + içerik** üretti; yazma yolu ayrı bir iniş
   ister (idempotency: aynı sefer iki kez toplanamaz — `feedback_idempotency_kapsami`
   dersi: anahtar **kullanıcı+sefer** başınadır, satır başına değil).
2. **iOS `seferCard`** (SwiftUI). Yerleşim/hareket/erişilebilirlik bu belgede
   yazılı; kod yazılmadı çünkü cihazda ölçüm alınmadan görsel maliyet
   eklenmiyor ve bu koşuda başka ajanlar iOS yüzeylerinde çalışıyor.
3. 🅿 **PARK-READER — LFA pasif ORANINI yükseltmek.** Kalibrasyon bu turda
   **yalnız sefer katmanının** oranını yükseltiyor. `P1X_PER_HOUR`’a dokunmak
   LFA’nın donuk pasif mekaniğini değiştirir ⇒ Reader’ın veto kapısı. Kilit
   sessizce delinmedi.
