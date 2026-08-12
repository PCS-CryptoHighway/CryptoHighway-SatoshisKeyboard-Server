<!-- ÜRETİM: strategic-marketing + ai-automation-core skilleri, 4 tasarım merceği (kozmetik/kimlik · sezon/ilerleme · abonelik mimarisi · kapasite/hizmet/sosyal) + 3 jüri (hüküm · kod fizibilitesi · gelir matematiği) + hasım sentez. 2026-08-10. -->

# SATILAN HER ŞEY — KÖKEN, HÜKÜM, KATALOG

## §-1. THE READER'IN SORUSUNUN CEVABI: KİM KARAR VERDİ?

> *"consumable ya da non consumable olup olmayacagina / kac para ne satilacagina / bizde olmasa bile satilmasi gereken seylere / oyunun satilan iceriklerine kim karar verdi hangi olcude ayarlandi / skiller calisti mi"*

**Dürüst cevap: bugüne kadar HAYIR — skiller yalnız COPY'yi üretti, ÜRÜNÜ değil.**

| Ne | Kim/ne zaman karar verdi | Yazılı gerekçe |
|---|---|---|
| Gold merdiveni 1.000 / 5.000 / 25.000 | `topup.seed.json` — 2025-09-23 placeholder iskeleti (USD/PCS 100-500), 2026-04-11'de üzerine yazıldı | **YOK** (repo genelinde ekonomi gerekçe dokümanı: 0 sonuç) |
| Abonelik grant tablosu (4 kademe içeriği) | `tier-grant.config.ts` — 2026-04-24 | Dosyanın KENDİ itirafı: 9 satırın 7'si *"linear/geometric extrapolation"* |
| Sezon şeridi 7.800 / 17.400 | `seed-season.ts` — 2026-07-21 | **VAR** — tek deterministik formül; kataloğun tek türetilebilir sayısı |
| Consumable / Non-Consumable tipleri | Bu oturumda, ad-hoc (ASC girişi sırasında) | Sonradan denetlendi: **11/11 doğru** |
| Ürün metinleri (11 ürün, EN+TR) | strategic-marketing skill koşusu — 2026-08-09/10 | VAR, hasım-denetimli |

Bu doküman o boşluğu kapatır: **ürünün kendisi ilk kez skill yargısından geçti.**

---

# NİHAİ SATIŞ KATALOĞU + YOL HARİTASI
**CryptoHighway · Aşama-5 · 2026-08-10 · karar dokümanı**

> **Belgenin tek hükmü:** Yeni bir ürün eklemeden önce **bugün sattıklarımızın fiyatı doğru olmalı.** Pazar zahmetsizlik satıyor; biz bedeli satıyoruz — ama bugün mağazamız "378 günlük grind'i atla" diyor, aboneliğimiz LFA sıralama skorunu satıyor ve onboarding'imiz doğru olmayan bir cümle yazıyor. Katalog bu üç yalan kapanana kadar büyümez. Bozuk bir ürünün fiyatını tasarlamak, hiç tasarlamamaktan kötüdür.

---

## §0. SENTEZİN ÜÇ DÜZELTMESİ (dört mercek ve üç jüri bunları kaçırdı — kodda doğruladım)

**D1 — FİYAT ÇELİŞKİSİ ÇÖZÜLDÜ. Kanonik olan ASC, bayat olan yerel `.storekit`.**
Üç jüri de "Premium $1.99 mı $4.99 mu, Pro $8.99 mu $14.99 mu" çelişkisini açık bıraktı. Cevap:
- `docs/asc-product-metadata.md:11,85,152,221` → Tier 2 = **$1.99** (Premium) · Tier 9 = **$8.99** (Pro) · Tier 45 = $44.99 (Ultimate) · Tier 1 = $0.99 (Basic)
- `scripts/backfill-store-prices.ts:23-25` → aynı: premium 1.99, pro 8.99, ultimate 44.99
- `CryptoHighway/CryptoHighway.storekit` **ve** `CryptoHighwaySynced.storekit` → premium **4.99**, pro **14.99**

Yani **brief doğru, yerel StoreKit dosyaları yanlış.** Sonuç: bugün yapılan her lokal StoreKit testi yanlış fiyatla koşuyor ve her QA/screenshot yanlış rakam gösterebilir. Bu bir ürün kararı değil, **bir kirlilik** — submission öncesi düzeltilir.

**D2 — NAME LADDER ZATEN CANLI. İki jürinin 1 numaralı seçimi bayat.**
Jüriler "kodu yazılmış, karanlık, tek bir flag'i açılacak" dedi. Gerçek: `IDENTITY_CLAIM_ENABLED=true %100` **2026-08-09 23:30'da açıldı** (canlı rapor) ve iOS yüzeyi mevcut: `Components/Identity/IdentityClaimSheet.swift` (THE NAMING / RENAME, `renameCost` okuyor), `IdentityClaimCeremonyHost.swift`, `ViewModel/IdentityClaimViewModel.swift`, `Service/BackendService/IdentityClaimService.swift`, `AccountInfo.swift:52`. Ürün **satılıyor**. Kalan iş "aç" değil, **ölç**: kaç isim töreni, kaç ücretli rename, hangi basamak.

