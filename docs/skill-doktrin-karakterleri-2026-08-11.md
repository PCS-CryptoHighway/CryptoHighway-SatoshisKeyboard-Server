# DOKTRİN KARAKTERLERİ — SKİLLERİN TALEBİ

> **Üretim:** `strategic-marketing` v21 (SKILL.md + `referans/24`, `13`, `03`, `17`) + `ai-automation-core` (SKILL.md + `references/06`, `05`) diskten yüklendi · ANA PLAN `continue-nifty-pnueli.md` §0-ÖN/§4.5 · katalog `satis-katalogu-2026-08-10.md` §1 · dört hasım-denetimli rapor · MEMORY demir kuralları.
> **Etiket yasası:** her iddia `[KANIT dosya:satır]` · `[HİPOTEZ + TEST]` · `[ARAŞTIRILMADI]`. Etiketsiz cümle uydurmadır (`ai-automation-core/SKILL.md:30`).
> **Bu belgede geçen 23 kod iddiasını bu koşuda kendim açtım ve doğruladım.** Raporlardan devralınan ama bu koşuda açmadığım her satır ayrıca işaretli.

---

## §0 · TEK CÜMLELİK CEVAP — skiller ne istiyor

> **Skiller bu tasarımı REDDETMİYOR — tasarım, iki skilin de kendi kararına (Aşama-5 = KİMLİK + YENİ MEKANİZMA, `continue-nifty-pnueli.md:681`) birebir uyan tek doğru hamle; skiller şunu istiyor: onu ŞİMDİ İNŞA ETME, ÖNCE SAT — bugün mağaza kapalı, sözleşme kırık ve kimlik nesnesi paraya bağlı kaçak bir raydan sızıyorken üç karakterlik bir kimlik ekonomisi kurmak, `references/05-cerceve-motoru.md:466`'nın adıyla saydığı tek başarısızlık biçimidir: "satmadan önce fazla inşa etmek."**

Skillerin talebi üç kelimeye iner: **ÖNCE SIZINTIYI KAPAT · SONRA TEK NUMUNE GÖSTER · SONRA ÖLÇEREK BÜYÜT.**

---

## §1 · SKİLLERİN ŞART KOŞTUKLARI
*(yapılmazsa sistem çalışmaz — her madde gerekçeli, kaynak adresli)*

### Ş-1 · Bu hat MONEY IN projesi DEĞİLDİR ve öyle etiketlenmelidir
`referans/17-money-in.md:9-13` bir MONEY IN projesini kapalı biçimde tanımlıyor: **"⭐ TRAFİK + DÖNÜŞÜM — ikisi birden."** Karakter hattı trafik halkasına **sıfır** dokunuyor; dönüşüm halkasına dokunan tek parçası kostüm SKU'su ve o da ölçülmemiş bir hipotez. Skill'in kendi kendine uyguladığı örnek birebir bu: *"og etiketi düzeltmek, tel: linki onarmak tek başına MONEY IN değildir — kapıyı açar."*
**Şart:** bu hat plan dosyalarında "MONEY IN" olarak etiketlenemez. Etiketi: **KAPI AÇAN İŞ / KOVA 2-3.** Bu etiket olmadan sıralama tartışması her turda yeniden açılır.

### Ş-2 · DAL 0 kapısı: bağlayıcı kısıt kimlik içeriği DEĞİL
`SKILL.md:138-152` dört dala girmeden tek soru sorar: *"bu işletmenin bağlayıcı kısıtı pazarlama mı?"* Tabloda **"Teslimat kırık → daha çok lead ZARARI BÜYÜTÜR."**
Bugünkü teşhis, dört dal sırayla:

| Dal | Durum | Kanıt |
|---|---|---|
| **A — Erişim** | **YOK** | ASC mağaza sayfası yayında değil, submission hazırlığı sürüyor `[KANIT katalog:145-160 · ANA PLAN yürütme sırası]` |
| **B — Teklif/ekonomi** | **BOZUK** | K1 Highway Pass sözleşmesi: kazanılan tier sezon bitince yanıyor `[KANIT season.service.ts claimReward hattı · katalog K1]`; Sezon 1 **19 Ağustos** |
| **C — Kanal** | doğru | App Store; tartışma yok |
| **D — Mesaj/kimlik** | tutmuyor ama **sıra 4.** | `Onboarding.swift:326` bugün prod'da yanlış (aşağıda Ş-4) |

`SKILL.md:199` hükmü: **"Birden fazla bozuksa sıra A→B→C→D."** Karakter hattı D dalıdır. **Şart:** A ve B kapanmadan D'ye kaynak akmaz.

### Ş-3 · Prototip kapısı: satış kapanmadı → yalnız FRONT-END
`references/06-prototip-motoru.md:83-95` karar ağacı birebir:
```
Satış KAPANDI mı?
├── HAYIR → PROTOTİP. Front-end only. Hız ve konumlanma.
└── EVET  → KURULUM. Üretim seviyesi sistem.
```
Gelir **0**. Yani bu hattın v1'i tanım gereği prototip sınıfındadır. `06 §0.2` bunu kapalı bir yasak listesi yapıyor — **altı ayrı derste** tekrarlanan tek sınır: backend yok · veritabanı/kalıcılık yok · state management yok · entegrasyon yok.
**Şart:** **FAZ 1 = sıfır migration, sıfır seed, sıfır sunucu yazımı, sıfır SKU.** Karakter ekranı iOS'ta compile-flag arkasında, hardcoded tek karakter + tek kostümle çıkar, Reader'a gösterilir. `06 §0.5` bunu adıyla söylüyor: *"Prototip aşamasında backend eklemek kapsam sızıntısıdır — satılmamış işi ücretsiz yapmaktır."*

### Ş-4 · Canon yalanı ÖNCE onarılır — ama karakter cümlesiyle DEĞİL
`Onboarding.swift:326` bugün prod'da `[KANIT — bu koşuda açtım]`:
> `Text("Wear a doctrine and the whole world answers. Earn one in play — never bought.")`
> EN `Localizable.strings:1048` · TR `:1120` *"Bir doktrin kuşan, bütün dünya cevap versin. Oyunda kazanılır — asla satın alınmaz."*

Bu cümle **iki kez yanlış**: (a) doktrin relikleri Kervan'da Gold'la satılıyor (hat başına 335.000) `[rapor kanıtı seed-bushido-line.ts:33-71 — bu koşuda açmadım]`; (b) doktrin relikleri LFA drop havuzunda `[KANIT lfa.drop.ts:136-142 — açtım: `status:'ACTIVE', consumable:false, notIn BASIC` — gameId/kimlik filtresi YOK]`, yani rastgele düşüyor.
`SKILL.md:618` dördüncü mekanik tarama: **"iç tutarlılık — görsel, başlık, fiyat, vaat birbirini yalanlıyor mu?"** `13-esikler.md:33-38` bunu **"üçüncü hata"** diye ayrı sınıflandırıyor: *"metnin kendi hatalarıyla seviyeleri kazara DÜŞÜRMEK… karşılanmamış vaat."* Bu ilk ikisi gibi eksik yapmak değil, **zarar** vermektir.
**Şart:** submission öncesi cümle onarılır — **ama kataloğun K5 kararıyla** (iddia YALDIZA taşınır), karakter cümlesiyle değil. Karakter cümlesini bugün yazmak, henüz var olmayan bir sistemi vaat etmektir = **karanlık vaat yasağı** ihlali.

### Ş-5 · Kombinatoryal tavan: karar yükü ≤ 3
`SKILL.md:621` dördüncü tarama: **"Karar yükü — kaç seçenek sunuluyor? Üçten fazlaysa kes."** `13-esikler.md:66` çapa sınırında tekrarlıyor: *"üç seçenek okunabilir; on iki hizmet + beş paket karar aşırı yükü üretir."*
Direktifin ham hâli: 3 insan × 10 element × N hayvan × N robot × M kostüm. Serbest eşleşmede v1 bile 27+ sunum durumu doğurur.
**Şart:** oyuncunun önündeki **seçilebilir eksen SAYISI = 1** (kostüm), o eksende **seçenek = 3**. Element karakterin **soyadıdır**, menüsü değil — 1:1 sabit, gösterilir, seçilmez. Hayvan ve robot eksenleri v1'de **hiç doğmaz**.

