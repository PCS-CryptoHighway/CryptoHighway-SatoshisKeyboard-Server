# KÜL RAFI — THE ASH SHELF

**Tür:** yeni sistem · **Kanal:** LFA drop (CANLI, bayraksız) · **Tarih:** 2026-09-10
**Durum:** içerik + hareket + UX ÜRETİLDİ · `SPLIT` ayağı ŞEMA ŞARTINDA PARK

> **İlke.** Hiçbir düşüş ölü değildir. Mükerrer kopya bir hayal kırıklığı
> değil bir KAYITTIR — o parçanın yanına DÖNDÜĞÜNÜN kaydı.
> **Raf enderliği ödemez, DÖNÜŞÜ öder.**

Makine okunur bildirim: `src/content/kul-rafi/kul-rafi.icerik.ts`
Nöbet: `tests/icerik/kul-rafi-nobet.test.ts` (8 yasa · 30 iddia)
Mutasyon karnesi: `tools/nobet/kul-rafi-mutasyon-karnesi.txt`

---

## 0. ADAY TASARIMDAN AYRILDIĞIM TEK NOKTA (ve niye)

Aday, külü **"yalnız zaten var olan sarflara (Copy Scroll / Boost Scroll)"**
çevirmek istiyordu. **Bu yol terk edildi.** Ölçüm:

| kanıt | sonuç |
|---|---|
| `src/seed/packdefinition.seed.json` | BOOST ×3 + COPY ×1 kayıt — **nakit paketlerinde satılıyor** |
| `subscription-grant.service.ts:255-267` | ikisi de `origin: 'PURCHASE'` damgasıyla abonelikte teslim |
| `tier-grant.config.ts` | `boostScrolls` 2/3/5/10/15 · `copyScrolls` 1/3/5/8 |

Ücretsiz bir musluk **doğrudan bir SKU'ya** akardı. Adayın *"yeni para birimi
doğmaz"* cümlesi **sonuçta yanlış** olurdu: yeni birim doğmuyor ama satılan
bir malın bedava ikizi doğuyor. Üstelik o yüzey **çakışma listesinde**
("Sunucu: Boost Scroll ekonomisi").

**Yerine konan:** külün **sarf hedefi YOKTUR.** `KUL_SINKI.sarfKodu = null`.
Kül hiçbir `itemCode`'a akmaz. Nöbet **YASA-3** bunu çiviliyor ve mutasyon
**M1** (sarfKodu → `REFINEMENT_BOOST_SCROLL`) nöbeti kırıyor.

---

## 1. NE OLDUĞU — tek cümle

> Kül, bir mükerrer kopyanın bıraktığı şeydir; **geldiği parçanın yanında
> kalır** ve yalnız o parçanın **kendi kozmetik izini** ilerletir.

Bu tek cümle üç kapıyı birden kapatıyor:

| kapı | niye kapalı |
|---|---|
| **Dismissal Shop döngüsü** | Kül hiçbir şeye çevrilemez ⇒ satın alacak bir şey yok |
| **Ters yön / arbitraj rayı** | Fungible olmayan şeyin ters yönü **tanımsızdır** |
| **"Zorluk satılır"** | Külü satmak, mükerrer düşüşü satmak demektir; düşüş yalnız LFA'dan gelir |

**Fungibility mimarideki günahtır.** Referansta toz hesap geneli ve
takas edilebilirdir — ray tam orada doğar. Kül parçaya bağlı kaldığı sürece
takas edilecek, aklanacak, ters çevrilecek **bir şey yoktur.**

---

## 2. İÇERİK

### 2.1 Adlar (EN kanonik · TR paritesi)

| kimlik | EN | TR |
|---|---|---|
| sistem | **ASH SHELF** | KÜL RAFI |
| madde | **Ash** | Kül |
| eşik | **Ash Threshold** | Kül Eşiği |
| iz | **Ash Mark** | Kül İzi |
| kapı 1 | **KEEP** | SAKLA |
| kapı 2 | **SPLIT** | BÖL |
| kapı 3 | **SACRIFICE** | KUR |