**D3 — GOLD MERDİVENİNİN ORTA BASAMAĞI NEGATİF DEĞERDE (yeni bulgu).**
`$0.99 = 1.000` (1.010 Gold/$) · `$4.99 = 5.000` (**1.002** Gold/$) · `$9.99 = 25.000` (2.503 Gold/$).
**5 × $0.99 = $4.95 karşılığı 5.000 Gold.** Yani orta basamak, beş tek paket almaktan **4 sent pahalı** ve tek kuruş fazla Gold vermiyor. Merdiven monoton değil: 1.010 → 1.002 → 2.503. Bu, "Gold merdiveni tutarlı mı" sorusunun kanıtlı cevabıdır: **hayır, orta basamak ölü.**

> ✅ **KAPANDI — 2026-08-12 (K6 uygulandı, prod doğrulandı).** Orta basamak
> `5.000 → 7.500` yazıldı (`scripts/apply-gold-ladder-k6.ts`, `ALLOW_WRITE=1`).
> Canlı merdiven: **1.010 → 1.503 → 2.503 Gold/$** — monoton.
> Yukarıdaki paragraf **tarihî teşhis** olarak korunur (kararın gerekçe kaydı);
> güncel rakam için bu notu esas al.
> **İkinci kırık, aynı gün bulundu ve kapatıldı:** sunucu 7.500 verirken
> vitrin metinleri hâlâ "5.000 Gold" diyordu — iki `.storekit` dosyası ve
> `docs/asc-product-metadata.md` §6. Oyuncu uygulama kartında 7.500 görüp
> **Apple'ın ödeme onay sayfasında 5.000** okuyordu. Üçü de 7.500'e hizalandı.
> Aynı geçişte doğrulanamayan iki iddia da düştü: `"Popüler"` (hangi paketin
> çok sattığına dair veri yok) ve `"5x bonus"` (gerçek kur farkı 2,5×) →
> yerlerine merdivenin kendisinden türeyen ölçülebilir cümleler kondu.

---

## §1. KABUL EDİLEN KATALOG

Üç sınıf anayasası (yamyamlığı yapısal olarak imkânsız kılar, katalogda kalıcı kural):
**Abonelik = RİTİM** (süren) · **Pass = SEZON PARKURU** (biten) · **Pack/Gold = ACELE** (tek atış). Hiçbir ürün diğerinin işini satmaz. **Bir fiyat bandında bir ürün.**
İki defter: **DEFTER A** = `Item` (kazanılır ya da **Gold** ile alınır) · **DEFTER B** = `Regalia` (yeni tablo, **USD**, `Item` DEĞİL → drop havuzuna giremez, pazarda listelenemez, unvana sayılmaz, yaldızlanamaz, skora dokunamaz).

---

### K1 · HIGHWAY PASS · PREMIUM — sözleşme onarımı
- **Tip / Fiyat:** mevcut non-consumable SKU (`com.cryptohighway.pack.hpremium.s1`) · **$4.99 — fiyat değişmez, sözleşme değişir**
- **Birebir içerik:** 50 tier premium şerit (17.400 Gold: 40×250 + 9×600 + tier50 2.000) + 11 Boost Scroll + 8 Copy Scroll + ITM_001. **YENİ:** satın alınan şeritte kazanılmış ama claim edilmemiş tier'lar sezon bittikten sonra da **sonsuza dek** claim edilebilir; HXP sezona bağlı kalır.
- **Satış vaadi:** *"Aldığın şerit kapanmaz. Kazandığın mil seninle kalır — HXP sezonla biter, kazanç bitmez."*
- **Kanon:** P1X yapısal olarak imkânsız (`SeasonRewardTier`'da alan yok) · tier atlaması yok · sahte kıtlık yok (`endsAt` sunucudan). **Uyarı:** şeritteki scroll'lar forge başarısı → item level → çarpan hattı üzerinden **dolaylı tempo** taşır; bu yüzden bu ürünün copy'sinde "pay-to-win yok" cümlesi **yazılamaz** (Sezon 2'de scroll'lar premium şeritten çıkar).
- **Kod işi:** **S** — `season.service.ts:277` `claimReward`'a arşiv dalı + `getSeasonHome` arşiv modu + `HighwayPassView.swift:730` copy. Migration YOK, yeni SKU YOK, ASC işi YOK.
- **Aciliyet:** Sezon 1 **19 Ağustos'ta bitiyor (9 gün).** Bu onarım inmezse ilk ödeyen müşterinin kazandığı ödül **yanar.** Katalogdaki en acil kalem budur.

### K2 · İLK AY — GİRİŞ TEKLİFİ
- **Tip / Fiyat:** StoreKit introductory offer (pay-up-front), hesap başına bir kez · **$2.99 ilk ay**, sonra kademe fiyatı
- **Birebir içerik:** bağlandığı kademenin tam içeriği, 30 gün. İndirim değil, **ücretli filtre**.
- **Satış vaadi:** *"İlk ay — 30 gün, 30 damla. Bedelini biz düşürdük; katılımı sen ödeyeceksin."*
- **Kanon:** sahte aciliyet yok (süresiz açık) · sahte çıpa yok (fiyatı Apple beyan eder) · zahmetsizlik dili yok.
- **Kod işi:** **XS** — backend'de sıfır yeni iş (`FIRST_PURCHASE` dalı değişmez; imzalı transaction productId eşleşmesi intro'da da geçerli). Tamamen ASC/StoreKit konfigürasyonu + iOS'ta intro fiyatını okuma.
- **Bağlanma kuralı:** $0.99/$1.99 bandına $2.99'luk bir intro **sığmaz.** Göç sonrası **ritim kademesine ($4.99)**; göç beklenmeyecekse bugünkü **Pro'ya ($8.99)** — ama yalnız master-item sızıntısı söküldükten sonra.