### Ş-6 · Aşama-5 tuzağı: nicelik büyütmek Aşama-2 hamlesidir
`03-sofistikasyon-detay.md:73` en sert uyarı: **"Aşama 2 tuzağı: sonuç düşünce daha büyük iddia kurmak. ASLA işe yaramaz. Kendi pazarlamasını yapan işletme sahiplerinin çoğu buraya saplanır."**
"3 karakter → 10 element → hayvanlar → robotlar" bir Aşama-5 hamlesi gibi görünen bir **Aşama-2 hamlesidir**: aynı vaadin daha büyük sayısı. Aşama-5 kimlik oyununun tanımı `03:64`: *"Ürünü, doğrudan faydasının ötesinde bir ideal/değerler kümesiyle ilişkilendir."* — bu **derinlik** ister, **genişlik** değil.
**Şart:** v1'in tezi *"üç karakter var"* değil, ***"bu karakter satın alınamaz"***'dır. Kimlik ekonomisinin gücü katalog boyutundan değil, **tek bir nesnenin satın alınamazlığından** gelir. Genişleme ancak o tez ölçülüp doğrulanınca açılır.

### Ş-7 · Ekran-başına eşik + tetikleyici formatı zorunlu teslim biçimidir
`referans/24 §6` çıktı biçimini kapalı olarak veriyor ve **"'Tetikleyen öğe' satırı boş kalamaz. Boşsa orada zincir kopuyor demektir ve ekran yeniden tasarlanır. Bu satır planın kalbidir."**
`referans/24 §3.2`: *"'Dokun' · 'isim gir' · 'hesap oluştur' · 'ilk satın alma' — beşi AYRI eşik. Tek 'onboarding' sanıp aynı tonda yazmak en yaygın hata."*
**Şart:** karakter hattı en az **dört ayrı eşik seti** ile teslim edilir: ① karakter ekranını AÇMAK ② kostüm DEĞİŞTİRMEK ③ etkinliğe GİRMEK (ödül karakter) ④ kostüm SATIN ALMAK. Dördünün arzu/kesinlik/güven puanı ayrı yazılır, her birinin dayanağı belirtilir. Bugün dördünün de dayanağı **[ARAŞTIRILMADI]** — `SKILL.md:493` gereği **puan verilmez**, "ne yapılacağı yazılır".

### Ş-8 · ÜRÜN ≠ ÇÖZÜM — karakter ekranı düğme anlatmaz
`referans/24 §3.3`, tutorial'ın *"en pahalı hatası"*: *"Çoğu tutorial ÜRÜNÜ anlatır: 'şu düğme şunu yapar.' Anlatması gereken MEKANİZMA: bu neden tatmin edici. Düğme açıklaması bilgi verir, bağ kurdurmaz."*
**Şart:** karakter ekranındaki metin *"buradan karakterini kuşan"* diyemez. **Mekanizmayı** söyler: *bu neden satın alınamaz, kim taşıyor, nasıl kazanıldı.* Kalıcı köken damgası (`RANK 1 · LFA · 2026-08`) bir süs değil, mekanizmanın kendisidir.

### Ş-9 · Uygulama planı dosyası + ÖNCE COMMIT
`06 §2.1`, 19 dersin **en çok tekrarlanan tekniği** (beş ayrı derste): kod yazılmadan önce repoya checklist'li markdown plan; adlandırma `implementation_<konu>.md`; ve `DkbEFBDI` birebir: *"Before doing anything else, we commit this to GitHub. This is extremely important."* Sıra: **plan yaz → commit et → sonra uygula.**
**Şart:** `docs/implementation_doctrine_characters.md` yazılır ve **uygulamadan önce commit edilir.** `06 §2.10`: faz bitince checklist'in gerçekten güncellendiği doğrulanır. `06 §2.3`: her faz **yeni sohbette**; bir plan bölümü ≈ tek bağlamın %35'i.

### Ş-10 · 400–600 satır kuralı
`06 §2.5`, *"transkriptteki tek kod-yapısı sayısı"*: dosya başına maksimum 400–600 satır, her ana bölüm ayrı dosya, tek dev sayfa dosyası **yasak**.
`CharacterHeroCard.swift` = **688 satır** `[KANIT — bu koşuda saydım: /Users/ustareader/Documents/CryptoHighwayIOS/CryptoHighway/NewComponents/Activity/CharacterHeroCard.swift]` — zaten sınırın üstünde.
**Şart:** karakter yüzeyi bu dosyaya EKLENMEZ. En az üç yeni dosya, her biri ≤600 satır.

### Ş-11 · Koruma talimatı: mevcut olanı yıkma
`06 §2.6` üçüncü teknik, birebir: *"you're updating an existing website… and you do not want it to destroy what already exists."* MEMORY'nin `feedback_transform_dont_delete` kuralının inşa-tarafı karşılığı budur.
**Şart:** bugün doktrin kuşanmış oyuncunun kuşamı **hiçbir fazda** kaybolmaz. `getEquippedGameItems` `item.game.slug`'a göre filtreliyor `[rapor kanıtı user.item.service.ts:622 — bu koşuda açmadım]`; doktrin item'larının `gameId`'sine dokunan her hamle taşıma betiği olmadan **yasaktır.** Bu yüzden `Game.slug='doctrine'` fikri tamamen düşüyor (§2 R-3).

### Ş-12 · Tahsilat yolu olmadan ürün satılmaz
`ai-automation-core/SKILL.md:288`: **"Sabit kural: ödeme akışı ilk günden kurulur. Tahsilat yolu olmayan teklif satılmaz."**
**Şart:** USD'ye bağlanacak her kostüm için **Restore Purchases** yolu (Apple 3.1.1) ürünle **aynı** turda iner. Kanca ile ayrı tabloya teslim edilen non-consumable, restore'da görünmezse iade/şikâyet üretir.

### Ş-13 · Tek değişken kuralı + sinyal eşiği ÖNCE yazılır
`SKILL.md:701-709`: *"Yayına almadan önce yaz: kaç gösterim/tıklama/dönüşüm birikmeden karar vermeyeceğim? Eşiği sonradan belirlemek, gürültüyü sonuç sanmaktır."* + *"bir turda BİR şey değişir."*
**Şart:** ilk kostüm SKU'su tek başına ship edilir, o turda başka hiçbir mağaza yüzeyi değişmez, ve **çürütme eşiği önceden yazılır** (katalog K4 zaten yazmış: ≥%8 açılır · %3-8 yalnız pass · <%3 tez çürüdü, `katalog:80`).

### Ş-14 · Elenen alternatif yazılır
`SKILL.md:682-699`: *"seçtiğin stratejinin yanına elenen alternatifi ve ELEME GEREKÇESİNİ yaz… tek seçenek sunulduğunda insan onu savunmaya çalışır ve 'neden bu?' sorusunu atlar."*
**Şart:** §3'teki her kanonik karar, yanında elenen alternatifiyle kayda geçer. Bu belgede uygulandı.

### Ş-15 · EN+TR lock-step somut dosya çiftidir
MEMORY demir kuralı; somut karşılığı `[KANIT — bu koşuda açtım]`: `CryptoHighway/Localization/en.lproj/Localizable.strings` + `tr.lproj/Localizable.strings`.
**Şart:** karakter adı · element adı · kostüm adı · kuşanma copy'si · misafir kapısı cümlesi — **aynı commit'te iki dosya.** Faz "bitti" kriterine yazılır, faz sonuna bırakılmaz.

