# READER RUNBOOK — "sende bekliyor" denen her şeyin ADIM ADIM nasıl yapılacağı

> **Neden var (2026-08-17, The Reader'ın haklı itirazı):** her turun sonunda
> *"sende bekleyen şunlar"* diye liste veriyordum ama **nasıl** yapılacağını
> hiç yazmamıştım. O hâlde o kalemler ne bende ne sende — **ortada** kalıyordu.
> Bu dosya o boşluğu kapatır. Her kalem beş parça taşır:
> **NE · NİYE SENDE · ADIM ADIM · DOĞRULAMA · BANA NE SÖYLE.**
>
> Kural: burada yazılı hiçbir adım tahmin değil — hepsi koda/araca bakılarak
> yazıldı. Bir adım tutmazsa **o bir kusurdur**, söyle, düzeltirim.

---

## 1 · `ASC_ISSUER_ID` — ✅ **2026-08-17'de YAPILDI**

> The Reader ASC ekranının karesini gönderdi; anahtar `secrets/asc-auth.env`e
> yazıldı (izin 600; `secrets/` `.gitignore:4` ile yok sayılıyor — ÖNCE
> doğrulandı, SONRA yazıldı). **Doğrulama koştu ve Apple cevap verdi:**
> sürüm `1.2 WAITING_FOR_REVIEW` · incelemedeki build **246** · TestFlight
> 244-248 hepsi VALID.
>
> **NE AÇTI:** `scripts/asc-catalog-reconcile.ts` (salt-okur) yazıldı ve ilk
> koşusunda **12/12 MUTABAKAT TEMİZ** — kalkanın kayıtlı kör noktası
> (*"backend hazır ≠ Apple satabilir"*) artık ölçülüyor. Sezon devrine ~50
> saat kala `pack.hpremium.s2` Apple'da **READY_TO_SUBMIT**.
>
> Aşağıdaki tarif ilerisi için duruyor (anahtar yenilenirse).

**NE:** Apple'ın Pcs Yazılım ekibine verdiği bir UUID
(`69a6de7e-xxxx-xxxx-xxxx-xxxxxxxxxxxx` biçiminde). API anahtarımızın
"hangi ekip" sorusunun cevabı.

**NİYE SENDE:** Apple hesabının içinde. Türetilemez, uydurulamaz. Anahtar
dosyası (`secrets/AuthKey_Y8895D8AN3.p8`) elimizde ve `ASC_KEY_ID` dosya
adından okunuyor — **tek eksik parça bu UUID.**

**ADIM ADIM:**
1. Tarayıcıda **https://appstoreconnect.apple.com** → giriş yap.
2. Üst menüden **Users and Access** (Kullanıcılar ve Erişim).
3. Sekmelerden **Integrations** (eski arayüzde **Keys**).
4. Sol taraftan **App Store Connect API** → **Team Keys**.
5. Tablonun **ÜSTÜNDE** `Issuer ID: 69a6de7e-…` yazan satır var. Yanındaki
   **Copy** bağlantısına bas.
6. Terminalde (`!` ile bu oturumda da çalıştırabilirsin):
   ```bash
   cd ~/Documents/CryptoH1/CryptoHighwayServer
   printf 'ASC_KEY_ID=Y8895D8AN3\nASC_ISSUER_ID=BURAYA_YAPIŞTIR\n' > secrets/asc-auth.env
   chmod 600 secrets/asc-auth.env
   ```

**DOĞRULAMA** (hiçbir şey yazmaz, yalnız okur):
```bash
cd ~/Documents/CryptoH1/CryptoHighwayServer
set -a && . secrets/asc-auth.env && set +a && npx tsx scripts/asc-app-status.ts
```
Uygulamanın ve ürünlerin ASC durumunu basmalı. Hata verirse UUID yanlış
kopyalanmıştır (başında/sonunda boşluk olabilir).

**BANA NE SÖYLE:** *"issuer id yazıldı"* — gerisini ben yaparım.
⚠ **UUID'yi sohbete yapıştırma gereği yok**; dosyaya yazman yeter.

**NE AÇILIR:** kalkanın kayıtlı kör noktası — *"backend hazır"* ile *"Apple
satabilir"* aynı şey değil. Bu anahtarla ASC↔yerel katalog mutabakatını
**salt-okur** bir script olarak yazabilirim (bugün yerel aynaya güveniyoruz
ve o ayna **iki kez** kaymıştı).

---

## 2 · Telefona kurulum — ✅ **2026-08-17'de YAPILDI (build 2940)**

**NE:** Debug build'i iPhone Air'e kurmak.
**NİYE SENDE:** yalnız **fiziksel** kısmı: telefon **uyanık + kilidi açık +
Mac ile aynı ağda**. Kurulumun kendisi bende.

**ADIM ADIM (bir dahaki sefer):**
1. Telefonu aç, **kilidini aç**, ekranı açık tut.
2. Mac ile aynı Wi-Fi'da olduğundan emin ol.
3. Bana *"telefon hazır"* de. Komut bende:
   ```bash
   cd ~/Documents/CryptoHighwayIOS && bash scripts/device-deploy.sh
   ```

**DOĞRULAMA:** script `== CİHAZ DEPLOY OK ==` basar ve uygulama telefonda
yeniden başlar.

**TEŞHİS (script'in kendi tablosu):**
| Hata | Anlamı |
|---|---|
| `IXRemoteErrorDomain error 6` | **ekran kilitli** |
| `Network.NWError error 60` | cihaz ağdan düştü |
| `CoreDeviceError 3002` | kurulum yarıda kesildi |

**NE AÇAR:** cihaz-kapılı iki kalem ([26] iOS 18 geçişleri, [196] chrome
repaint) + fps/hitch ölçümleri (bunlar **yalnız cihazda** alınır).

---

## 3 · K1 — Ultimate $44.99'un yapısal kararı 🔴 **submission'ı BLOKLUYOR**

**NE:** Abonelik merdiveninin en üst basamağı ne olacak.
**NİYE SENDE:** bu bir **F2P ekonomi** kararı; planın kendi yetki tablosu
(§4.10.A) *"skil YETMEZ"* diyor ve Ultimate'ın içeriği **senin kararınla
DONMUŞ** (10M Gold). Motorun onu yeniden açması yasak.

**ÖLÇÜLEN DURUM (karar verirken elindeki gerçek):**
- Canlı abone: **Basic 10 · Premium 0 · Pro 0 · Ultimate 2** → merdivenin
  **ortası hiç satmıyor**; insanlar ya en azı ya en çoğu alıyor.
- Ultimate 1. ay **10.000.000 Gold** = **222.272 Gold/$**;
  `gold_tier3` ise **2.503 Gold/$** → kendi Gold kataloğunu yiyor.
- 2. ay **1.000.000** (yani 1. ayın onda biri) — plandaki kural:
  *"2. ay ya 1. ayla AYNI olur ya bir parkuru SIFIRLAR"*.
- Ultimate'ta **yalnız 2 abone** → göç maliyeti neredeyse sıfır.

**SEÇENEKLER — ve her birinin sonucu:**

| | Karar | Ne olur (somut) |
|---|---|---|
| **(a)** | **Satıştan kaldır + grandfather** | ASC'de Ultimate "Remove from Sale"; mevcut 2 abone hakkını AYNEN korur (grandfather). Katalog 4→3 basamak. Ben: mağaza copy'sini ve karşılaştırma şeridini yeniden yazarım. |
| **(b)** | **Güç içermeyen destekçi kademesi** | Ultimate kalır ama Gold/master **düşer**, yerine kozmetik/aidiyet gelir. Ben: `tier-grant.config.ts` + 7 mağaza yüzeyi + ASC açıklaması. ⚠ Yeni içerik kararı ister. |
| **(c)** | **Dokunma** | Bugünkü hâl kalır. ⚠ Ama o zaman *"10M grant submission'a gitmez"* hükmü de düşer — yani bunu **açıkça** söylemen gerekir. |

**ADIM ADIM:** hiçbir yere tıklaman gerekmiyor. Bana **tek satır** yaz:
> `K1 = (a)` · `K1 = (b)` · `K1 = (c)`

(b) dersen ek olarak tek cümle: *"Ultimate'ta ne KALSIN"* (örn. "yalnız
kozmetik + isim rengi + destekçi rozeti").

**DOĞRULAMA:** kararı aldıktan sonra ben `tier-grant.config.ts`i mutasyon
kanıtlı testle çiviler, mağazanın **yedi** yüzeyini aynı sayıya hizalarım ve
sana önce/sonra karesini gösteririm.

---

## 4 · [53] — 7 günlük ücretsiz deneme (Free Trial) açılsın mı?

**NE:** Her aboneliğe App Store'un "7 gün ücretsiz dene" teklifini eklemek.
Kodda `optional` işaretli, **açık değil**.

**NİYE SENDE:** iki sebep — (1) ASC'de **introductory offer** kurulumu senin
hesabında; (2) dönüşüm/iade dengesi bir ekonomi kararı ve elimizde D1/D7
verisi **yok**.

**ADIM ADIM (açılacaksa):**
1. **App Store Connect** → uygulaman → **Subscriptions** → abonelik grubu.
2. Bir abonelik seç → **Subscription Prices** altında **Introductory Offers**
   → **+** → **Free Trial** → süre **1 week** → ülke: **All Countries**.
3. Dört abonelik için tekrarla (Basic/Premium/Pro/Ultimate) — ya da yalnız
   seçtiklerin için.

**BANA NE SÖYLE:** *"free trial açıldı: <hangi kademeler>"* → ben istemci
copy'sini (*"7 gün ücretsiz, sonra $X/ay"*) ve iptal yolunu yazarım.
⚠ Apple 3.1.1 gereği fiyat + yenileme + iptal yolu **aynı ekranda** yazmak
zorunda; o benim işim.

**AÇMAMAK DA BİR KARAR:** *"trial yok"* de, kalemi kapatırım.

---

## 4c · 🔴🔴 **EN ACİL (2026-08-17)** — Apple'ın bildirimleri GÖNDERECEK ADRESİ YOK

**NE:** App Store Server Notifications URL'i — Apple'ın abonelik olaylarını
(yenilendi · bitti · iade · **grace başladı**) sunucumuza POST ettiği adres.

**NASIL BULUNDU:** grace period'ı doğrularken Apple'ın kendi API'sine sordum
ve **aynı cevapta** şunu gördüm:
```
subscriptionStatusUrl:                 null
subscriptionStatusUrlForSandbox:       null
subscriptionStatusUrlVersion:          null
subscriptionStatusUrlVersionForSandbox: null
```
**Dördü de boş** — yani Apple'ın bildirim göndereceği bir adres YOK.

**ÖLÇÜLEN KARŞI TARAF:** bizim uç **canlı ve public**:
`POST https://api.cryptohighway.app/v3/apple/webhook` → HTTP 200 (bozuk JWS'i
de doğru dalda karşılıyor). Yani **hazırız, Apple bilmiyor.**

🔴 **BEDELİ — bu, az önce açtığın grace'ten DAHA BÜYÜK:**
- `DID_RENEW` gelmiyor → **yenileme kaydedilmiyor**, `expiresAt` ilerlemiyor.
  Apple parayı alıyor, bizde abone **süresi dolmuş** görünüyor. *(Deponun
  kendi testi bu senaryoyu "SESSİZ KAYIP: APPLE PARAYI ALDI, OYUNCU SÜRESİ
  DOLMUŞ GÖRÜNÜYOR" diye adlandırıyor.)*
- `EXPIRED` / `REFUND` / `REVOKE` gelmiyor → iptal ve iadeler görünmüyor.
- **`DID_FAIL_TO_RENEW` + `GRACE_PERIOD` gelmiyor** → yeni açtığın grace
  period bize hiç ulaşmıyor; bugün indirdiğim düzeltme de **atıl** kalıyor.

**NİYE SENDE:** ASC'de bir alan; Apple hesabında.

**ADIM ADIM:**
1. **App Store Connect** → **CryptoHighway** → sol menü **App Information**
   *(General başlığı altında)*.
2. Sayfada aşağı in → **App Store Server Notifications**.
3. **Production Server URL** alanına yapıştır:
   ```
   https://api.cryptohighway.app/v3/apple/webhook
   ```
4. Sürüm seçeneği varsa **Version 2** seç.
5. **Sandbox Server URL** alanına **aynı adresi** yapıştır (uç ikisini de
   karşılıyor; sandbox testi de böylece görünür olur).
6. Kaydet.

**DOĞRULAMA:** bana söyle, Apple'a **tekrar sorarım** — dört alanın dolu
olduğunu ve sürümün V2 olduğunu aynı salt-okur sorguyla gösteririm.

**BANA NE SÖYLE:** *"notification url yazıldı"*.

⚠ **DÜRÜST SINIR:** prod veritabanına doğrudan erişimim yok (SSH script
koşumu bu oturumda reddedildi), o yüzden *"bugüne dek kaç yenileme kaçtı"*
sorusunu **ölçemedim** — yalnız mekanizmayı ölçtüm. URL yazıldıktan sonra
ilk gerçek bildirimde bunu loglardan doğrularım.

---

## 4e · 🔴🔴 **EN ACİL (2026-08-18)** — E-POSTA OMURGASI: kendi DNS'imiz kendi mailimizi karantinaya sokuyor

**NE:** `cryptohighway.app` alan adının posta kayıtları (MX · SPF · DKIM · DMARC).
Dört ayardan üçü **eksik**, dördüncüsü **eksik olanlara dayanıyor**.

**NASIL BULUNDU:** trafik hattını ölçerken landing page'in **zaten var ve iyi**
olduğu çıktı (formu da çalışıyor). Kova kazılmış — ama altından akıyor:

```
MX      YOK          → support@cryptohighway.app MAİL ALAMIYOR
SPF     YOK
DKIM    yaygın 9 seçicide yok (kesin değil — seçici adı gizlidir)
DMARC   VAR ve p=quarantine
```

🔴 **BEDELİ — üç ayrı yerden:**

1. **`support@cryptohighway.app` ÖLÜ BİR ADRES.** MX olmadan o kutuya mail
   *girmiyor*. Ve o adres iki kritik yerde yazılı: (a) ön-kayıt maillerinin
   **içinde** "bize yaz" diye, (b) **App Store inceleme iletişimi**.
   Bugün reviewer oraya yazarsa **bounce** alır.
2. **DMARC dayanağı olmadan politika uyguluyor.** `p=quarantine` diyor ama
   SPF ve DKIM yok → hizalama başarısız → **kendi alanımızdan gönderilen
   mail karantinaya/spam'e düşürülmesi EMREDİLİYOR.**
3. **Oyunun KAYIT DOĞRULAMA KODU da aynı borudan geçiyor** (`auth.controller`
   aynı transporter'ı kullanıyor) ve bugün **kişisel bir Gmail hesabından**
   gidiyor (`SMTP_USER=uzayzihin@gmail.com`). Hunideki en sıcak adım burada.

**NİYE SENDE:** DNS kayıtları alan adı panelinde (GoDaddy) değişir — benim
elimde o panel yok. Kod tarafı hazır ve bekliyor.

### ADIM ADIM — riskten sıralı, HİÇBİRİ PARA İSTEMİYOR

**ADIM 1 — DMARC'ı GEÇİCİ olarak gevşet (30 saniye, sıfır risk, en çok kazandıran)**
> GoDaddy → `cryptohighway.app` → DNS → TXT kaydı `_dmarc`
> Değerdeki `p=quarantine` → **`p=none`** yapılır. Gerisi aynı kalır.
> **Niye önce bu:** SPF/DKIM oturana kadar politika bize **zarar veriyor**.
> Dayanak yokken politika uygulamak, kapıyı kilitleyip anahtarı içeride
> bırakmaktır. Kayıtlar tamamlanınca ADIM 4'te geri alınacak.

**ADIM 2 — `support@` mail ALABİLSİN (MX)**
> GoDaddy → aynı DNS ekranı → **Email forwarding / e-posta yönlendirme**
> özelliğini `support@cryptohighway.app` için aç ve **kendi okuduğun bir
> adrese** yönlendir. GoDaddy bunu açınca MX kaydını **kendisi** ekler.
> **Niye:** App Store reviewer'ın yazabileceği tek adres bu.

**ADIM 3 — SPF (gönderim yetkisi)**
> Aynı ekran → **yeni TXT kaydı**, Ad: `@`, Değer:
> `v=spf1 include:_spf.google.com ~all`
> **Niye bu değer:** bugün Gmail üzerinden gönderiyoruz (`SMTP_USER` gmail).
> Gönderim sağlayıcısı değişirse `include:` kısmı onunkiyle değiştirilir —
> nöbet zaten uyuşmazlığı yakalar.

### ✅ 2026-08-19 — ADIM 1·2·3 YAPILDI (DNS'ten doğrulandı, panelin sözüne değil)

```
_dmarc  v=DMARC1; p=none; …                    ← ADIM 1 ✅
MX      0 smtp.secureserver.net · 10 mailstore1  ← ADIM 2 ✅ (Professional Email)
SPF     v=spf1 include:secureserver.net -all     ← ADIM 3 ✅ (GoDaddy kendisi yazdı)
```

🔴 **AMA DOĞRU DÜZELTME KESKİN BİR KENAR YARATTI — YENİ ADIM 3b:**
GoDaddy'nin yazdığı SPF `-all` ile bitiyor: *"SADECE secureserver.net
gönderebilir, GERİSİ REDDEDİLSİN."* Bizim gönderenimiz ise **Gmail**
(`SMTP_HOST=smtp.gmail.com`, `SMTP_USER=uzayzihin@gmail.com`).
SPF **yokken** durum nötrdü; SPF **varken** bizim gönderenimiz için artık
**açık bir RET** var. Nöbet bunu artık yakalıyor (kapının kendi kusuruydu,
düzeltildi).

**ADIM 3b — GÖNDERİMİ YENİ POSTA KUTUSUNA TAŞI** *(hem SPF'i çözer, hem
markayı düzeltir, hem kişisel Gmail'den çıkar — üç kuş)*

`.env` (prod sunucuda) şu üç satır değişir:
```
SMTP_HOST=smtpout.secureserver.net
SMTP_USER=support@cryptohighway.app
SMTP_PASS=<yeni posta kutusunun şifresi>
```
⚠ Şifreyi **ben görmem, girmem, saklamam** — proton.me'ye gelen geçici
şifreyi önce değiştir, parola yöneticine kaydet, sonra sunucuya sen koy.
⚠ Port/host değerlerini GoDaddy'nin posta kutusu ekranındaki **SMTP
ayarları** bölümünden teyit et — yukarıdakiler yaygın değerlerdir, panelin
gösterdiği **otoritedir**.

**ADIM 3c — ÖNCE ŞUNU TEST ET (30 saniye, kod değişikliği gerekmez):**
> `https://cryptohighway.app` → e-posta alanına **kendi adresini** yaz →
> COUNT MY SEAT.
> · Mail **geldi mi?** (Gelen Kutusu / Spam — ikisine de bak)
> · **Kimden geldi?** `uzayzihin@gmail.com` mı, `CryptoHighway` mi?
>
> Bu tek test üç şeyi birden söyler: (1) zincir çalışıyor mu, (2) Gmail
> gönderen adresini yeniden yazıyor mu (25 doğrulanmış kullanıcı bunun
> kanıtı olabilir), (3) yeni **kanal alanı** kaydı tutuyor mu.
> ⚠ Mail SPAM'e düştüyse ya da HİÇ gelmediyse ADIM 3b **acildir**.

### ✅ 2026-08-19 — ADIM 3b ve 3c DE YAPILDI, ZİNCİR KANITLI

Gönderim `support@cryptohighway.app` kutusuna taşındı ve **Google'ın kendi
başlığı** üçünü birden onayladı:
```
SPF:   PASS with IP 188.121.53.27
DKIM:  'PASS' with domain cryptohighway.app
DMARC: 'PASS'
```
Mail **Gmail'in GELEN KUTUSUNA** düştü (spam değil), 14 saniyede teslim.

🔎 **Ve bir şey kayda geçti:** DKIM **VAR ve hizalı**, ama **24 yaygın seçici**
DNS'te tarandı ve hiçbiri bulunamadı. Yani nöbetin *"DKIM'de hard fail
vermem"* kararı doğruydu — verseydi ÇALIŞAN bir kurulumu "bozuk" diye
raporlardı. Seçici avına çıkma; cevap DNS'te yok, **başlıkta**.

**ADIM 4 — kayıtlar oturunca DMARC geri sıkılır** 🟢 **ARTIK GÜVENLİ**
> Neden şimdi güvenli: DMARC'ın sıkılması ancak kendi mailimiz **geçiyorsa**
> zararsızdır. Yukarıdaki başlık `DMARC: PASS` diyor — yani `quarantine`
> bizim mailimize **dokunmayacak**, yalnız alan adımızı **taklit edenleri**
> karantinaya alacak. Bu bir tahmin değil, Google'ın ölçümü.
> `_dmarc` TXT değerinde `p=none` → **`p=quarantine`**.
> ⚠ Bu adım **ADIM 3'ün doğrulanmasından SONRA** yapılır, önce değil.

### DOĞRULAMA — tek komut, tahmin yok

```bash
cd ~/Documents/CryptoH1/CryptoHighwayServer
npx tsx scripts/mail-deliverability-check.ts
```
- **`exit 0` + "TESLİM KAPISI AÇIK"** → DNS tarafı bitti.
- **`exit 1`** → hangi kaydın eksik olduğunu ve **girilecek değeri** yazar.
- ⚠ DNS yayılması **birkaç dakika–1 saat** sürebilir; hemen yeşil olmazsa
  bekleyip tekrar koş.

**Nöbetin dürüst sınırı (yazılı):** DKIM seçicileri DNS'ten
**numaralandırılamaz**; bulunamaması yokluk kanıtı değildir ve nöbet bu
yüzden DKIM'de **hard fail vermez**. Fiili teslimin tek kesin kanıtı gerçek
bir posta kutusundaki başlıkta `spf=pass` + `dkim=pass` okumaktır.

### BANA NE SÖYLE
> **"dmarc none"** / **"support açıldı"** / **"spf girildi"** / **"dmarc geri"**
> — hangisini yaptıysan. Her birinde nöbeti koşup **Apple'a değil DNS'e
> sorarak** doğrularım, sonra gönderim hattını markalarım (D2) ve siteyi
> derinleştiririm (D5).

---

## 4b · ✅ **Billing Grace Period — 2026-08-17'de AÇILDI ve DOĞRULANDI**

> Apple'ın kendi cevabı: `optIn: true` (**production**) · `sandboxOptIn: true`
> · `duration: SIXTEEN_DAYS` · `renewalType: ALL_RENEWALS`. Doğru kutucuk
> seçilmiş — varsayılan `Only Sandbox` olsaydı gerçek müşteride hiçbir şey
> değişmezdi.
> ⚠ **AMA 4c kapanmadan işlemez:** grace'in bildirimi de aynı adrese gelir.

*(aşağısı tarihsel kayıt)*

## 4b-arşiv · Billing Grace Period ASC'de KAPALI

**NE:** Abonenin kartı geçmediğinde Apple'ın **16 güne kadar** yeniden
denemesi ve bu sürede oyuncunun **erişimini kaybetmemesi**.

**NASIL BULUNDU:** gönderdiğin ikinci karede *"Set Up Billing Grace Period"*
düğmesi duruyordu — yani **kurulu değil**. Sonra kodu ölçtüm:

🔴 **Sunucu bu özelliği ZATEN uçtan uca destekliyor:**
`subscription.service.ts` Apple'ın `GRACE_PERIOD_EXPIRED` bildirimini işliyor
(→ `EXPIRED`) ve `refund.schema.ts` `SUBSCRIPTION_IN_GRACE_PERIOD` durumunu
tanıyor. **Yani sunucu, Apple'ın hiç göndermeyeceği bir sinyali bekliyor.**

**BEDELİ (doğrudan gelir):** bugün kartı geçmeyen abone **anında** erişimini
kaybediyor — ödemeye niyeti olan ama kartı yenilenen bir oyuncuyu **istem
dışı** kaybediyoruz. Apple'ın kendi verisi bunu "involuntary churn" diye
sayar ve grace period onun **tek** panzehiri.

**NİYE SENDE:** ASC'de bir düğme; hesabında.

**ADIM ADIM:**
1. **App Store Connect** → **CryptoHighway** → sol menü **Subscriptions**.
2. Sayfa ortasındaki **Billing Grace Period** bölümü → **Set Up Billing
   Grace Period**.
3. Açılan kutuda **Turn On** / süre seçimi (Apple **16 gün** önerir; aylık
   abonelikler için varsayılanı bırak).
4. Kaydet.

**DOĞRULAMA:** aynı bölüm artık "Turned On" göstermeli. Bana söyle, ben
sunucu tarafının gerçekten devreye girdiğini bir sonraki bildirimde
doğrularım.

**BANA NE SÖYLE:** *"grace period açıldı"* — ya da açmak istemiyorsan
*"grace yok"* de, kalemi kapatır ve sunucudaki ölü dalı mühürlerim.

---

## 4d · ✅ **TAKAS YAPILDI — build 249 incelemede** (2026-08-17)

> The Reader: *"kuyruğun sıfırlanması bir süre hiç önemli bile değil / ilerle."*
> Uygulandı ve **Apple'dan doğrulandı**: `🎯 İNCELEMEDEKİ BUILD: 249`,
> `WAITING_FOR_REVIEW`, gönderim 0.0 saat önce. Mekanik: incelemeden çıkarma
> (204) → build bağlama (ilk deneme 409, ikinci 204 — script kendi retry'ını
> koştu) → yeniden gönderim (200).
>
> **Reviewer'ın göreceği şey artık dört yönden doğru:** ASC ürün açıklamaları
> P1X'siz · katalog mutabakatı 12/12 · sunucu↔uygulama paritesi 18/18 ·
> merdiven her iki tarafta aynı (1.500 · 4.000 · 22.500 · 225.000).

*(aşağısı tarihsel kayıt — karar öncesi tablo)*

## 4d-arşiv · KARAR: incelemedeki build TAKAS EDİLSİN Mİ?

**NE:** İncelemede **build 246** var ve içindeki mağaza metni artık **yanlış**
(10M Gold diyor; yeni merdiven **225.000**). Doğru metni taşıyan **build 249**
yüklendi ve Apple'da **VALID**.

**NİYE SENDE:** takas **geri alınamaz bir bedel** taşıyor — aracın kendi
uyarısı: *"sürüm incelemeden ÇIKARILIR → **kuyruk sırası SIFIRLANIR**"*.
37 saattir bekleyen inceleme **başa döner**. Bu bir mühendislik kararı değil,
**zamanlama** kararı.

**İKİ SEÇENEK:**

| | Karar | Sonuç |
|---|---|---|
| **(a)** | **Takas et** | Reviewer doğru metni görür. Bedel: kuyruk sıfırlanır, inceleme yeniden baştan sıraya girer. |
| **(b)** | **Bekle** | Kuyruk korunur. Bedel: 246 onaylanırsa mağazada bir süre **eski metin** yayında olur; düzeltme 1.3 ile gider. ⚠ Reviewer *uygulama içi* 10M yazısını görüp sunucunun 225.000 verdiğini fark ederse **tutarsızlık** olarak işaretleyebilir. |

**ÖLÇÜLMÜŞ BAĞLAM:** ASC **ürün açıklamaları** bugün zaten düzeltildi (P1X
iddiası söküldü) ve o **sürüme dokunmadı** — yani 246 onaylansa bile ürün
sayfaları temiz. Yanlış olan tek şey **uygulama içi** abonelik kartı metni.

**ADIM ADIM:** hiçbir yere tıklaman gerekmiyor. Bana tek satır:
> `takas et` **veya** `bekle`

`takas et` dersen komut bende (ön kontrol zaten temiz, hedef **249**):
```bash
ALLOW_WRITE=1 npx tsx scripts/asc-resubmit.ts
```

---

## 4f · 🔵 **TEK SORGU — kesirli P1X kaydı prod'da var mı?** (2026-08-21, envanter [463])

**NE:** Bir SQL sorgusu koş, çıkan sayıyı bana söyle. Veri **değiştirmez**, salt-okur.

**NİYE SENDE:** Bu turda prod'a sorulamadı (ölçüm reddedildi). *"Bakamadım" ile
"temiz" aynı değildir* — o yüzden sayıyı boş bırakmak yerine sana devrediyorum.

**NİYE ÖNEMLİ:** P1X bakiyesi tamsayıdır (`numeric(36,0)`) ama fiyat 6 ondalık
taşıyordu. Kesirli bir tutar ölçek-0 kolona yazılırken Postgres **sessizce
yuvarlıyor** ve rezerv/iade asimetrisi **para basıyordu** — ölçüldü: 0,5'lik bir
emri açıp iptal etmek 10.000 bakiyeyi **10.002** yapıyordu, tekrarlanabilir.
**Kapı kapandı** (bugün indi), yani YENİ kesirli kayıt doğamaz. Kalan tek soru:
kapıdan ÖNCE kaç tane doğdu.

### ADIM ADIM

1. Sunucuya bağlan:
   ```
   ssh -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app
   ```
2. Şunu olduğu gibi yapıştır (tek komut):
   ```
   cd /home/ubuntu/CryptoHighwayServer && set -a && . ./.env && set +a && \
   psql "${DATABASE_URL%%\?*}" -At -F'|' -c "
     SELECT
       (SELECT COUNT(*) FROM \"MarketDeployment\"
          WHERE price IS NOT NULL AND price <> trunc(price))                     AS kesirli_fiyat,
       (SELECT COUNT(*) FROM \"MarketDeployment\"
          WHERE \"reservedAmount\" IS NOT NULL
            AND \"reservedAmount\" <> trunc(\"reservedAmount\"))              AS kesirli_rezerv,
       (SELECT COUNT(*) FROM \"MarketDeployment\"
          WHERE status IN ('OPEN','PARTIAL')
            AND \"reservedAmount\" IS NOT NULL
            AND \"reservedAmount\" <> trunc(\"reservedAmount\"))              AS kesirli_rezerv_ACIK,
       (SELECT COUNT(*) FROM \"StoreItemBid\" WHERE bid <> trunc(bid))          AS kesirli_teklif,
       (SELECT COUNT(*) FROM \"Deployment\"
          WHERE \"baseEnergy\" <> trunc(\"baseEnergy\"))                       AS kesirli_kaldirac,
       (SELECT COUNT(*) FROM \"MemoryCoreTransaction\"
          WHERE amount <> trunc(amount))                                          AS kesirli_defter;
   "
   ```

### DOĞRULAMA
Tek satır, altı sayı, `|` ile ayrılmış. Ör: `0|0|0|0|0|0`

### BANA NE SÖYLE
O satırı **aynen** yapıştır. Yorumlamana gerek yok.

- **Hepsi 0** → sürüklenme hiç ısırmamış; kapı tamamen önleyici. Kalem kapanır.
- **Herhangi biri > 0** → o kadar kayıt kapıdan önce doğmuş. **Panik yok:**
  uzlaşma yolu onları yuvarlayarak GEÇİRİYOR (çıkmaz üretmemek için) ve her
  isabette `logger.error('memoryCore.legacy_fractional')` basıyor. Sayıyı
  öğrenince telafi gerekip gerekmediğini ölçerim.

---

## 4g · 🔴 **YAYIN GÜNÜ TEK ADIM — `APPLE_IAP` production'a çevrilecek** (2026-08-22)

**NE:** App Store'da yayın CANLIYA çıktığı gün sunucuda tek bir env değişkeni
değişecek. Öncesinde DEĞİL — bugünkü değer **doğru**.

**NİYE SENDE:** Sunucu env dosyasına dokunmak ve `pm2 restart` yapmak senin
elinde; ayrıca "yayın canlıya çıktı" bilgisi yalnız sende.

**NİYE ÖNEMLİ:** Ölçüldü (2026-08-22, `/health`): prod şu an
`apple.env = sandbox`. Bu **bugün doğru** — TestFlight satın almaları sandbox
ortamındadır. Ama App Store'da yayın canlıya çıktığında gerçek makbuzlar
**production** imzalı gelir; değişken çevrilmezse App Store Server Notification
doğrulaması düşer ve **abonelik yenileme / iade / grace olayları İŞLENMEZ** —
yani ödeyen oyuncunun hakkı sessizce güncellenmez. Ve prod loglarında
`apple-jws` satırı **0**: bu kod yolu bugüne dek hiç koşmadı, yani ilk gerçek
müşteri onun **ilk çalışması** olacak.

### ADIM ADIM

1. Yayın App Store'da **canlı** olduğunu gördüğün gün (öncesinde değil):
   ```
   ssh -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app
   ```
2. Env dosyasında `APPLE_IAP` satırını **production** yap (ya da satırı tamamen
   SİL — kod sandbox dışındaki her değeri production sayar):
   ```
   cd /home/ubuntu/CryptoHighwayServer && nano .env
   ```
3. Aynı dosyada `APPLE_APP_ID` **dolu olmalı** (App Store Connect'teki sayısal
   uygulama kimliği). Production'da boşsa doğrulama düşer.
4. Yeniden başlat:
   ```
   pm2 restart all
   ```

### DOĞRULAMA
```
curl -s https://api.cryptohighway.app/health | grep -o '"apple":{[^}]*}'
```
Beklenen: `"apple":{"status":"ok","env":"production",...}`

- `"status":"sandbox"` → değişken **hâlâ çevrilmemiş**.
- `"status":"issues"` → `eksikler` alanı NEYİN eksik olduğunu adıyla söyler
  (ör. `APPLE_APP_ID`).

### BANA NE SÖYLE
O tek satırı aynen yapıştır.

---

## 4h · 🔴 **SUNUCU DEPLOY'U BEKLİYOR — çift teminat iadesi düzeltmesi** (2026-08-22)

### NE
İki para kusuru koda indi, teste bağlandı, **push edildi** ama **prod'da HENÜZ YOK**.

| Kusur | Etkisi |
|---|---|
| **Toplu kapanış çift iade** | "Hepsini kapat"a iki kez basan (ya da çift istek gönderen) oyuncuya teminat **iki kez** iade ediliyordu — pozisyon başına tam `baseEnergy + finalPnl` yoktan para |

### NİYE SENDE
`deploy.sh`u koşmam bu oturumda **izin katmanınca reddedildi**. Etrafından
dolanmadım. Komut tek satır ve senin elinde koşması gerekiyor.

### ADIM ADIM
```bash
cd ~/Documents/CryptoH1/CryptoHighwayServer
git pull                 # commit zaten uzakta
bash deploy.sh
```

### DOĞRULAMA
```bash
# 1. Sürüm gerçekten indi mi — düzeltmenin çivisi prod dist'te aranır
ssh -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app \
  "grep -c 'bulkClose.alreadyClosed' /home/ubuntu/CryptoHighwayServer/dist/features/leverage/activeMission/activeMission.service.js"
# BEKLENEN: 1 veya daha fazla.  0 gelirse eski sürüm koşuyor demektir.

# 2. Servis ayakta mı
curl -s https://api.cryptohighway.app/health | head -c 300
```

### BANA NE SÖYLE
Yukarıdaki `grep -c` çıktısındaki **sayı** ve `/health`in `status` satırı.
Sayı 0 ise deploy inmemiştir — hangi adımda durduğunu söyle.

---

## 4i · ⚖ **KARAR: `ULTIMATE_MASTER`ın "P1X Multiplier" statı OYUNDA HİÇBİR ŞEY YAPMIYOR** (2026-08-22)

### NE — ölçülmüş gerçek

| Katman | Ne yapıyor |
|---|---|
| `item.blueprint.ts` | `ULTIMATE_MASTER.baseStats = { usdMultiplier: 20.0 }`, paragon başına +1 |
| `badge.service.ts` | Değeri `calculateItemStats` ile hesaplayıp **istemciye gönderiyor** |
| iOS `LFABadgeSection` | *"P1X Multiplier"* diye **basıyor** — paragon 1000'de ekranda **1020×** |
| `lfa.service.ts#applyItemEffect` | 🔴 `ULTIMATE_MASTER` için **hiçbir dal yok** — çağrı yapılıyor, fonksiyon sessizce dönüyor |

Ölçüm: `lfa.service.ts`te `ULTIMATE_MASTER` isabeti **0**. Tüm `*.service.ts` /
`*.worker.ts` dosyalarında da **0** (karşılaştırma: `KEYBOARD` →
`deployment.service`, `REFINE_MASTER` → `refinement.service` — o ikisi çalışıyor).

**⚠ AĞIRLIK:** `ULTIMATE_MASTER`, **$44.99'luk Ultimate aboneliğin** verdiği
masterlardan biri. Kataloğun **en pahalı ürününün** gösterdiği stat işlevsiz.

### NİYE SENDE
İki yol var ve ikisi de senin alanın (§4.10.A soru 2):

| Yol | Ne olur | Neden ben yapamam |
|---|---|---|
| **A · Statı işle** | `applyItemEffect`e dal eklenir, ULTIMATE_MASTER gerçekten P1X çarpanı verir | Bu bir **LFA mekaniği değişikliği** — mekanikler DONUK ([[feedback-lfa-locked]]). Ayrıca 1020× bir ekonomi kararıdır |
| **B · Statı gösterimden kaldır** | Rozet artık o satırı basmaz | Oyuncunun **satın aldığı şeyin** görünür bir parçası kalkar — ürün kararı |

### ADIM ADIM
Bana **"A"** ya da **"B"** de. Üçüncü bir seçenek istersen (ör. *"statı işle ama
çarpanı 1020 değil şu olsun"*) sayıyı da söyle.

### DOĞRULAMA
Karar uygulanınca `tests/lfa/olu-stat-nobeti.test.ts` **kırılır** — bilerek
öyle yazıldı ("BİLİNEN İSTİSNA HÂLÂ ÖLÜ" testi). O kırmızı, listeyi
güncellemem gereken andır; sessizce bayatlamaz.

### BANA NE SÖYLE
Tek harf: **A** veya **B**.

---

## 📋 BENDE OLANLAR — TEK BAKIŞTA (2026-08-17, hepsi ÖLÇÜLDÜ)

> Dördü kaldı. **Yalnız biri tarayıcı işi**, üçü **birer cümle**.
> Ve üçünde de **"şimdilik yok" geçerli bir cevap** — hiçbiri bugünü bozmuyor.

| # | Kalem | Ne yapacaksın | Süre |
|---|---|---|---|
| **A** | **Free Trial** | ASC'de 4 tıklama **veya** `trial yok` | ~5 dk / 1 dk |
| **B** | **[52] hizmet ürünü** | bir cümle **veya** `[52] yok` | 1 dk |
| **C** | **[66]/[199] kendi adın** | iki satır | 1 dk |
| **D** | **[203] derinleştirme** | bir ekran adı | 1 dk |

---

### A · Free Trial — TEK TARAYICI İŞİ

**ÖLÇÜLDÜ (Apple'a soruldu):** dört aboneliğin **dördünde de** introductory
offer **YOK**. Yani bugün kimse "7 gün ücretsiz" görmüyor.

**Yaparsan, adım adım:**
1. **appstoreconnect.apple.com** → **CryptoHighway** → sol menü **Subscriptions**
2. **CryptoHighway Premium** grubuna tıkla → bir abonelik seç (örn. **Basic**)
3. Sayfada **Subscription Prices** bölümü → **Introductory Offers** → **+**
4. **Free Trial** → süre **1 week** → ülke **All Countries** → kaydet
5. Diğer üç abonelik için tekrarla *(ya da yalnız istediklerin için)*

**Bana ne söyle:** `free trial açıldı: hepsi` (ya da hangileri).
Ben ne yaparım: *"7 gün ücretsiz, sonra $X/ay"* copy'sini yazarım —
Apple 3.1.1 fiyat + yenileme + iptal yolunu **aynı ekranda** ister, o benim işim.

**Açmazsan:** `trial yok` de. Kalemi kapatırım, kimse bir şey kaybetmez.

---

### B · [52] — hangi "hizmet" ürünleşecek?

**ÖLÇÜLDÜ — soru sandığından küçük:** bir hizmet **zaten satılıyor** —
**isim değiştirme** (100 → 250 → 500 → 1000 Gold, canlı). Yani soru
*"ilk hizmeti seç"* değil, ***"ikincisi olsun mu"***.

**Yaparsan:** bana bir cümle yaz. Örnek:
> `[52] = vitrin slotu +1: 1.000 Gold`
> `[52] = isim rengi: 500 Gold`

**Yapmazsan:** `[52] yok` de. Bugünkü hâl zaten tutarlı.

---

### C · [66] + [199] — kendi adın

**ÖLÇÜLDÜ — ad ZATEN oyunda** ve en görünür yerlerde:
`lfa.mantra.base` → *"Stop counting. Just attack. — **The Reader**"* ·
yükleme ekranı başlığı → *"**The Reader** on The Keyboard"*.
Yani **[199]** *"görünsün mü"* değil, ***"böyle kalsın mı"***.

**[66]** ayrı ve daha küçük: karakter adları **henüz kodda yok** (tasarım
aşamasında). İki seçenek: **READER**/RUSHER/HACKER — ya da **KEEPER**/RUSHER/
BREAKER (yani "READER" bir karakter adı olmaz, **unvan** olarak kalır).

**Yaparsan:** iki satır —
> `[199] = kalsın` **veya** `[199] = çıkarılsın`
> `[66] = READER kalsın` **veya** `[66] = KEEPER·RUSHER·BREAKER`

**Yapmazsan:** bugünkü hâl devam eder; kalem açık kalır ama hiçbir şeyi
bloklamıyor.

---

### D · [203] — hangi sayfa derinleşsin?

**Telefonda build 2940 kurulu.** Gez, **rahatsız eden ekranı** söyle:
> `[203] = Terminal` · `[203] = Envanter` · `[203] = Forge` …

Tek kelime yeter. Gerisini ölçer ve indiririm.

---

## 5 · [52] — Hangi "hizmet" ürünleşecek?

**NE:** İsim rozeti, ekstra kapasite, sosyal ayrıcalık gibi **güç vermeyen**
şeyleri satılabilir hâle getirmek.

**NİYE SENDE:** *"hangi hizmet, hangi bedelle"* — bu ürün tanımı; motor
fiyat/kapsam icat edemez.

**ADIM ADIM:** tıklama yok. Bana **bir satır** yaz, örn:
> `[52] = isim rengi 500 Gold · vitrin slotu +1 1.000 Gold · rozet YOK`

Ya da: `[52] = şimdilik yok` → kalemi kapatırım.

**DOĞRULAMA:** karar gelince ben SKU'yu, seed'i, kalkan kaydını ve mağaza
kartını yazarım; sen yalnız ASC'de ürünü yaratırsın (adım 1'deki gibi,
ekran akışını o zaman yazarım).

---

## 6 · [66] + [199] — Kendi adın oyunda görünsün mü?

**NE:** İki ayrı soru:
- **[199]** *"The Reader"* kimliği oyun içinde **görünür** olsun mu?
- **[66]** Karakter adları: bugün **READER / RUSHER / HACKER** öneriliyor;
  alternatif **KEEPER · RUSHER · BREAKER** (yani "READER" unvan olarak kalır,
  karakter adı olmaz).

**NİYE SENDE:** **senin adın.** Motorun bir insanın kimliğini ürüne koyup
koymayacağına karar vermesi olmaz.

**ADIM ADIM:** tıklama yok, iki satır:
> `[199] = görünsün` **veya** `[199] = görünmesin`
> `[66] = READER kalsın` **veya** `[66] = KEEPER·RUSHER·BREAKER`

**DOĞRULAMA:** karar gelince `glossary_naming` mührü **aynı turda** yazılır
ve tüm yüzeyler tek adı konuşur.

---

## 7 · [65] — FAZ 1 numunesi / karakter portreleri onayı

**NE:** Doktrin karakterleri hattının ilk görsel numunesi. Zorunlu sıra:
`P0 → P1 → R1,R3,R4 → R2 → FAZ 0 → FAZ 1 → [SENİN ONAYIN] → portreler`.

**NİYE SENDE:** portreler **pahalı** ve geri dönüşü zor; numune onaylanmadan
çizim başlamaz (belgenin kendi kuralı).

**ŞU ANDA YAPMAN GEREKEN: HİÇBİR ŞEY.** Bu kalem **F6'dan sonraya** kilitli
(karakter hattı = açılıştan sonra, `[67]` hükmü). Sıra gelince ben numuneyi
üretir, sana **kare** olarak gösteririm; sen yalnız *"evet/hayır"* dersin.

---

## 8 · [203] — Hangi sayfa "ilmek ilmek" derinleşsin?

**NE:** Ryu-kalite görsel derinleştirme — ama **hangi ekranda**.

**NİYE SENDE:** *"her yer"* bir sıra değil. Sıra senin gözünle konur.

**ADIM ADIM:** telefonda gez (build 2940 kurulu), **rahatsız eden ekranı**
söyle:
> `[203] = Terminal` · `[203] = Envanter` · `[203] = Forge` …

Tek kelime yeter; gerisini ölçer ve indiririm.

---

## ÖZET — bir bakışta

| # | Kalem | Senin yapacağın | Süre |
|---|---|---|---|
| 1 | `ASC_ISSUER_ID` | ✅ **yapıldı** — mutabakat 12/12 temiz | — |
| 2 | Telefon | ✅ **yapıldı** (build 2940) | — |
| 4b | Billing Grace Period | ✅ **açıldı ve doğrulandı** (optIn: true) | — |
| **4c** | 🔴🔴 **Notification URL** | ASC'de bir alan — **Apple'ın adresimiz YOK**; 4b bile bu olmadan işlemez | ~2 dk |
| 3 | **K1 Ultimate** 🔴 | `K1 = (a/b/c)` yaz | 1 dk |
| 4 | Free Trial | ASC'de aç **veya** "yok" de | ~5 dk / 1 dk |
| 5 | Hizmet ürünü | bir satır yaz | 1 dk |
| 6 | Kendi adın | iki satır yaz | 1 dk |
| 7 | Portreler | **şimdi hiçbir şey** (F6 sonrası) | — |
| 8 | Derinleştirme | bir ekran adı söyle | 1 dk |

**Yalnız 1 ve 4 tarayıcı işi. Kalanı birer cümle.**
🔴 **En acili 3 (K1)** — submission'ı fiilen o blokluyor.