### K3 · THE PATRON'S MARK — HÂMİ NİŞANI
- **Tip / Fiyat:** non-consumable IAP · **$7.99** (Deep Rock Galactic Supporter Upgrade ile birebir aynı fiyat ve çerçeve)
- **Birebir içerik:** (1) leaderboard satırında adın yanında **çelik** PATRON nişanı — brandGold **ASLA**; (2) profilde tarihli kalıcı tek satır ("Işıkları açık tuttu · 2026-08"); (3) hâmiler listesinde yer (oyuncunun tercihi). **İÇERMEZ, paywall'a birebir yazılır:** sıfır Gold, sıfır item, sıfır P1X, sıfır perk, sıfır drop/APS/combo, sıfır leaderboard puanı, sıfır Order katkısı.
- **Satış vaadi:** *"Bu, oyunda hiçbir şey satın almaz. Oyunu satın alır."*
- **Kanon:** doktrin değil, Order'a sokmaz, asla yaldızlanmaz (yaldız yalnız takılıyken 25 Omegatsu). Renk yasası kodun kendi kuralı: kazanılan altın, satın alınan çelik. **Seyirci testini geçen tek yeni ürün** — leaderboard satırı bugün de herkese görünüyor (vitrin görünmüyor).
- **Kod işi:** **S/M** — `User.patronAt` tek kolon (item DEĞİL → drop havuzu ve pazar yapısal olarak kapalı) + PACK grant kancası + `leaderboard.service.ts:399-440` kozmetik batch'ine tek alan + iOS satır rozeti + **storefront-guard kaydı**.

### K4 · THE MOUNT — KAİDE (kozmetik tezinin tek değişkenli testi)
- **Tip / Fiyat:** non-consumable, **DEFTER B regalia** · **$1.99** *(cosmetic mercek $0.99 önerdi; $0.99 bandında zaten üç ürün var — `gold_tier_1`, `pack.starter099`, `sub.basic`. Band hijyeni son doları yener; $1.99 mevcut bir ASC kademesidir, yeni kademe açılmaz.)*
- **Birebir içerik:** avatarın çevresinde dövülmüş-çelik halka + 1pt nameplate cetveli; halka kuşanılan doktrinin aksanına **otomatik** döner; doktrin yoksa **boş ve görünür şekilde boş** kalır. Metin yok, unvan yok, sayı yok.
- **Satış vaadi:** *"Çerçeveyi satın alırsın. İçini oyun doldurur."*
- **Kanon:** kanonun fiziksel hâli. brandGold yasak; `Item` değil → drop havuzuna giremez, pazarda satılamaz, unvana sayılmaz.
- **Kod işi:** **M** — `Regalia` + `UserRegalia` tabloları (repo genelinde "regalia" = **0 eşleşme**, sıfırdan) + `PackDefinition.regaliaJson` + grant dalı + guard surface + `Avatar.swift` overlay + leaderboard DTO alanı + **11 çağrı yerine parametre** (merceğin "tek dosya" iddiası yanlıştı: halka başkasının satırında görünecekse backend alanı şart).
- **Zorunlu koşul:** **YAZILI ÇÜRÜTME EŞİĞİ.** Tek başına ship edilir, o turda başka hiçbir mağaza yüzeyi değişmez. Doktrin kuşanan oyuncular arasında attach: **≥%8 → kozmetik hattı açılır · %3-8 → yalnız pass regalia'sı · <%3 → kozmetik tezi ÇÜRÜDÜ**, katalog rafa kalkar.

### K5 · THE DOCTRINE LINES — canlı Gold sink'in operasyonu (IAP DEĞİL, onarım)
- **Tip / Fiyat:** oyun-içi Gold sink · 25.000 / 40.000 / 60.000 / 90.000 / 120.000 Gold (hat başına 335.000; üç hat 1.005.000). **USD SKU'su ASLA.**
- **Birebir içerik:** BUSHIDO / TEMPEST / TETSU — üçü de seed'li (`scripts/seed-bushido-line.ts`, `seed-tempest-line.ts`, `seed-tetsu-line.ts`), vendor `system_caravan_trader`, hiçbirinde stat/effect config'i yok. **Onarım:** yeniden-stok cron'u (`STOCK_QTY = 3`, cron **yok** — üç satıştan sonra oyunun en büyük Gold sink'i sessizce kapanıyor) + dürüst "tükendi — kervan dönecek" boş durumu + kartta çift maliyet + "bu parça hiçbir stat vermez" kalıcı etiketi.
- **Satış vaadi:** *"25.000 Gold — ya da günlük panoların yaklaşık 12 günü. İki yol da gerçek; kısa olanı yok."*
- **Kanon çözümü (KATALOĞUN ANA KANON KARARI):** Onboarding.swift:326 bugün **prod'da yanlış**. Cümle **yaldıza taşınır** — kod değişmez, yalan değişir:
  **EN:** *"Wear a doctrine and the whole world answers. The gild on it is earned in play — never bought."*
  **TR:** *"Bir doktrin kuşan, bütün dünya cevap versin. Üzerindeki yaldız oyunda kazanılır — asla satın alınmaz."*
  Dayanağı kodda: `identity-mastery.service.ts` GILD_THRESHOLD=25, yalnız **takılıyken** tamamlanan Omegatsu zinciriyle, `gildedAt` kalıcı, satın alınamaz. *(Elenen alternatif: doktrini vendor'dan çekmek — cümleyi doğrular ama oyunun tek büyük Gold sink'ini öldürür ve aynı nesneye giden dürüst yol sayısını ikiden bire indirir. Eleme kriteri: bir değişiklik dürüst yol sayısını artırıyor mu azaltıyor mu.)*