### Ş-16 · Harcama kapısı: yeni ses varlığı YOK
MEMORY `feedback_money_in` + katalog Kova-3. Bugünkü harcamasız kaynak doğrulandı `[KANIT — bu koşuda açtım]`: `ContentPacks/gen-bushido-tiers.py` mevcut; `DoctrineAtmosphere.palette()` **üç** saf `Color(hex:)` paleti taşıyor, dosya varlığı değil.
**Şart:** element sunumu v1'de **yalnız accent hex + mevcut motif**. Yeni `.caf` yasak; `sfxKey` alanı şemaya **hiç yazılmaz** (yokluk korkuluktur). Karakter portreleri `gen-bushido-tiers.py` grameriyle üretilir — para **0**, emek S/M.

### Ş-17 · 120Hz beyanı fazın "bitti" kriterindedir
MEMORY `feedback_performance_budget` + `feedback_device_freeze_fix` + `feedback_animation_lifecycle` + `feedback_canvas_stateless`.
**Şart:** yeni karakter ekranı için üç madde yazılı beyan edilir: (a) kökte `overlayPreferenceValue`/`anchorPreference` **YOK**; (b) her `repeatForever`'a `onDisappear`; (c) `TimelineView+Canvas` config'i index-hash'ten. Ölçüm: iPhone Air, main thread 8,33 ms, hitch ≤5 ms/s.

---

## §2 · SKİLLERİN REDDETTİKLERİ
*(tasarımın hangi parçası · neden · yerine ne)*

### R-1 · RET — "doktrin karakterleri drop olarak düşsün, primalden zor"
**Neden.** Drop, bugün **parayla hızlandırılabilir bir raydır.** Zincir kodda tam: abonelik master item'ları → `cpsMasterLimit` → `appliedCombo` → `calculateDrop(consumedCombo)` → tiered drop `[rapor zinciri; bu koşuda havuz sorgusunu ve `ensureTradePairForItem` çağrısını doğruladım: `lfa.drop.ts:136-142` ve `:159`]`. Bir nesne drop olduğu anda **"asla satın alınmaz" cümlesi yalan olur.** Ek olarak `13-esikler.md` ve MEMORY'nin sahte-kıtlık yasağı, yayımlanan bir nadirlik oranının **ölçülmüş** olmasını şart koşar; "primalden zor" bugün ölçülmemiş bir sayıdır.
**Yerine.** Karakter **yalnızca** rank veya etkinlik ödülüdür. Kostüm **hiçbir zaman** drop değildir. Ultra-nadir drop iştahı, mevcut relik/tier merdiveninde zaten yaşıyor ve orada kalır.

### R-2 · RET — "karakterler güç taşısın" (element/hayvan/robot gücü v1'de)
**Neden — brief'in sorduğu döngü sorusunun kanıtlı cevabı.** LFA **sıralamasında** döngü yoktur: `[KANIT lfa.redis.ts:191-200 — bu koşuda açtım]`
```
// Leaderboard skoru = Omegatsu fazında (3.7s) kullanıcının parmakla yaptığı RAW tap sayısı.
// Combo/damage çarpanı YOK
scoreBN += 1n;
```
**Ama tehlike leaderboard rayında değil, ETKİNLİK rayındadır — brief bunu sormuyor, kod söylüyor.** `[KANIT orders.service.ts:23-29 — bu koşuda açtım]`:
```
/** Metric → Order katkı puanı (küçük ağırlık; cap YOK — kolektif emek …). */
const ORDER_POINTS = { OMEGATSU_COMPLETE: 1, LFA_DROP: 2, TRADE_COMPLETE: 2, FIGHTARENA_BOUT: 2 };
```
`LFA_DROP` **item-çarpanlı** bir metriktir ve Order rayında **iki kat ağırlıklı, tavansız**. Sezon rayında da `LFA_DROP: 30` `[rapor kanıtı season.service.ts:38-44 — dailyCap 30 sınırlıyor, bu koşuda cap mekanizmasını `season.service.ts:280-285`'te doğruladım]`. Etkinlik skoru rayında **hiç cap yok** `[rapor kanıtı events.service.ts:210-232]`.
Yani: **karakter etkinlik ödülü olur + karakter güç taşır → güç → drop → LFA_DROP → etkinlik/Order skoru → daha çok karakter.** Döngü kapanır ve girişi paradır.
**Yerine.** `Regalia` tablosunda **sıfır sayısal kolon** (§6 K-1) + `EFFORT_METRICS` allowlist'i (§6 K-6). Element/hayvan/robot v1'de **anlatı**dır, mekanik değil.

### R-3 · RET — "karakter Item olsun / `Game.slug='doctrine'` yeni oyun satırı"
**Neden.** `equipUserItem` yolu **Item zorunlu kılıyor** ve slot 1-3'e kelepçeli `[rapor kanıtı user.item.service.ts:698-710]`; ayrıca yeni `Game` satırı `/games` listesine düşer ve oyunculara **oynanamaz bir oyun** gösterir. Daha ağırı: doktrin item'larının `gameId`'sini oynatan her hamle, bugün doktrin kuşanmış oyuncunun kuşamını `getEquippedGameItems` filtresinden **sessizce düşürür** — 25.000-120.000 Gold ödemiş oyuncunun atmosferi kendiliğinden söner. Ş-11 ihlali.
**Yerine.** `Regalia` + `UserRegalia` + `UserLoadout` — kendi tabloları, kendi yolu. LFA equip yolu **hiç açılmaz.** Katalog `:52` zaten `Regalia`'yı planlamış; bu hat oraya **biner**, yeni migration turu açmaz.

### R-4 · RET — "brandGold yalnız karaktere ait olsun"
**Neden.** `[KANIT — bu koşuda saydım: `grep -rn brandGold --include="*.swift"` = **256** kullanım]`. Token bugün satın alınabilir Gold parasının da rengi. "Münhasırlık" iddiası prod'da yanlış; ayrıca 256 noktalık refaktör, harcamasız-değişiklik ve 120Hz bütçesi kapılarını gereksiz yere zorlar.
**Yerine.** Ayrım renkle değil **FORM**la: nameplate geometrisi (kapalı çelik çerçeve = kostüm · açık çerçeve + köken damgası = karakter) + kalıcı `RANK 1 · LFA · 2026-08` satırı. `SKILL.md:481`: *"iddia edilmeyen şey çürütülemez; okuyucu kendi çıkardığı sonuca daha çok inanır."*

### R-5 · RET — "3 karakter = mevcut `avatars/human/` dosyaları, sıfır sanat"
**Neden.** `[KANIT — bu koşuda açtım: `avatar.service.ts:4` `export type AvatarKind = 'ai' | 'animal' | 'human'` — liste herkese açık]` ve `[KANIT user.schema.ts:66,96,107,116 — `avatarUrl: z.string().url().optional()`, allowlist/bucket kontrolü YOK]`. Bir rank ödülü, Gün-1 misafirin bedava taktığından — hatta elle PATCH edilebilenden — ayırt edilemezse **ödül değildir.**
**Yerine.** Karakterin kendi portre namespace'i: `portraitRef` bir **kod**'dur (`character.keeper`), URL değil; yerel asset'e çözülür. 3 base SVG, `gen-bushido-tiers.py` grameriyle. Para **0**, emek S/M.

### R-6 · RET — "doktrinler artık kostüm olacak" cümlesinin düz okuması
**Neden.** Doktrin relikleri bugün **Order aidiyetinin taşıyıcısı** ve oyunun en büyük Gold sink'i. Relikleri Regalia'ya çevirmek: (a) Order'ın kökünü keser (ORDERS_ENABLED canlı) `[rapor kanıtı orders.service.ts:67-95 prefix-sahiplik sayımı]`; (b) aynı nesneye iki fiyat (335.000 Gold **ve** USD) doğurur — kataloğun TEMPEST TAM SET'i reddederken kullandığı **birebir eleme kriteri** `[katalog:214-220]`.
**Yerine.** Anlam ayrıştırılır: **DOKTRİN = hat/Order + relikleri (Defter A, dokunulmaz)** · **KOSTÜM = o doktrinin görsel dili, ayrı nesne (Defter B).** Reader'ın cümlesi karşılanır — doktrinin *görünüşü* kostüm olur — satın-alınabilirlik yaratmadan ve Order'ı öldürmeden.