⚠ **`SACRIFICE` yeni bir ad değildir** — `refinement.service.ts`'in canlı
sözlüğüdür (`'Sacrifice must be the same item type'`). Yaşayan bir mekaniğe
ikinci bir ad takmak sözlüğü böler; kanon adı **Quantum Reforge**'dur ve o
sunağın kurbanı `SACRIFICE` olarak kalır.

### 2.2 Oyuncu metinleri

**Başlık:** `ASH SHELF` / `KÜL RAFI`

**Tanım satırı:**
> EN — *Every duplicate you own, counted. Nothing here is dead.*
> TR — *Sahip olduğun her mükerrer kopya, sayılmış. Burada ölü hiçbir şey yok.*

**Kül nedir (info):**
> EN — *Ash is what a duplicate leaves when you let it go. It stays with the
> piece it came from. It is not currency: it cannot be bought, sold, traded,
> or moved to another piece.*
> TR — *Kül, bir mükerrer kopyanın bıraktığı şeydir. Geldiği parçanın yanında
> kalır. Para birimi değildir: alınamaz, satılamaz, takas edilemez, başka bir
> parçaya taşınamaz.*

**Boş durum** (raf boşken — teaser YOK, geri sayım YOK):
> EN — *NOTHING DOUBLED YET. The shelf fills from LFA drops: when a piece you
> already own falls again, it lands here. **There is nothing you can buy that
> makes this happen sooner.***
> TR — *HENÜZ İKİNCİSİ GELMEDİ. Raf LFA düşüşlerinden dolar: zaten sahip
> olduğun bir parça yeniden düşerse buraya iner. **Bunu öne çekecek satın
> alınabilir hiçbir şey yok.***

Son cümle bir süs değil: bu rafın **varoluş şartını** oyuncuya açık ediyor.

### 2.3 Lore

> The shelf was not built for treasures. It was built for the second one, and
> the third, and the ninth: the pieces that arrive after you already know
> their weight. A first drop teaches you what a thing is. Every one after
> teaches you what you are, which is someone who was still at the keyboard.
> The shelf keeps no secrets and offers no shortcuts. It only counts, and
> counting is enough.

TR paritesi bildirimde (`METINLER` → `lore`).

### 2.4 Mantra — KAZANILIR, satılmaz

Kanal: `MantraVault.earnable` (iOS `Utils/MantraVault.swift`). O dosyanın
kendi kuralı: *"mantralar ASLA satılmaz — yalnız deterministik
milestone'larla KAZANILIR"*. Kanal **hazır ve canlı**.

```
id:       ash
text:     "You did not get it again. You came back again. — The Reader"
earnedBy: "27 ash on a single piece"
```

**DİL [K-BLOK] — BİLEREK ÇEVRİLMEZ.** `— The Reader` imzalı kazanılmış
mantra; ustanın sesi tek dilde konuşur (`MantraVault` 2026-08-10 kararı,
denetim "çevrilmemiş" derse REDDEDİLİR).

Register kanıtı — komşuları: *"Stillness is speed."* · *"Middle of the cycle.
Stay."* · *"Movement breeds certainty."* Yeni satır aynı ölçüde: iki kısa
cümle, sakinleştirme yok, ve mükerrer düşüşü **şans** olmaktan çıkarıp
**dönüş** yapıyor.

### 2.5 Veri tablosu — KÜL (bozulan bir kopya başına)

| kademe | kül | düşüş tabanı (`lfa.config.ts`) |
|---|---|---|
| Normal | **1** | .0999 |
| Paragon | **2** | .0099 |
| Ancient | **3** | .0009 |
| Primal | **4** | .00009 |

**Zar YOK. Aralık YOK. Kota YOK. İlan edilmiş, sabit.**