- **Kod işi:** **S** (cron + copy + 3 dosya kanon cümlesi) — **ama önce prod doğrulaması** (aşağıda, yol haritasının 0. adımı).

### K6 · THE REAFFIRMATION — YENİDEN BİAT (IAP DEĞİL)
- **Tip / Fiyat:** oyun-içi hizmet · **ilk düzeltme ÜCRETSİZ**, sonraki değişimler **12.500 Gold** *(gelir jürisinin düzeltmesi kabul: sistemin kendi yanlış türetmesini düzeltmek için para alınmaz; isim merdiveninin "ilk isim bedava, sonrakiler bedelli" deseni birebir uygulanır)*
- **Birebir içerik:** Order'ının hangi hat olacağını açıkça seçme hakkı. Bugün Order sahip olunan kimlik item'larının prefix sayımından türüyor; iki hattan parça alan oyuncu istemediği Order'a düşüyor ve **geri dönüş yolu yok.** Seçim **gelecek Convergence haftasında** yürürlüğe girer; bu haftanın katkısı eski Order'da kalır.
- **Satış vaadi:** *"Yanlış bayrağı taşıyorsan bu bizim hatamız — ilki bizden. Ama yeni hafta beklenir; ortada taraf değiştirilmez."*
- **Kanon:** rekabete sıfır temas (hafta ortası atlama yapısal olarak imkânsız) · crest taşınmaz (şemada "satılmaz") · Order katkısı yalnız gameplay.
- **Kod işi:** **S/M** — 2 kolon (`preferredOrder`, `orderEffectiveWeek`) + resolve önceliği + cache invalidation + iOS butonu ve **bedel ödenmeden önce** görünen "gelecek hafta yürürlüğe girer" etiketi.

### K7 · THE NAME LADDER — İSİM MERDİVENİ (CANLI — yeni ürün değil)
- **Tip / Fiyat:** oyun-içi hizmet · ilk isim **ücretsiz ama KAZANILMIŞ** (tanık: ilk Omegatsu ya da ilk **manuel** kapatılan pozisyon; likidasyon/TP/SL saymaz) · sonraki değişimler 100 → 250 → 500 → 1.000 Gold (tavanda durur)
- **Satış vaadi:** *"İlk ismini bir tane yaparak kazandın. İkincisi bir hizmettir ve bedeli vardır."*
- **Kanon:** kanonun en temiz uygulaması. **USD SKU'su ASLA** (Gold zaten görünür kurla satılıyor; ikinci etiket ikinci kur yaratır ve isim kapatmacılığını kârlı kılar).
- **Kod işi:** **SIFIR** — canlı. Kalan iş: **ölçüm** (tören sayısı, ücretli rename oranı, hangi basamak).
- **Dürüstlük notu:** bu bir gelir kalemi değildir. Tavan 1.000 Gold ≈ $0,40; Ultimate ayda 10.000.000 Gold basarken bu bir sink değil, yuvarlama hatasıdır. Gelir tahmininde **sayılmaz.**

---

## §2. MEVCUT ÜRÜNLERDE DEĞİŞİKLİK

### 2.1 · Dört abonelik kademesi doğru mu? — **HAYIR. Kademe sayısı değil, KATEGORİ yanlış.**
Dördü de aynı şeyin farklı boyudur (aylık küçülen bir koli), hiçbiri bir yetenek AÇMAZ, üstelik ikinci ay birinciden **kötüdür**:

| Kademe | 1. ay | 2. ay | Kanıt |
|---|---|---|---|
| Basic $0.99 | 1.000 Gold | 200 Gold (**202 Gold/$** — doğrudan Gold almaktan 5× kötü) | `tier-grant.config.ts:113-131` |
| Premium $1.99 | 10.000 + tüm base set + APS_MASTER | 2.000 + **aynı base set tekrar** | `:133-152` |
| Pro $8.99 | 100.000 + **Paragon (level 10)** + 2 master lvl10 | 10.000 + **Standard (level 0)** — elindekinin KÖTÜSÜ | `:153-178` |
| Ultimate $44.99 | 10.000.000 + 4 master lvl10 | 1.000.000 + 2 master | `:179-212` |