### R-7 · RET — "READER" ve "HACKER" adlarının olduğu gibi kullanılması
**Neden.** (a) "The Reader" bu projede **kullanıcının kendi unvanı** `[rapor kanıtı MantraVault.swift:49-70 — 35 kullanım]`; onu başkalarının kazanabildiği bir karakter yapmak unvanın anlamını sulandırır. (b) Gerçek coin adları taşıyan, SIMULATED çerçeveli, submission hazırlığındaki bir finans-temalı uygulamada oynanabilir bir **"Hacker"** kimliği bir App Store inceleme yüzeyidir. `feedback_language_tone` (integrity çerçevesi) da bu yönde.
**Yerine (öneri — §8'de Reader kararı).** READER **oyuncunun unvanı olarak kalır**, kazanılabilir karakter olmaz. Üç kazanılabilir karakter: **KEEPER** (sabırlı inanan) · **RUSHER** (sabırsız inanan) · **BREAKER** (yalancı bozguncu).

### R-8 · RET — "10 element" v1'de
Ş-5 + Ş-6 gereği. **Yerine:** 3 element, karakter başına 1:1 sabit. Kalan 7 `Sealed.` — "coming soon" **yasak**, `Sealed.` mührü kanonik `[ANA PLAN §4.5 karanlık-vaat yasağı]`.

### R-9 · RET — karakter gücünün Terminal'e/kaldıraca bağlanması
Dört raporun dördü de reddetti; kaldıraç satmak P2W'dir. **Yerine hiçbir şey konmaz.**

### R-10 · RET — "etkinlik eşiği 60" gibi türetilmemiş sayılar
`SKILL.md:493`: dayanağı olmayan puan **verilmez**, `[ARAŞTIRILMADI]` yazılır ve **ne yapılacağı** yazılır.
**Yerine.** İlk etkinlik **ödülsüz kalibrasyon turu** olarak koşar; eşik `percentile_cont(0.7)` ölçümünden sonra, **ikinci** etkinlikten itibaren yazılır.

---

## §3 · KABUL EDİLEN TASARIM — kanonik hâli

### 3.1 · Karakter nedir, kostüm nedir

| | **KARAKTER** | **KOSTÜM** | **RELİK (mevcut)** |
|---|---|---|---|
| Nedir | Kuşanan İNSAN — kim olduğun | Onun üstündeki görsel dil | Doktrin hattının parçası |
| Tablo | `Regalia` kind=`CHARACTER` | `Regalia` kind=`COSTUME` | `Item` (dokunulmaz) |
| Defter | **B / EARNED** | **B / EARNED + PURCHASED** | **A** |
| Nasıl gelir | rank ödülü · etkinlik ödülü — **başka yol YOK** | etkinlik · pass şeridi · (ölçümden sonra) USD | drop · Kervan Gold'u |
| Drop havuzu | **yapısal olarak imkânsız** (Item değil) | **yapısal olarak imkânsız** | bugün var — §8/K-1 kararı |
| Order'a sayar mı | evet (kazanılmış köken) | hayır | evet (bugünkü taşıyıcı) |
| Yaldızlanır mı | hayır | hayır | evet (25 Omegatsu, takılıyken) |
| Sayısal etki | **SIFIR** — şemada sayısal kolon yok | **SIFIR** | mevcut config'i neyse o |

**Elenen alternatif:** karakteri `Item` yapmak. **Eleme gerekçesi:** Item olan her şey drop havuzuna girebilir, pazarda listelenebilir, yaldızlanabilir ve `equipUserItem`'ın 3-slot kelepçesine takılır — dördü de tasarımın tezini çürütür.

### 3.2 · Hangi slot, hangi ekran

**Slot:** yeni tablo `UserLoadout { userId @unique, characterId?, costumeId? }` — **iki alan, beş değil.** `elementCode`/`animalCode`/`machineCode` v1'de **yazılmaz** (nullable kolon bir vaattir; bir UI onu okuduğu an karanlık vaattir).
**Ekran:** Activity ekranındaki mevcut kimlik kartından açılan yeni sheet. Gerekçe: `CharacterHeroCard.swift` zaten orada yaşıyor `[KANIT — 688 satır, NewComponents/Activity/]`; **MainFlowRouter'a yeni rota eklenmez** (46 rota var), yeni navigator girişi açılmaz, en ucuz ve en doğru yüzey budur. Direktifin *"LFA slotuna değil başka yerde"* şartı böylece hem karşılanır hem sıfır navigasyon borcu üretir.

### 3.3 · v1 KAPSAMI — ve KESİLENLER adıyla

**AÇILAN — 3 karakter (Reader'ın direktifi, karar yükü tavanında):**

| Karakter | Arketip | Element (1:1 SABİT — seçilmez) | Portre kodu |
|---|---|---|---|
| **KEEPER** | sabırlı inanan | **Kr — Kripton** · lazer ve aydınlatma | `character.keeper` |
| **RUSHER** | sabırsız inanan | **Al — Alüminyum** · hız ve soğutma | `character.rusher` |
| **BREAKER** | yalancı bozguncu | **U — Uranyum** · dayanıklılık ve yıkım | `character.breaker` |

**AÇILAN — 3 kostüm** (mevcut palet, yeni varlık yok) `[KANIT DoctrineAtmosphere.palette() — bu koşuda açtım, üç saf Color(hex:) paleti]`: `costume.bushido` (sıcak altın) · `costume.tempest` (yüklü cyan) · `costume.tetsu` (molten turuncu).

**KESİLENLER — adıyla, hepsi `Sealed.`:**
- **7 element:** Karbon (C) · Hidrojen (H) · Oksijen (O) · Azot (N) · Silisyum (Si) · Demir (Fe) · Lityum (Li)
- **HAYVAN ekseni tamamı** — direktifte liste yok, uydurulmaz
- **ROBOT/AI ekseni tamamı** — `avatar.service.ts:4`'teki `ai|animal|human` üçlüsü v1'de bu hatta **bağlanmaz**
- **READER karakteri** — oyuncunun unvanı olarak kalır (R-7)
- **4. kostüm hattı** · **kostümün tier varyantları** · **element başına ses/palet**
- **Element seçme ekranı** — element menü değildir

**Toplam v1:** 3 karakter × 1 sabit element × 3 kostüm = **9 sunum**, **1 seçilebilir eksen**, **3 seçenek**. Karar yükü tavanı korunur.

### 3.4 · Kazanma yolları — DROP ÇELİŞKİSİ ÇÖZÜLMÜŞ

Direktifin iç çelişkisi: ilk cümle "drop olsun ama primalden zor", ikinci cümle "drop olarak DEĞİL". **Kanıtla çözüm:**

> **HÜKÜM: "drop olarak değil" kazanır. İkisi birden DEĞİL.**
> **Gerekçe (tek cümle):** drop, bugün parayla hızlandırılabilen bir raydır `[KANIT lfa.drop.ts:136-142 havuz + abonelik→combo→drop zinciri]`; bir kimlik nesnesi drop olduğu anda "kazanılır, satın alınmaz" cümlesi yalan olur ve tasarımın tek tezi ölür.
> **Reader'ın drop iştahının onurlandırıldığı yer:** relik/tier merdiveni — orada zaten var ve orada kalır. Kimlik nesnesi oraya girmez.

| Nesne | Yol 1 | Yol 2 | Yol 3 | ASLA |
|---|---|---|---|---|
| **KARAKTER** | **Rank ödülü** — yalnız aylık, yalnız LFA panosu | **Etkinlik ödülü** — kalibrasyon turundan sonra yazılan eşik | — | drop · USD · Gold · pass |
| **KOSTÜM** | **Etkinlik ödülü** | **Pass premium şeridi** (beyan edilmiş satın alma — dürüst) | **USD** (yalnız K4 tek-değişkenli tur ≥%8 verirse) | drop · Gold sink'ini yamyamlamak |

Her `UserRegalia` satırı **kökenini kalıcı taşır** (`acquisition` + `sourceLabel`), ve köken **her zaman görünür**: `EARNED · NOT FOR SALE` / `PURCHASED · NO POWER`. Aynı tabloda iki köken varsa köken gizlenemez — yoksa ayrımın var oluş sebebi silinir.

### 3.5 · Yeni kanon cümlesi (EN + TR)

**AŞAMA 1 — submission öncesi, BUGÜN (`Onboarding.swift:326` + `en.lproj:1048` + `tr.lproj:1120`).** Karakterler henüz yok; iddia var olan gerçeğe taşınır (katalog K5 kararı):
- **EN:** `"Wear a doctrine and the whole world answers. The gild on it is earned in play — never bought."`
- **TR:** `"Bir doktrin kuşan, bütün dünya cevap versin. Üzerindeki yaldız oyunda kazanılır — asla satın alınmaz."`
- **Dayanak kodda:** yaldız yalnız takılıyken 25 Omegatsu ile gelir, `gildedAt` kalıcı, satın alınamaz `[rapor kanıtı identity-mastery.service.ts]`.

**AŞAMA 2 — karakterler indiğinde, aynı üç dosya.** Sistemin kendisi doğrulayınca:
- **ANA / EN:** `"Costumes are bought or earned. The character who wears them is only ever earned — by rank, or by event."`
- **ANA / TR:** `"Kostüm satın alınır ya da kazanılır. Onu giyen karakter yalnızca kazanılır — sıralamayla ya da etkinlikle."`
- **KISA / EN** (dar yüzeyler, leaderboard satırı, boş durum): `"Cloth is bought. Character is earned."`
- **KISA / TR:** `"Kumaş satın alınır. Karakter kazanılır."`

**Misafir kapısı (zorunlu, A1) — "coming soon" YASAK:**
- **EN:** `"Link your account to be ranked."` · **TR:** `"Sıralanmak için hesabını bağla."`
Gerekçe `[KANIT account-link.guard.ts:65-83 — bu koşuda açtım: `getExcludedRewardUserIds` bot ∪ `isGuest:true`]`. GUEST %100 canlı. Her iki kazanım yolu da bu kümeyi dışlıyor ⇒ **karakterler bugünkü tasarımda her misafire yapısal olarak erişilmez.** Oyunun manşet kimlik sistemi hunisinin en geniş dilimine kapalıysa bu `SKILL.md:331` S0b (huni parçası) ihlalidir. v1 misafire **dürüst bir kapı** gösterir.

### 3.6 · İsimlendirme kararı

| Konu | Karar | Gerekçe |
|---|---|---|
| **Karakter adları** | EN, çevrilmez; iki dil dosyasında da aynı (`KEEPER`/`RUSHER`/`BREAKER`) | BUSHIDO/TEMPEST/TETSU emsali; özel isim çevrilmez |
| **Element sunumu** | **Sembol + yerelleştirilmiş ad**: `Kr · Kripton` / `Kr · Krypton` | Sembol evrensel; ad çevrilir. Element **bir satırdır**, bir ekran değil |
| **"Doktrin" anlam kayması** | **YAPILMAZ.** DOCTRINE = hat + Order + relikleri (mevcut anlam korunur). Kuşanılan görsel katmanın adı **COSTUME/KOSTÜM**, teması doktrinin adını taşır: "BUSHIDO Costume" | `orders.service.ts` prefix semantiği ve `glossary_lfa`/`glossary_naming` bozulmaz; Reader'ın "doktrinler kostüm olacak" cümlesi *görünüş* düzeyinde birebir karşılanır |
| **"SET"** | DONUK — `SetCompletionHost` bugünkü anlamını korur | Çakışan üçüncü anlam üretilmez |
| **Yeni sözlük mührü** | `CHARACTER` · `COSTUME` · `RELIC` · `LOADOUT` · `DOCTRINE` · `ORDER` | `glossary_naming.md`'ye aynı turda yazılır |

---

## §4 · KODA DÖNÜŞÜM — faz tablosu

> Her satır uygulanabilir: dosya, kolon, seed adı verildi. Boyut: XS<S<M<L.

### ÖNCÜL — bu hat BAŞLAMADAN inmesi gerekenler

| Faz | İş | Dosya / kolon | Boyut | Bağımlılık | Açılış etkisi |
|---|---|---|---|---|---|
| **P0** | **K1 Highway Pass sözleşme onarımı** — kazanılan tier sezon sonrası da claim edilebilir | `season.service.ts` `claimReward` arşiv dalı + `getSeasonHome` arşiv modu + `HighwayPassView.swift:730` copy | S | yok | **AÇILIŞIN KENDİSİ** — Sezon 1 **19 Ağustos** |
| **P1** | Prod gerçeği sorgusu (tek koşu) — `SELECT count(*) FROM "Item" WHERE status='ACTIVE' AND consumable=false AND "itemCode" NOT IN (…)` + doktrin `gameId` null mı + doktrin-kuşanan payda + misafir/DAU oranı | salt-okunur | XS | yok | hayır |
| **R1** | Rank ödülü **çift-grant onarımı** | `leaderboard.reward.service.ts:240` (`existing.status==='COMPLETED'` tek atlama) vs `:340` (`COMPLETED_WITH_ERRORS` yazılıyor) `[KANIT — bu koşuda ikisini de açtım]` → atlama koşuluna `COMPLETED_WITH_ERRORS` eklenir **veya** grant başına idempotency anahtarı | S | yok | hayır |
| **R2** | **Drop havuzu kimlik sızıntısı + otomatik GOLD pair'i** — İKİ dosya: `lfa.drop.ts:136-142` **ve** `lfa-leaderboard-reward.worker.ts:69-77` `[KANIT — ikisini de açtım, aynı sorgu]`; ayrıca `lfa.drop.ts:159` `ensureTradePairForItem` bedava düşen reliği anında Gold'a likit yapıyor | S | **Reader kararı (§8-1)** | hayır |
| **R3** | Doktrin seed'inde `gameId` null riski | `scripts/seed-bushido-line.ts` (+tempest/tetsu ikizleri) | XS | yok | hayır |
| **R4** | Canon cümlesi AŞAMA 1 (§3.5) | `Onboarding.swift:326` · `en.lproj:1048` · `tr.lproj:1120` | XS (3 satır) | yok | hayır — mevcut build turuna biner |

### FAZ 0 — KAĞIT (KOVA 1'e sığan tek parça)

| Faz | İş | Dosya | Boyut | Bağımlılık | Açılış etkisi |
|---|---|---|---|---|---|
| 0.1 | Uygulama planı + checklist, **uygulamadan ÖNCE commit** | `docs/implementation_doctrine_characters.md` | XS | Ş-9 | hayır |
| 0.2 | **Skor invaryant testi** — hiçbir karakter/kostüm alanı `scoreBN`'i oynatamaz; `lfa:leaderboard:{daily,weekly,monthly}` zset'leri bit-bit aynı | yeni `tests/lfa/leaderboard-invariance.test.ts` (pinlenen: `lfa.redis.ts:191-200`) | XS | yok | hayır — **submission regresyon sigortası, bağımsız değeri var** |
| 0.3 | Korkuluk metni (§6) runbook'a | `LAUNCH_FLAGS_RUNBOOK.md` yanına 1 blok | XS | yok | hayır |
| 0.4 | İsim kanonu review denetimi (R-7) + sözlük mührü | `glossary_naming.md` | XS | §8-2 | hayır |

### FAZ 1 — NUMUNE (front-end only, Ş-3) · **Reader onay kapısı**

| Faz | İş | Dosya | Boyut | Bağımlılık | Açılış etkisi |
|---|---|---|---|---|---|
| 1.1 | Karakter loadout sheet — hardcoded **1 karakter (KEEPER) + 1 kostüm (BUSHIDO)**, sıfır backend | yeni `CryptoHighway/View/Character/CharacterLoadoutView.swift` (≤400) | S | FAZ 0 | **EVET → KOVA 2** |
| 1.2 | Portre + köken damgası bileşeni (`RANK 1 · LFA · 2026-08`) | yeni `.../Character/CharacterPortraitView.swift` (≤300) | S | 1.1 | EVET |
| 1.3 | Kostüm şeridi (3 mevcut palet) | yeni `.../Character/CostumeStripView.swift` (≤300) | S | 1.1 | EVET |
| 1.4 | Karanlık doğuş: `CH_CHARACTERS_ENABLED` compile-flag + geri-alma yolu | `AppConfig` / build settings | XS | 1.1 | EVET |
| 1.5 | EN+TR **aynı commit**: `character.keeper.name`, `character.element.kr`, `costume.bushido.name`, `character.origin.rank`, `character.guest.gate` | `en.lproj` + `tr.lproj` | XS | 1.1 | EVET |
| 1.6 | 120Hz beyanı + ölçüm (Ş-17) | numune PR açıklaması | XS | 1.1 | EVET |
| 1.7 | `referans/24 §6` formatında teslim: 4 eşik seti, her ekranın **tetikleyen öğe** satırı dolu | `implementation_doctrine_characters.md` içine | S | 1.1-1.6 | EVET |
| **1.8** | **Portreler** — 3 base SVG, `gen-bushido-tiers.py` grameri (96×96, 4px grid) | `ContentPacks/gen-bushido-tiers.py` + yeni imageset'ler | S/M | **yalnız 1.7 ONAYLANDIYSA** | EVET |

### FAZ 2 — ŞEMA (K4'ün Regalia migration'ına BİNER, ayrı tur açmaz)

| Faz | İş | Kolon / seed | Boyut | Bağımlılık | Açılış etkisi |
|---|---|---|---|---|---|
| 2.1 | `Regalia` tablosu — `id · code @unique · kind('CHARACTER'\|'COSTUME') · acquisition('EARNED'\|'PURCHASED') · portraitRef · accentHex · elementSymbol · nameKey · status`. **Sayısal kolon YOK. `sfxKey` YOK.** | `prisma/schema.prisma` + migration | M | FAZ 1 onayı + K4 | EVET → KOVA 2 |
| 2.2 | `UserRegalia` — `userId · regaliaId · acquisition · sourceLabel · grantedAt`, **`@@unique([userId, regaliaId])`** | aynı migration | — | 2.1 | EVET |
| 2.3 | `UserLoadout` — `userId @unique · characterId? · costumeId?` **(iki alan)** | aynı migration | — | 2.1 | EVET |
| 2.4 | CHECK: `kind='CHARACTER' → acquisition='EARNED'` | migration SQL | XS | 2.1 | EVET |
| 2.5 | CI korkuluk testi: migration SQL'inde `Regalia\|UserRegalia\|UserLoadout` bloklarında `INTEGER\|BIGINT\|DECIMAL\|DOUBLE\|REAL` bulursa **build kırılır** | `tests/schema/regalia-no-numeric.test.ts` | S | 2.1 | EVET |
| 2.6 | Seed | `scripts/seed-characters-v1.ts` → `char.keeper`, `char.rusher`, `char.breaker`, `costume.bushido`, `costume.tempest`, `costume.tetsu` | S | 2.1 | EVET |

### FAZ 3 — TESLİM RAYI (yeni kod — "sıfır kod" iddiası düştü)

| Faz | İş | Dosya | Boyut | Bağımlılık | Açılış etkisi |
|---|---|---|---|---|---|
| 3.1 | `grantReward`'a `REGALIA` dalı — **`addUserItemByCode`'a ASLA düşmez** | `reward.service.ts:20-36` `[KANIT — açtım: bugün yalnız P1X/GOLD/ITEM]` | S | FAZ 2 | EVET |
| 3.2 | Rank ödülü: worker REWARD_TABLE'ına `fixedRegaliaCode?`; rastgele havuz yalnız fallback; **yalnız aylık, yalnız LFA** | `lfa-leaderboard-reward.worker.ts:54-77` | M | 3.1 | EVET |
| 3.3 | Etkinlik ödülü: `RewardTierConfig`'e `regalia?: string[]` | `events.service.ts:28-33` `[KANIT — açtım: bugün `gold?` + `items?`]` + grant dalı | S | 3.1 | EVET |
| 3.4 | **`EFFORT_METRICS` allowlist sabiti** — tek yerden okunur, `LFA_DROP` dışarıda; üç raya birden kapı | yeni `src/features/rewards/effort-metrics.ts` + guard: `orders.service.ts:24-29` · `season.service.ts` XP_CONFIG · `events.service.ts` tickEventScore | S | 3.1 | EVET |
| 3.5 | Order türetmesine kazanılan-kaynak dalı (R2 sonrası aidiyetin kazanılabilirliği korunur) | `orders.service.ts:64-101` | S | R2 + 3.1 | EVET |

### FAZ 4 — YÜZEYLER (ölü buton olmaması için v1'in gerekçesi)

| Faz | İş | Dosya | Boyut | Bağımlılık | Açılış etkisi |
|---|---|---|---|---|---|
| 4.1 | **Leaderboard satırı seyirci yüzeyi** — kozmetik batch'e paralel `UserRegalia` dalı (Regalia `Item` olmadığı için mevcut `userItem` sorgusu onu görmez) | `leaderboard.service.ts` kozmetik batch (~:393-425) | **M** | FAZ 3 | EVET |
| 4.2 | Misafir kapısı — dürüst metin, "coming soon" yasak | `account-link.guard.ts:65-83` sonucunun UI karşılığı + `en/tr.lproj` | S | FAZ 3 | EVET |
| 4.3 | `storefront-guard` surface union'ına `'regalia'` (bugün **7** değer) | `src/features/purchase/storefront-guard.ts:30-37` `[KANIT — açtım: caravanItem, packDefinition, subscriptionPlan, offerTemplate, seasonPremium, topUp, tierGrant]` | S | FAZ 3 | EVET |
| 4.4 | Order/kostüm çelişkisi kararı (§8-4) — Order kostümü okur **ya da** UI gerçeği söyler | `orders.service.ts:64-101` veya kostüm ekranı copy'si | S | §8-4 | EVET |
| 4.5 | Restore Purchases yolu (Ş-12) — yalnız USD kostümü açılırsa | StoreKit + `UserRegalia` teslim kancası | M | K4 kararı | EVET |

### FAZ 5-6 — KİTAPLIK (kapılı; eşik tutmazsa HİÇ açılmaz)

| Faz | İş | Kapı |
|---|---|---|
| 5 | 4. kostüm hattı · 2. karakter partisi | **≥%8 attach** (katalog K4 çürütme eşiği) |
| 6 | Pass premium şeridine kostüm; Sezon 2 seed'i; `SeasonRewardTier` kolonu | **S3 = "Sezon 2 var" kararı**; "yok" ise faz düşer |
| W | Element/hayvan/robot mekaniği | **Ayrı migration, ayrı karar. v1'de yazılmaz.** |

**Zorunlu sıra:** `P0 → P1 → R1,R3,R4 → R2(karar) → FAZ 0 → FAZ 1 → [READER ONAYI] → 1.8 → FAZ 2 → FAZ 3 → FAZ 4 → [ÇÜRÜTME EŞİĞİ] → FAZ 5 → [S3] → FAZ 6`

---

## §5 · AÇILIŞ KARARI — submission'dan ÖNCE mi SONRA mı

### Dürüst cevap: **SONRA. Üç istisna dışında.**

**Neden — üç bağımsız kapı aynı yönü gösteriyor:**

1. **MONEY IN tanımı (`referans/17:9`).** Trafik + dönüşüm ikisi birden. Karakter hattı trafiğe **0** dokunuyor. Dönüşüme dokunan tek parçası (USD kostümü) FAZ 4'ten önce mümkün değil ve zaten ölçüme kapılı. ⇒ **KOVA 2/3.**
2. **Near-to-money testi (MEMORY).** Tier 1 = StoreKit/ASC. Bu hattın en yakın parçası bile Tier 3. Aynı 8 gün içinde K1 (**S**, "ilk ödeyen müşterinin ödülü yanar") **hâlâ inmedi.** `feedback_near_to_money` + `feedback_money_in` gereği: **K1 inmeden bu hattın hiçbir kod fazı başlamaz.**
3. **`references/06 §0.5`.** Satış kapanmadı → prototip. Prototip = front-end only. Migration = kurulum = **sınırın öte yakası.**

**Ek olarak, `references/05:439-448`'in dört maliyeti** aşırı inşa için: yavaşlık · momentum kaybı · **zamanlama kaybı** · doğrulamadan önce enerji tükenmesi. Sezon 1 sekiz gün içinde bitiyor; zamanlama kaybı burada teorik değil, takvimli.

### ÖNCE gidebilen üç parça (hepsi bağımsız değerli, hiçbiri karakter hattına bağımlı değil)

| Parça | Neden şimdi | Boyut |
|---|---|---|
| **R4 — canon cümlesi AŞAMA 1** | Prod'da yaşayan bir iç-tutarlılık ihlali ve inceleme yüzeyi; 3 satır; mevcut build turuna biner | XS |
| **0.2 — leaderboard invaryant testi** | 83 test dosyasının hiçbiri bu canlı invaryantı tutmuyor `[rapor kanıtı]`; submission öncesi regresyon sigortası; karakter hattından bağımsız değeri var | XS |
| **R1 + R2 + R3 — bütünlük onarımları** | Üçü de bugünkü kod hatası; karakter hattı gelmese de doğru. R2 Reader kapısına bağlı | S |

### Dürüstlük itirafı (gizlenmiyor)
FAZ 0'ın kod satırı sıfırdır **ama maliyeti sıfır değildir**: markdown + test + prod sorgusu + isim kanonu + **The Reader'ın okuma ve karar yükü.** KOVA 1'de zaten 11 zorunlu kalem ve 8 gün var. FAZ 0'ın tamamı değil, yalnız **0.2 (invaryant testi)** ve **R4** KOVA 1'e sığar; plan dosyasının kendisi KOVA 2'dir.

---

## §6 · KORKULUKLAR — şema düzeyinde yapısal olarak imkânsız kılınacaklar

> Kural: bir korkuluk **kod incelemesiyle** değil, **derlenemez/çalışamaz** olmakla uygulanır.

| # | Korkuluk | Nasıl yapısal olur | Neyi imkânsız kılar |
|---|---|---|---|
| **K-1** | `Regalia`/`UserRegalia`/`UserLoadout` **sıfır sayısal kolon** | `tests/schema/regalia-no-numeric.test.ts` migration SQL'ini tarar; `INTEGER\|BIGINT\|DECIMAL\|DOUBLE\|REAL` bulursa **CI kırılır** | Karakterin bir gün "stat" kazanması. `VIPStatusView.swift:386`'nın *"Leaderboard scores are raw taps: earned in play, never bought"* cümlesinin yalana dönmesi |
| **K-2** | `kind='CHARACTER' → acquisition='EARNED'` DB **CHECK** | migration SQL constraint | Karakterin USD'ye bağlanması — kod hatasıyla bile |
| **K-3** | Regalia `Item` **değildir** | Ayrı tablo; `lfa.drop.ts` ve worker `prisma.item.findMany` çekiyor `[KANIT — ikisi de açıldı]`; `equipUserItem` `item.game.slug` istiyor | Drop havuzuna girme · pazarda listelenme · yaldızlanma · LFA slot 1-3'e takılma — **dördü birden** |
| **K-4** | `applyItemEffect` 5-kod listesi **BÜYÜMEZ** | Mutasyon testi: listeye 6. kod eklenince test kırılır | Karakterin LFA mekaniğine sızması |
| **K-5** | Grant tekilliği | `UserRegalia @@unique([userId, regaliaId])` + grant `upsert` | Çift-grant — dağıtım işi yeniden koşsa bile. Tekil kimlik nesnesinde çift grant "yuvarlama hatası" değil, **nesnenin anlamının ölümü** |
| **K-6** | `EFFORT_METRICS` allowlist, **tek sabit** | `effort-metrics.ts`; üç ray da (Order/Sezon/Etkinlik) buradan okur; `LFA_DROP` **listede yok** | Para → drop → metrik → kimlik ödülü döngüsü. `[KANIT orders.service.ts:23-29 — LFA_DROP:2, cap YOK]` |
| **K-7** | `UserLoadout` DTO'sunda sayısal alan **yok** | Kontrat testi, DTO şeması | İstemcinin bir gün karakterden çarpan okuması |
| **K-8** | Ses varlığı yasağı | `sfxKey` kolonu **hiç yazılmaz** — yokluk korkuluktur | Harcama kapısının sessizce delinmesi |
| **K-9** | Skor invaryantı | `tests/lfa/leaderboard-invariance.test.ts`; zset'ler bit-bit karşılaştırılır | Kimlik katmanının `scoreBN`'e dolaylı temas etmesi |
| **K-10** | `portraitRef` bir **KOD**tur, URL değil | Kolon tipi + yerel asset çözümleyici; `avatarUrl`'un aksine allowlist'i yapısal (`[KANIT user.schema.ts:66 — avatarUrl'de allowlist YOK]`) | Rank ödülünün Gün-1 misafirin bedava taktığından ayırt edilememesi |
| **K-11** | Karanlık doğuş | `CH_CHARACTERS_ENABLED` compile-flag + backend flag; **çifte karanlık** (`seed-season.ts` emsali) | Yarım hattın kazara canlıya çıkması |
| **K-12** | Misafir kapısı dürüsttür | Copy sabiti; `"coming soon"` string'i CI grep'iyle yasak | Karanlık vaat |

---

## §7 · RİSK + ERKEN UYARI SİNYALLERİ

`SKILL.md:719-731` öncü/gecikmeli gösterge kuralı: *"soru 'sayı iyi mi' değil, 'bu sayı önce mi hareket eder sonra mı'."*

| # | Risk | Gecikmeli gösterge (geç kalır) | **ÖNCÜ SİNYAL (buna bak)** | Eşik / eylem |
|---|---|---|---|---|
| **1** | **Kozmetik tezi çürük** — kimse kostüm almıyor | aylık gelir | ilk turda **attach oranı**, doktrin kuşananlar arasında | ≥%8 aç · %3-8 yalnız pass · **<%3 tez ÇÜRÜDÜ, katalog rafa** |
| **2** | **Ölü buton** — karakter kuşanılıyor ama hiçbir yerde görünmüyor | retention | **karakter ekranı açılma oranı** ve **7 gün içinde kostüm değiştirme oranı** | Açılma <%15 ise FAZ 4.1 (seyirci yüzeyi) inmeden FAZ 5 açılmaz |
| **3** | **Order'ın kökü kesildi** (R2 sonrası) | Convergence katılım düşüşü | `resolveUserOrderState` **null oranı** haftalık | Null oranı artıyorsa FAZ 3.5 (kazanılan-kaynak dalı) acil |
| **4** | **Misafir hunisi çöktü** — manşet sistem misafire kapalı | D7 | **misafir payı / DAU** + **misafir→kayıtlı dönüşüm** | Misafir payı >%40 ise 4.2 FAZ 1 ile aynı turda iner |
| **5** | **120Hz ihlali** — yeni ekran cihazı ısıtıyor | kullanıcı şikâyeti | **hitch ms/s** (iPhone Air, hedef ≤5) numune turunda | Aşarsa numune onaylanmaz |
| **6** | **Kapsam sızması** — element/hayvan/robot içeri sızıyor | migration şişmesi | **Regalia tablosuna sayısal kolon ekleyen herhangi bir PR** | K-1 CI testi otomatik kırar |
| **7** | **Sanat emeği boşa** — 3 portre çizildi, numune reddedildi | — | **1.7 onay kapısı** | Portreler (1.8) **yalnız onaydan sonra** çizilir |
| **8** | **K1 yanması** — ilk ödeyen müşterinin ödülü buharlaşıyor | iade / 1 yıldız | **19 Ağustos'a kalan gün sayısı** | P0 inmeden hiçbir faz başlamaz |
| **9** | **Çift-grant** — aynı karakter iki kere | oyuncu şikâyeti | `leaderboardRewardDistribution.status='COMPLETED_WITH_ERRORS'` **satır sayısı** | >0 ise R1 acil |

---

## §8 · THE READER'IN KARARINA KALAN
*(dört madde, sade dil, her biri seçenek + bedel)*

### 1 · Doktrin relikleri LFA drop havuzundan çıksın mı?
Bugün doktrin relikleri LFA'dan rastgele düşüyor `[KANIT lfa.drop.ts:136-142]` **ve** düştükleri anda Gold'a satılabilir hale geliyorlar `[KANIT :159]`. Aynı relikler Kervan'da 25.000-120.000 Gold. Onboarding cümlemiz *"asla satın alınmaz"* diyor. Üçü aynı anda doğru olamaz.
- **A) Çıkar (önerilen).** Havuzdan kimlik nesneleri filtrelenir. **Bedel:** havuz küçülür, kalan her item'ın düşme olasılığı göreli olarak artar — bu bir *oran tablosu* değişikliği değil ama drop çıktısının dağılımı değişir, yani **LFA-LOCKED kuralının kapsamına girer ve senin muafiyetini ister.** Ayrıca Order'a giden bedava yol kapanır (telafisi FAZ 3.5'te yazılı).
- **B) Kalsın.** Kod değişmez. **Bedel:** canon cümlesi yalan kalır (inceleme yüzeyi), abonelik dolaylı olarak kimlik satmaya devam eder.

### 2 · "READER" ve "HACKER" adları kalsın mı?
- **A) Kalsın (senin direktifin).** **Bedel:** "The Reader" senin unvanın; başkalarının kazandığı bir karakter olunca unvan sulanır. "Hacker" bir finans-temalı, gerçek coin adı taşıyan uygulamada App Store inceleme yüzeyidir.
- **B) Değişsin (önerilen).** READER senin unvanın olarak kalır; kazanılabilir üçlü **KEEPER · RUSHER · BREAKER** olur. **Bedel:** senin yazdığın iki isim değişir.