**Oranın gerekçesi (ÖLÇÜM DEĞİL — BEYAN, ve öyle damgalıdır).** Düşüş
tabanları 10'ar kat ayrışıyor; tablo o ayrımı **bilerek taşımıyor.**
40× bir Primal katsayısı rafı *"şanslıysan atla"* düğmesine çevirirdi;
düz bir tablo ise mükerrer Primal'ın gerçekten daha pahalıya geldiğini
inkâr ederdi. **Kademe başına +1 en küçük dürüst kabuldür.**

### 2.6 Eşikler (parça başına — hesap geneli DEĞİL)

| kül | EN | TR | cümle |
|---|---|---|---|
| **3** | MARKED | İŞARETLİ | *You have held this piece more than once.* |
| **9** | TEMPERED | SU VERİLMİŞ | *It stopped surprising you. You kept going anyway.* |
| **27** | KEPT | KALAN | *You never needed another one. You never let this one go.* + mantra |

🔴 **KALİBRASYON PARK-OLCUM.** Bu üç sayının gerçek oyuncuya kaç seansta denk
düştüğü **bugün ölçülemez**: `src/logs/` içindeki 668 `DROP ROLLED` satırının
**hepsi test koşumu** (kullanıcılar `tmew001lfa`/`tmew002flag`/`tmew003drop`,
combo sabit `1000`, tier dizesi `"Common"` — bu dize kaynakta **hiçbir yerde
yok**), `🎁 … granted to …` grant satırı **SIFIR**. Tek bir gerçek oyuncu
düşüşü kayıtlı değil. **Şekil karara bağlandı, SAYILAR ilk prod telemetride
yeniden bakılır.** Gün/seans tahmini vermiyorum — uydurma olurdu.

---

## 3. ÜÇ KAPI — seans sonu kararı

| kapı | ne yapar | durum | token |
|---|---|---|---|
| **KEEP** | Satır yerinde kalır. Hiçbir şey harcanmaz. Varsayılan. | 🟢 CANLI | `brandGold` |
| **SPLIT** | Bir mükerrer kopya bu parçanın külüne dönüşür. **Son kopya asla.** | 🔴 PARK | `brandGold` |
| **SACRIFICE** | Mükerrer kopyayı sunakta aynı parçaya ver. | 🟢 CANLI | `textSecondary` |

**`SACRIFICE` niye ALTIN GİYMEZ:** o kapı **Gold harcıyor**
(`refinement.service.ts:472` `burnItem(tx, userGold.id, goldCost)`) ve Gold
nakit paketlerinde satılıyor. Nakit komşusu bir kapı altın giyerse oyuncu
*"kazandım"* ile *"ödedim"*i **aynı sarıda** görür. Nöbet **YASA-2** bunu
çiviliyor; mutasyon **M7** (SACRIFICE → `brandGold`) nöbeti kırıyor.

**`SPLIT` kapalı ama GİZLİ DEĞİL.** Sebep oyuncuya yazılı gösterilir:
> *SPLIT is not open. We cannot yet tell which copy in a stack came from a
> purchase and which one you earned, and we will not burn a copy we cannot name.*

Gizlemek bu depoda yasak (*zorluk gizlenemez*); **sebebini yazmak** dürüst
hâlidir. Nöbet **YASA-8**: PARK olan her kapı ≥20 karakterlik yazılı sebep
taşır, CANLI kapı sebep taşıyamaz (park etiketi süs olamaz).

---

## 4. HAREKET / EFEKT

### 4.1 GÖNDERİLEBİLİR HÂL — yeni kare maliyeti YOK

| an | token | süre | animasyon özellikleri |
|---|---|---|---|
| Raf açılışı — satır varışı | `RDLMotion.reveal` + `staggerDelay(i)` | 0.22 s (+ ≤0.21 s kademe) | `opacity` + `offset(y)` |
| Eşik geçildi — iz varışı | `RDLMotion.arrive` | 0.45 s | `opacity` + `foregroundStyle` |
| Kapı basılı-bırak | `RDLMotion.tapIn` / `tapOut` | 0.08 s / spring | `scale` |