**Kural (yeni):** bir aboneliğin 2. ayı ya 1. ayla **aynı** olmalı (düz hizmet) ya bir parkuru **sıfırlamalı** (sezon). "Azalan koli" churn'ün tek garantili şeklidir.
**Hedef durum: 2 kademe** — **RİTİM** ($4.99, katılıma bağlı günlük damla + VIP anahtarı + reklam susturma + PARTNER kaydı) ve **DURUŞ** (kimlik/atmosfer, yalnız **DEFTER B** regalia dağıtır — `Item` olan BUSHIDO_/TEMPEST_/TETSU_ kodları **asla**). Kademe farkı **miktar değil TÜR**; ikisi de aynı Gold'u verir.
**Göç kuralı:** eski SKU'lar satıştan kalkar, mevcut aboneler **grandfather** edilir, içerik **azaltılmaz**. Göç, prod'daki canlı abone dağılımı bilinmeden planlanmaz.
**Gold satırı kuralı (gelir jürisinin düzeltmesi):** ritim aboneliğinin kusursuz ayı, $4.99'un doğrudan alabileceği Gold'u (gold_tier3 kuruyla 12.490) geçmiyorsa **Gold satırı vitrinin başlığı olamaz.** Kartta açıkça yazar: *"Bu, Gold almanın ucuz yolu değildir. Gold istiyorsan paketi al."* Dürüst çözüm sayıyı şişirmek değil, iddiayı düzeltmektir.

### 2.2 · $44.99 gerçek mi? — **FİYAT DEĞİL, İÇERİK İMKÂNSIZ.**
$44.99'un kendisi savunulabilir bir üst kademe fiyatıdır. Sattığı şey savunulamaz:
- **10.000.000 Gold = 222.272 Gold/$**; en iyi paket (`gold_tier3`) **2.503 Gold/$** → **89 kat.** Kendi Gold kataloğunu yiyor.
- Bir doktrin hattının tamamı 335.000 Gold → Ultimate tek ayda **29,8 hat** basıyor. Oyunun tek büyük sink'i anlamsızlaşıyor.
- İçindeki 4 master lvl10, `lfa.service.ts` → `lfa.redis.ts` `comboMultiplier = (10+PRISM) × streak × OMEGATSU_MASTER` → `lfa.waterfall.ts` drop → LFA `bestScore` zinciriyle **sıralama ve drop oranı satıyor**; aynı anda `VIPStatusView.swift:386` "never bought" diyor.