### 3 · Bu hat submission'dan önce mi?
- **A) Sonra (skillerin cevabı, önerilen).** Yalnız canon cümlesi + invaryant testi + üç onarım şimdi gider. **Bedel:** karakterler Sezon 1'e yetişmez.
- **B) Önce.** **Bedel:** K1 sekiz gün içinde inmezse **ilk ödeyen müşterinin kazandığı ödül yanar** — ve karakter hattı M/L, dört faz. İkisi aynı 8 güne sığmaz; bu, hangisinin feda edileceği kararıdır.

### 4 · Doktrinler kostüm olunca Order ne olacak?
Bugün Order'ın hangi hat olduğu, sahip olduğun doktrin item'larının sayımından çıkıyor `[rapor kanıtı orders.service.ts:67-95]`. Rank ödülüyle BUSHIDO **kostümü** kazanmış ama hiç reliği olmayan oyuncunun profilinde kostüm görünür, Order'ı boş çıkar.
- **A) Order kostümü de saysın.** **Bedel:** küçük kod (S), ama Order artık iki farklı kaynaktan türer — kurallar karmaşıklaşır.
- **B) UI gerçeği söylesin:** *"Order relik'lerden gelir."* **Bedel:** sıfır kod, ama oyuncu "kostümüm var, Order'ım yok" çelişkisini kendi çözecek.
- *(Sessiz bırakmak seçenek değil — görünür çelişki üretir.)*