**KARE BÜTÇESİ — neye dayanarak.** Ana iş parçacığı bütçesi 8.33 ms
(120 Hz ProMotion, iPhone Air taban). Bu spec **yeni kare-başına iş
EKLEMİYOR** ve dayanak **ANALOJİDİR, profil koşumu DEĞİLDİR** — bunu açıkça
söylüyorum:

- Animasyonlanan özellik kümesi (`opacity` + `offset` + `foregroundStyle`)
  **bugün gönderilen** `PulseMark` varışıyla **aynı sınıftır**.
- `Canvas` YOK · `TimelineView` YOK · parçacık yayıcısı YOK ·
  `repeatForever` YOK · **`shadow(radius:)` animasyonu YOK** (bu son madde
  bilerek: gölge yarıçapını animasyonlamak listede en pahalı kalemdir).
- Aynı anda hareket eden satır sayısı `RDLMotion.staggerCap` = **6** ile
  tavanlı; kademe (0.035 × 6 = 210 ms) panelin kendi 0.34 s yayının
  **İÇİNDE** biter → iki animasyon değil **tek jest**.

⚠ `RDLMotion.akici(...)` `FrameRatePump.iste(0.45)` çağırır — yani 120 Hz
**talep eder** ve bu ölçülebilir bir pil/termal maliyettir. **Kural:** `akici`
raf açılışında **bir kez**, yalnız **iz varışında** kullanılır. Satır
varışları `RDLMotion.honest(.reveal)` ile gider. Liste kaydırmasında frame
pump **asla** tetiklenmez.

### 4.2 PARK-OLCUM — kor/ember parçacıkları

Cazip olan: rafın arkasında sürüklenen kül zerreleri (`TimelineView` +
`Canvas`). **PARK EDİLDİ.** Cihaz profili olmadan ms rakamı verilemez ve bu
depo bugün üç ayrı kalemde aynı kararı verdi: **taban ölçümü yokken görsel
maliyet eklenmez.**

**Yerine konan (0 maliyet, aynı anlam):** iz kademesi başına **bir adım
kalınlaşan statik `brandGold` saç teli** (hairline). Hareket yok, çizim yok,
anlam aynı: raf doldukça çizgi güçlenir.

**Park açılırsa ŞARTLARI (şimdiden yazılı):** `repeatForever` kullanan her
animasyon `.onDisappear` ile durur **ve** `.transaction { $0.disablesAnimations = true }`
ile snap eder; açılıştan önce cihazda kare ölçümü basılır.

### 4.3 REDUCE MOTION — boşluk değil, DÜRÜST HÂL

Her şey `RDLMotion.honest(...)` kapısından geçer.

| Reduce Motion AÇIK | ne görünür |
|---|---|
| Satır varışı | 0.12 s çapraz-geçiş, **kademe gecikmesi atlanır** — hepsi birlikte gelir |
| İz varışı | `travel: false` ile geçirilir ⇒ **kendi süresini korur**; iz tam güçte `brandGold` ile **oturur** |
| Kor/hairline | statik hairline zaten hareketsiz — **fark yok** |

**Ödül kısılmaz, yalnız YOL ALAN kısım kısılır.** Reduce Motion açan oyuncu
daha az kutlama değil, daha az seyahat görür. (HIG ayrımı budur ve
`RDLMotion.honest` zaten o ayrımı taşıyor.)

### 4.4 Kutlama grameri