**KARAR: mevcut hâliyle RET.** İki yol: **(a) satıştan kaldır + grandfather** (öneri), **(b)** güç-içermeyen destekçi kademesi olarak yeniden yaz. Hangisi olursa olsun **10M Gold grant'ı submission'a gitmez.** *(Bu bir "miras" değil: köken gerçeği — sayılar 2025-26'da mühendislik kararıyla kondu, yazılı ekonomi gerekçesi yok.)*

### 2.3 · Gold merdiveni tutarlı mı? — **HAYIR, orta basamak ölü** (§0/D3).
**Kural:** Gold/$ her basamakta **artmalı.** Bugün 1.010 → 1.002 → 2.503.
**Onarım:** `gold_tier2 ($4.99)` miktarı 1.010 ile 2.503 Gold/$ arasına çekilir → **5.040 – 12.490 Gold bandı**; öneri **7.500 Gold (1.503 Gold/$)** — bant ortası, yuvarlak, uydurma değil türetilmiş. Alternatif: orta basamağı tamamen kaldır (iki basamaklı dürüst merdiven).

### 2.4 · Diğer mevcut ürünler

| Ürün | Karar | Gerekçe |
|---|---|---|
| `gold_tier_1` $0.99 = 1.000 | **KALIR** | Çapa basamağı, kur dürüst |
| `gold_tier3` $9.99 = 25.000 | **KALIR** | En iyi kur + en ucuz relic'in tam karşılığı (kanonik çapa) |
| `starter_099` $0.99 | **KALIR** | Canlı offers rail'de, foot-in-the-door; Basic aboneliği bandı terk edince tıkanıklık çözülür |
| `starter_499` $4.99 (Starter Pack) | **BANT ÇAKIŞMASI — teklenir** | $4.99'da dört tek-seferlik ürün var: `gold_tier2`, `pack.starter`, `pack.hpremium.s1`, `pack.founder`. Bir bantta bir ürün. |
| `genesis_founder` $4.99 (72s pencere) | **KALIR, adı korunur** | "FOUNDER" adı **yalnız ücretsiz ilk-10.000 hediyesinindir** (inceleme hükmü #1) — ücretli paketin adı GENESIS'tir, öyle kalır. Pencere gerçek olduğu sürece sahte kıtlık değil |
| Season premium $4.99 | **KALIR + sözleşme onarımı** | K1 |
| `sub.basic` $0.99 | **GÖÇTE KAPANIR** | Apple kesintisinden sonra ~$0,84 net, tam boyutlu destek/iade yüzeyi; "gerçek hizmet" sinyali veremez. Yerine K2 giriş teklifi |
| Abonelik kartlarının copy'si | **BUGÜN DEĞİŞİR** | `PurchaseScreen.swift:646` "Market Capacity included" — backend'de `capacity` = **0 sonuç**, karşılığı olmayan vaat · `:612` "Worth 378 days of streak grinding. You get the items, not the days." + Pro "Worth 840 days of climbing" — planın **kendi yasakladığı zahmetsizlik satışı** · `grindSkipLine` "Buff Lv2/Lv3 in 14 days" — ramp mekaniğinin kod dayanağı doğrulanmadı, planın hükmü **"İNER"** |
| Yerel `.storekit` ×2 | **SENKRON** | premium 4.99→1.99, pro 14.99→8.99 (§0/D1) |

---

## §3. YOL HARİTASI

### ADIM 0 — HER ŞEYDEN ÖNCE (tek sorgu, 5 dakika)
Prod salt-okunur doğrulama: `Item WHERE itemCode LIKE 'BUSHIDO_%'/'TEMPEST_%'/'TETSU_%'` ve `MarketDeployment WHERE userId='system_caravan_trader' AND status IN ('OPEN','PARTIAL')` + `UserSubscription` status/planId dağılımı (T0-3 çift-abonelik bulgusu aynı sorguyla kapanır).
**Neden ilk:** altı ürünün kapısı "doktrin kuşanmış oyuncu"dur. Seed'ler prod'da koşmadıysa o kapı hiç doğmamıştır ve iş sırası değişir. Abone dağılımı bilinmeden abonelik göçü planlanamaz. *(Bu ajandan SSH kapalı — sunucu erişimi olan oturumun ilk işi budur.)*

### KOVA 1 — SUBMISSION ÖNCESİ (yalnız zorunlu; **sıfır yeni SKU**)

| # | Kalem | İlk somut adım |
|---|---|---|
| 1 | **Sezon claim yanması** — 19 Ağu'ya 9 gün; ödenmiş şeridin kazanılmış ödülü yanıyor | `season.service.ts:277`'deki `getActiveSeason` 404'ünü, `progress.premium===true` ise ENDED sezondan da claim'e izin veren dalla ayır; `HighwayPassView.swift:730` copy'sini değiştir |
| 2 | **Copy yalanları** (üçü tek turda) | `grep -rn "Market Capacity\|days of streak grinding\|days of climbing\|Buff Lv" CryptoHighway` → `PurchaseScreen.swift:646`, `:612`, `grindSkipLine`'lar + `en.lproj:469`/`tr.lproj:468`; Aşama-5 diline yeniden yaz |
| 3 | **P2W sızıntısı sökümü** — abonelik bugün LFA skoru ve drop oranı satıyor | `TierGrantContent` arayüzünden `equipment` ve `masters` alanlarını **TİP SEVİYESİNDE** sil (`daily-return.config.ts:15` emsali), tsc'nin kırdığı her yeri onar, LFA testleri yeşil kalsın. Mevcut aboneler grandfather |
| 4 | **Ultimate kararı** | ASC'de Availability kapat (grandfather) **ya da** `tier-grant.config.ts:179-212`'deki 10M/1M Gold'u ve 4 master'ı söküp güç-içermeyen kademeye çevir → §5/S1 |
| 5 | **T0-3 + iki abonelik hatası** | `mission.progress.service.ts:330-340` `syncPaidTier`'ı aktif sub'lar üzerinde `max(tierLevel)`'a çevir; `vip.service.ts:33-44` `hasActiveSubscription`'ı plan kimliğine kapıla; ikisini de mutasyonla kanıtlı testle pinle |
| 6 | **Gold merdiveni** | `gold_tier2` miktarını 5.040-12.490 bandına al (öneri 7.500); ASC+seed+`.storekit` üçünü birlikte |
| 7 | **`.storekit` senkronu** | `CryptoHighway.storekit` + `CryptoHighwaySynced.storekit`: premium 1.99, pro 14.99→8.99 |
| 8 | **Doktrin vitrini** | Adım 0 sonucuna göre: yeniden-stok cron'u + "tükendi — kervan dönecek" boş durumu + "bu parça hiçbir stat vermez" etiketi |
| 9 | **Kanon cümlesi** (Reader onayıyla → §5/S2) | `Onboarding.swift:326` + `en.lproj:1052` + `tr.lproj:1124` — üçü birlikte, biri kalırsa yalan sürer |
| 10 | **Avatar yetkilendirme açığı** | `avatar.service.ts:19` allowlist'e sahiplik filtresi + `User.avatarUrl` sunucu tarafı doğrulaması (bugün istemci istediği URL'i yazabiliyor — UGC istismar yüzeyi) |
| 11 | **ASC user-task'ları** | T0-1/T0-2 iki ürün girişi (`docs/asc-product-metadata.md §9-10`) → sonra `ALLOW_ACTIVATE=1 npx ts-node scripts/activate-t0-packs.ts` |

### KOVA 2 — İLK SÜRÜM SONRASI

| Kalem | İlk somut adım |
|---|---|
| **Kalkanın kör noktası** (her yeni SKU'nun önkoşulu) | `storefront-guard.ts` `StorefrontViolation.surface` union'ı bugün 7 değer taşıyor ve **yalnız `itemsJson`** içeriğini doğruluyor; kanca ile teslim edilen hakkı göremiyor. "packKey → kanca var mı + hedef kolon yazıldı mı" kontrolünü ekle |
| **Sessiz-yutma tuzağı** (bug, ürün değil) | `season.service.ts:381-387`: `findFirst({ premiumPackKey })` ikinci SKU'yu eşleştiremez (`if (!season) return`) **ve** `if (progress.premium) return` upgrade'i yutar → para alınır, hiçbir şey verilmez. packKey'e göre branch + test |
| **PATRON'S MARK $7.99** (K3) | `User.patronAt` migration + `leaderboard.service.ts:399-440` batch'ine tek alan + guard kaydı |
| **Abonelik göçü 4→2** | Adım 0'ın abone dağılımı → grandfather planı → ASC'de ayrı abonelik grubu → iOS 4 kart → 2 kart |
| **İLK AY giriş teklifi $2.99** (K2) | ASC'de gerçek introductory offer (elle indirilmiş fiyat değil); sinyal eşiği önceden yazılı: **≥30 intro satın alma birikmeden 2. ay oranı okunmaz** |
| **SEZON 2 seed'i** — premium şerit = Gold + REGALIA | `scripts/seed-season.ts` ikizi: `SeasonRewardTier.regaliaJson` kolonu + grant dalı; **scroll'lar premium şeritten çıkar** (dolaylı tempo), Gold **kalır** (ödeyenin bugünkü somut değeri silinmez), FREE şerit dokunulmaz |
| **DÜRÜST TAVAN copy'si (SKU değil, bedava)** | `getSeasonHome`'a `daysRemaining` + `reachableTier = min(50, tier + floor(kalanGün × 3000 / 1000))`; kartta herkese: *"Kalan {N} günde ulaşabileceğin en yüksek tier: {X}/50."* Tavan `XP_CONFIG`'ten türetilir, elle girilmez (FIGHTARENA açılırsa 3.250'ye çıkar) |
| **THE MOUNT $1.99** (K4) | Önce `Regalia`+`UserRegalia` migration'ı; sonra tek değişkenli tur + attach ölçümü |
| **REAFFIRMATION** (K6) | `preferredOrder` + `orderEffectiveWeek` kolonları + resolve önceliği |
| **NAME LADDER ölçümü** (K7) | Tören sayısı / ücretli rename oranı / basamak dağılımı raporu |

### KOVA 3 — SONRAKİ SEZON

| Kalem | İlk somut adım |
|---|---|
| **SEYİRCİ YÜZEYİ** (bütün sergi sınıfının çarpanı) | `showcase.route.ts`'te bugün yalnız `GET /` + `POST /` var, `/:userId` **YOK** → "leaderboard satırına dokun → o oyuncunun kaydı" ekranı + salt-okunur uç |
| **THE PLINTH +3 yuva $2.99** | Seyirci yüzeyi ölçülene kadar açılmaz; sonra `User.showcaseSlots` kolonu (`showcase.service.ts:67` kolondan okur) + iOS'taki **beş** sabit `3` sunucudan gelen sayıya bağlanır |
| **RİTİM aboneliğinin günlük damlası** | `daily-return` teslim yüzeyi üzerinden katılıma bağlı damla (kaçırılan gün ödenmez, telafi yok, tablo satın alma öncesi tam görünür) |
| **SECOND ROBE v1** (Mount attach ≥%8 ise) | **Yalnız iki kanıtlanmış enum katmanı**: `DoctrineAtmosphere.swift:87-96` ikinci palet + `TierFrameView.swift:23-36` ikinci motif. `FocusChamberEnvironment` (719 satır el yapımı sahne) ve yeni `.caf` ses yatağı **v1 dışı** — ses varlığının harcamasız kaynağı yazılmadan açılmaz (MONEY IN kuralı) |
| **Sigil avatar seti** | Ayrı SKU değil; Regalia kataloğunda bir parça (pass ödülü ya da Mount ailesi) |
| **OPEN SEAT hediye $4.99** | Ölçülebilir arkadaş grafiği doğduktan sonra; Apple 3.1.1 çerçevesi hazır (iade yalnız satın alana, takas yok) |
| **Yıllık planlar** | Aylık kademe **bir tam yenileme döngüsünü gerçek veriyle** tamamladıktan sonra |
| **THE ARCHIVE / aylık kozmetik kadans** | Yalnız en az **6 aylık parça kuyruğu yazılıysa** — vaat = teslim |

---

## §4. REDDEDİLENLER

| Öneri | Ret gerekçesi |
|---|---|
| **TEMPEST HATTI TAM SET $9.99** | Olgu hatası üzerine kurulu ("TEMPEST seed'lenmemiş" — `seed-tempest-line.ts` **var**). Aynı sınıf koleksiyon Gold rayında 335.000 (≈$134), nakit rayında $9.99 → **13 kat fiyat farkı**; aynı nesnenin iki fiyatı varsa biri yalandır. Üstelik parçalar `Item` → oyuncu pazarında 335k Gold'a satılabilir = **nakit→Gold aklama rayı** |
| **THE ROAD CREW $4.99/ay (5. abonelik)** | Dördü de reformdan geçmemiş abonelik dururken beşincisi; kendi bağlı SKU'sunu (aynı fiyata pass + Gold) **strict domine ediyor**; `subscription.service.ts:45` tierLevel 1-4 kapısı ayrı grant yolu istiyor |
| **LANE → MASTER'S UPGRADE $5.99** | Tek kanıt temeli **öldü**: Supercell Gold Pass'i 2025'te kaldırdı, upgrade SKU'su artık yok — yayıncı merdiveni **daralttı**. Ü2'ye bağımlı, sezon ekranında 4. fiyat noktası. *(Bulduğu sessiz-yutma hatası bağımsız bug olarak kuyruğa alındı — Kova 2)* |
| **MASTER'S LANE'in 5 tier atlaması** | Kusursuz tempoda ~1,7 günlük antrenmanı satmak. "It is going to hurt more" diyen oyun acının kısaltmasını satamaz — pazarın zahmetsizlik vaadinin bizim renklerimizle kopyası. *(MILEPOST kozmetiği Sezon 2 regalia şeridine taşındı)* |
| **THE LONG ROAD CHARTER $14.99** | Üretilmemiş üç sezonu peşin satmak. Kodda tek sezon var; teslim edilebilirliği kanıtlanmamış gelecek satılamaz (vaat = teslim) |
| **THE STANDING $9.99/ay (gerçek relic dağıtan)** | Aylık `Item` kimlik parçası: drop havuzunu sulandırır, pazarda listelenir, **Order üyeliğini** türetir (aidiyet aboneliğe bağlanır) ve 335.000 Gold'luk tek büyük sink'i çökertir. **DEFTER B** şekline geçerse (Item değil) yeniden değerlendirilir |
| **THE SIGIL FACES $4.99 (ayrı SKU)** | $9.99'a dört katman veren Robe yanında $4.99'a tek katman — dolar başına değer ters; $4.99 bandı zaten dört ürünlü. *(Bulduğu avatar yetkilendirme açığı Kova 1'e alındı)* |
| **THE PATRON $24.99** | Tek destekçi SKU kuralı: $7.99 PATRON'S MARK kazandı (kanıtlanmış emsal, sıfır bağımlılık, seyirci testini geçiyor). Ayrıca içindeki 25.000 Gold **tempo** satıyor ("görünüşü sat, tırmanışı asla" diyen merceğin amiral gemisi) ve fiyat aritmetiği henüz var olmayan iki ürüne bağlı |
| **LATE ENTRY LANE $2.99 (SKU)** | K1'in "kapanmayan şerit" sözleşmesi geç-giriş problemini **zaten** çözüyor; indirim SKU'su erken alanı cezalandırır ve yamyamlık analizi kanıtsız. **Copy'si KABUL, SKU'su RET** — dürüst tavan cümlesi bedavaya K1'in kartına taşındı |
| **USD rename / USD doktrin SKU'su** | Kalıcı hüküm. İç dünya = Gold, hesap dünyası = USD. İkinci etiket ikinci kur yaratır |
| **Market listing kotası · sezon hatırası basımı · Order kasası/adak** | Sırasıyla: var olmayan tavanı icat edip rahatlığını satmak (sahte kıtlık) · kazandığın kupanın parasını sana ödetmek · haftalık Convergence'ı satın alınabilir kılmak |
| **Gacha/kutu/çekiliş · yaldız/unvan/Primal satışı · harcama hızına göre eskalasyon** | Korkuluklar. Sonuncusu bugün **tersine** çalışıyor ve öyle kalır: `store-offer.service.ts:76-80` yüksek harcama hızında teklifi **bastırıyor** |

---

## §5. AÇIK SORULAR — The Reader'ın kararı (üç madde, fazlası yok)

**S1 · $44.99 Ultimate ve abonelik hattının geleceği.**
İçeriği (10M Gold + 4 master lvl10) submission'a gidemez — bu kararlaştırıldı. Karar senin: **(a)** ASC'de satıştan kaldır, mevcut aboneleri grandfather et; **(b)** kademeyi güç-içermeyen bir destekçi kademesi olarak yeniden yaz ve fiyatı koru. Aynı kararın ikinci yarısı: 4→2 göçü ilk sürümden **önce** mi **sonra** mı? *(Karar öncesi tek girdi: Adım 0'ın canlı abone dağılımı.)*

**S2 · Kanon cümlesi revizyonu.**
`Onboarding.swift:326` bugün prod'da yanlış. Önerilen tek düzeltme, kod değişmeden yalanı kaldırıyor:
*"Wear a doctrine and the whole world answers. **The gild on it** is earned in play — never bought."*
Doktrin metni senin; **veto edilirse** tek alternatif doktrin hatlarını vendor'dan çekmektir ve bu, oyunun en büyük Gold sink'ini kapatır.

**S3 · Sezon kadansı taahhüdü.**
Sezon 1 **19 Ağustos'ta** bitiyor — 9 gün. Sezon 2 olacak mı, hangi tarihte, hangi ritimde (30 gün mü)? Buna bağlı olanlar: Highway Pass hattının tamamı (katalogdaki tek gerçek tekrarlanan gelir), Sezon 2 regalia şeridi, dürüst tavan copy'si ve gelecekteki her çok-sezon ürünü. Cevap "sezon 2 yok" ise pass hattı kapanır ve katalog tek satın almalara + ritim aboneliğine indirgenir — bu da geçerli bir karardır, ama **bilinerek** verilmelidir.