---

## §9 · [ARAŞTIRILMADI]

Bu belgede **puan verilmedi, eşik uydurulmadı.** `SKILL.md:493` gereği her boşluk için **ne yapılacağı** yazıldı.

| # | Boşluk | Kapatma yolu |
|---|---|---|
| 1 | **Sıfır oyuncu görüşmesi.** `SKILL.md:200-224` AVATAR adımı hiç koşmadı; tek veri noktası kurucunun kendi doktrini = soğuk başlangıç. Dört eşik setinin (Ş-7) hiçbir puanı dayanaklı değil | `referans/24 §7` prosedürü: 5 oyuncu, kişi başı ~15 dk, CIA yapısı |
| 2 | **Prod sayıları:** aktif non-consumable adedi · doktrin `gameId` null mı · doktrin-kuşanan payda · misafir/DAU oranı · `actionType` dağılımı | P1 tek koşu SQL (§4) |
| 3 | **Etkinlik eşiği yüzdelik dilimi** — `tickEventScore`'da cap yok, tavan bilinmiyor | `SELECT percentile_cont(0.7) WITHIN GROUP (ORDER BY score) FROM "UserLiveEventEntry" WHERE score>0`; ilk etkinlik **ödülsüz kalibrasyon turu** |
| 4 | **Kostüm attach oranı emsali** — bu türde kozmetik attach beklentisi | `referans/24 §7`: üst oyuncuları **kendin aç, oyna, kaydet**. İsim listesi kanıt değildir |
| 5 | **`referans/24 §7` envanteri hiç çıkarılmadı** — `oyun-desen-kutuphanesi.md` yok | Beş aile (Royal Match / Clash Royale / Monument Valley / Subway Surfers / Duolingo) için `öğe → tetikleyici → zihinsel adım → eşik hareketi` |
| 6 | **Karakter ekranının 120Hz ölçümü** — ekran henüz yok | FAZ 1.6, iPhone Air, hitch ms/s |
| 7 | **Restore Purchases davranışı** kanca-ile-teslim edilen non-consumable için | Sandbox testi; K4 kararından önce |
| 8 | **`avatars/*` bucket allowlist'i var mı** — `avatarUrl` şemada doğrulanmıyor `[KANIT user.schema.ts:66]`, sunucu tarafında ayrı bir kontrol olup olmadığını **açmadım** | `user.service.ts` avatar güncelleme yolunun okunması |
| 9 | **`leaderboard.reward.service.ts` çift-grant'ın gerçek yolu:** atlama koşulunu ve `COMPLETED_WITH_ERRORS` yazımını doğruladım; aradaki grant döngüsünün unique kısıta çarpıp çarpmadığını **açmadım** | `:282-330` grant döngüsünün okunması + tekrar-koşu testi |
| 10 | **`FIGHTARENA_BOUT` rayı** — `ORDER_POINTS`'te kayıtlı `[KANIT]` ama modül karanlık; flag açıldığı gün denetimsiz bir ray canlanır | Flag açılmadan önce K-6 allowlist'inin bu metriği de kapsadığının testi |
| 11 | **D1/D7 tutma ve F2P ekonomisi** — `referans/24 §8` bunları açıkça **⛔ `[ARAŞTIRILMADI]`** ilan ediyor; skiller bu konuda konuşmaz | Skil dışı; ayrı kaynak gerekir |

---

> **Kapanış — skillerin tek cümlesi, birebir:** *"Sell the direction, build the destination after."* `[KANIT references/05-cerceve-motoru.md:446]`
> Yönü sat: **"Kumaş satın alınır. Karakter kazanılır."** Varış noktasını — üç karakteri, üç elementi, üç kostümü — ondan sonra inşa et.