`KEPT` eşiği bir kutlamadır ve **achievement host'a** bağlanır
(PnLCelebrationOverlay DNA'sı kanon). **İzole ses YOK** — izole ses
clutter'dır. Overlay `omegatsuResult` gating'i taşır.

### 4.5 LFA'ya temas

**SIFIR.** Tap zone'a gesture eklenmez. Combo/drop/tier/sıralama/quantum/pasif
**okunmaz bile değiştirilmez** — raf yalnız `UserItem.quantity`'nin zaten
ürettiği sonucu **okur**. Sistem LFA'nın **ETRAFINA** kurulur, içine değil.

---

## 5. UX

### 5.1 Yüzey ve dokunuş

**Yüzey:** `Profile › Inventory › ASH SHELF`
(`View/Main/Profile/ProfileSubViews/Inventory.swift` altında yeni bir hedef)

| yol | dokunuş |
|---|---|
| Profile sekmesi → Inventory → Ash Shelf | **3** |
| Mükerrer sayısını GÖRMEK (envanter kutucuğundaki `×4` rozeti) | **0 ek dokunuş** |

⚠ **Quantum Reforge ekranlarına bağlanmadı.** "Reforge bedel/getiri ekranları"
çakışma listesinde (başka ajan orada). Raf **kendi hedefidir**; sunağa bağlama
tek satırlık bir `NavigationLink`tir ve o satır **çakışma bitince** atılır.

### 5.2 Boş durum

Raf boşken **teaser değil, ölçü** gösterilir: 2.2'deki boş-durum metni +
oyuncunun **kaç farklı parçaya sahip olduğu** (havuz 22, kimlik hattı sayılmaz).
Geri sayım yok · "yakında" yok · "son şans" yok. Nöbet **YASA-6** 24 yasak kalıbı tarıyor; mutasyon **M5** (`ASH SHELF — LAST CHANCE`) nöbeti kırıyor.

### 5.3 Erişilebilirlik

- **Hedef alanı:** satır 56 pt · üç kapı butonu **en az 44 pt** yükseklik.
- **VoiceOver:** satır `.accessibilityAddTraits(.isButton)` taşır ve
  *"Chaos Blade, 4 copies, 3 ash, MARKED"* okur — **tap jesti DÜĞME der.**
- **Kapalı SPLIT** `.accessibilityHint` ile **sebebini söyler**; yalnız
  griye boyanmış bir düğme ekran okuyucuya *"niye"* demez.
- Kül sayısı `.accessibilityLabel`da **rakamla** okunur, ikonla değil.

### 5.4 Kazanılan ≠ satın alınan — somut token ayrımı

| ne | token | niye |
|---|---|---|
| Kül sayısı · iz rozeti · MARKED/TEMPERED/KEPT | **`brandGold`** (`Color.brandGold` = `FFD700`) | yalnız oynayarak birikir |
| `SACRIFICE` kapısı · Gold bedeli · paket rozetleri | **`textSecondary`** (nötr) | satın alınabilir kaynağa dokunur |

İki küme **kesişmez** ve nöbet **YASA-2** kesişimi sınar.

### 5.5 Aciliyet

**Yok.** Kül oranı sabit · ilan edilmiş · **kotasız**. Tezgâh yok, yenilenme
penceresi yok, "günlük 0/1" yok. Referanstaki *"22 gün, 6 saatte bir yenilenen
tezgâh"* + *"Daily Purchase Limit 0/1 SOLD OUT"* dili **alınmadı** — kıtlık
ancak kurallar şeffafsa statüdür ve burada kural tek satır: **çok gördüysen
çok dönmüşsündür.**

---

## 6. KOPYALANMAYACAKLAR — neyi ALMADIK, NİYE

| almadığımız | gerekçe |
|---|---|
| **Dismissal Shop döngüsü** (*fazlanı dağıt, parasıyla yeni parça al*) | Çekiliş besleyicisidir. Kül **hiçbir şeye** çevrilmez — kimliğe/koleksiyona asla. |
| **Yenilenen tezgâh + "SOLD OUT" kotası** | Sahte kıtlık dili. Kül oranı sabit, ilan edilmiş, kotasız. |
| **Ters yön** (*sandık ver → kristal al*) | Çift yön arbitraj rayıdır ve nakit→emek aklamasının kapısıdır. Fungible olmayan külde ters yön **tanımsızdır**. |
| **Kimlik parçalarının bozulması** | Kozmetik mülkiyet kanıtı geri alınmaz. Muafiyet **TİPE** yazılır (§7-③). |
| Referansın özel isimleri (karakter/şehir/hamle/ikonografi) | IP alınmaz. Alınan tek şey **mekanizma ve ilke**: *fazlalığın bir çıkışı olmalı.* |

---

## 7. ÜRETİM ŞARTLARI — kod yazılmadan ÖNCE kapanacaklar

Aday brief üç kusur bildirmişti. **Üçünü de bağımsız doğruladım**; ikisinin
şeklini değiştirdim.

### ① SARF YOLU — **ÇÖZÜLDÜ** (tasarım değiştirilerek)
Kül artık hiçbir sarfa çevrilmiyor (`sarfKodu: null`). Kusur ortadan kalktı,
"ölçüm bekle" kalemi değil. Nöbet YASA-3 · mutasyon M1.

### ② KÖKEN AYIRT EDİLEMİYOR — **AÇIK · ŞEMA ŞARTI · `SPLIT` PARK**
`prisma/schema.prisma` → `UserItem @@unique([userId, itemId, level])`:
(item, seviye) başına **tek satır + `quantity`**. Yakma anında hangi kopyanın
yandığı **bilinemez**.

Ek ölçüm (adayda yoktu): `origin` gerçekten **PURCHASE'a kilitleniyor**
(`item.service.ts` `...(origin === 'PURCHASE' ? { origin: 'PURCHASE' } : {})`),
yani `origin === 'EARNED'` **nakit rayı temizliğini KANITLAR.** Ama **yetmez:**
`marketplace/engine/matching.engine.ts` Gold'la alınan kopyayı `origin: 'EARNED'`
yazıyor ve Gold nakit paketlerinde satılıyor ⇒ **nakit → Gold → "EARNED" kopya**
yolu açık. `acquisition` ise **YUKARI** çöküyor (1 düşüş + 39 Gold-alım yığını
`EARNED_DROP` okur) ⇒ fail-open.

**Somut şart (tek cümle):** benzersiz anahtar köken kovalarına ayrılmalı —
`@@unique([userId, itemId, level, origin, acquisition])`. O zaman `quantity`
kova başına **kesin** olur ve yakma yalnız `origin='EARNED' & acquisition='EARNED_DROP'`
kovasından yapılır. **Patlama yarıçapı:** `UserItem` satırı üreten **16 yer**
(`item.service.ts` başlığının kendi sayımı) + yapışkan-origin mantığı (kovalar
birleşmeyince gereksizleşir). **READER-EL değil, ÖLÇÜM/kod kalemi.**

Ayrıca `gildedAt`/`masteryCount`: `burnItem` son kopyada satırı **siliyor**
(`deleteMany({ id, quantity: 0 })`) ve `UserItemEquipment` `onDelete: Cascade`
taşıyor ⇒ satır ölürse yaldız da ölür (anayasa: *asla geri alınmaz*).
**Kural yazıldı:** `minYiginBoyutu: 2` · `minKalanKopya: 1` · kuşanılı ve
yaldızlı yığın listeye **hiç girmez**. Nöbet YASA-4 · mutasyon M2.

### ③ KİMLİK HATTI DÜŞÜŞ HAVUZUNDA — **AÇIK · doğrulandı**
`scripts/seed-bushido-line.ts` `consumable: false` + `resolveTieredDrop`
filtresi (`status:'ACTIVE', consumable:false, itemCode:{notIn:[GOLD,BOOST,COPY]}`)
⇒ `BUSHIDO_`/`TEMPEST_`/`TETSU_` **bugün düşebiliyor ve mükerrer olabiliyor.**

**Muafiyet TİPE yazılır, kod listesine değil** — `MUAFIYET.tipAlani =
'metadata.line'` · `muafTipDegeri = 'IDENTITY'` · `kodListesi = null`.
Elle yazılan bir kod listesi, listeye girmeyen canlı kardeş tipi **sessizce
muaf bırakır** ([[feedback_muhur_kapsami_tiptir]]). Nöbet YASA-7 · mutasyon M3.

### ④ TELEMETRİ — eşik kalibrasyonu için
Prod LFA drop telemetrisi **sıfır** (§2.6). Eşikler (3/9/27) ilk gerçek
veride yeniden bakılır. **Şekil kararı bunu beklemez, SAYI kararı bekler.**

---

## 8. KANAL KANITI (yeniden ölçüldü)

| ayak | kanıt |
|---|---|
| Mükerrer nerede doğuyor | `lfa.drop.ts` `resolveTieredDrop` (tanım :143) → `userItem.upsert({ update: { quantity: { increment: 1 } } })` |
| Çağrı | `lfa.socket.ts:241` `resolveDrop(userId, dropTier)` — `isOmegatsuTriggered` içinde |
| Bayrak | **YOK.** ⚠ Aday brief `FEATURE_FLAGS` diyor; **o ad bu depoda yok** — sabit `PHASE_FLAG_SEED` (`feature-flag.service.ts:31`). 17 anahtar sayıldı, `DROP`/`LFA_` **hiçbiri**. Sonuç değişmedi, **adı düzeltildi.** |
| Havuz | 22 non-consumable item + **15 kimlik parçası** (③ nedeniyle bugün havuzda) |
| Üçüncü ayak canlı | `refinement.service.ts` `'Sacrifice must be the same item type'` + `SACRIFICE_SAME_STACK` |

Nöbet bunları **rolüyle** ölçer: tanım ayrı, çağrı ayrı, yorumlar ayıklanır.
*"Sembol dosyada geçiyor mu"* sorusu **sorulmaz** — o soru kördür.

---

## 9. NÖBET KARNESİ

**M0: 30/30 yeşil.** 7 mutasyon · 7'si de **KENDİ** yasasını kırdı ·
KONTROL yeşil kaldı · dosya `TEMIZ` geri yüklendi.

| # | mutasyon | kırdığı yasa | sonuç |
|---|---|---|---|
| M1 | `sarfKodu` → `REFINEMENT_BOOST_SCROLL` | YASA-3 sink ücretli mala akmaz | 🔴 tuttu |
| M2 | `minYiginBoyutu` 2 → 1 | YASA-4 son kopya yakılmaz | 🔴 tuttu |
| M3 | muafiyet TİP → KOD_LISTESI | YASA-7 muafiyet tipe yazılır | 🔴 tuttu |
| M4 | `Primal` 4 → 1 | YASA-5 merdiven kesin artan | 🔴 tuttu |
| M5 | başlığa `— LAST CHANCE` | YASA-6 sahte aciliyet yok | 🔴 tuttu (+YASA-5: `chance` zar sözlüğünde) |
| M6 | kanal sembolü → uydurma `resolveAshDrop` | YASA-1 kanal CANLI olmalı | 🔴 tuttu |
| M7 | `SACRIFICE` token → `brandGold` | YASA-2 ücretli kapı altın giyemez | 🔴 tuttu |
| **KONTROL** | zararsız TR metin değişikliği | — | 🟢 **yeşil kaldı** |

KONTROL kritiktir: yeşil kalmasaydı bu bir kural nöbeti değil
*"her düzenleme kırmızı"* makinesi olurdu.

Koşum: `bash tools/nobet/kul-rafi-mutasyon.sh`
Yedek **diske** yazılır (`tools/nobet/kul-rafi.icerik.ts.YEDEK`) — `finally`
öldürülen süreçte koşmaz.
