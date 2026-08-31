# CEVAPLAR.md — The Reader'ın sorularının cevabı (EN YENİ ÜSTTE)

> Arka plan oturumlarında ekran cevapları sana ulaşmayabiliyor (üç kez
> *"cevap vermiyorsun"* yaşandı; hepsi cevaplanmıştı). Bu dosya o yüzden var:
> **ekran yedek kanal, defter asıl kanal.**


---

## 🔑 SENDE BEKLEYEN TEK ADIM — ödül kademelerini canlıya indir

**NE:** Sıralamada ödül şu an hâlâ **yalnız 1. sıraya** gidiyor. Kod ve tohum
hazır, prod'a **yazma** adımı izin kapısında durdu.

**NİYE SENDE:** Prod veriye yazma açık onay ister (senin kendi kuralın) ve
otomatik izin sınıflandırıcısı bu komutu reddetti.

**DOĞRULANDI (kuru koşum prod'da yapıldı, hiçbir şey yazılmadı):**
```
ÖZET: genişletilecek 15 · dokunulmayan 0 · eksik 0
  ↑ lfa/WEEKLY — 1 → 3 kademe
      ÖNCE : 1-1 → APS_MASTER
      SONRA: 1-1 → APS_MASTER      ← 1. sıra DEĞİŞMİYOR
      SONRA: 2-3 → 1000 GOLD
      SONRA: 4-10 → 400 GOLD
```

**ADIM ADIM:**
```bash
ssh -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app
cd /home/ubuntu/CryptoHighwayServer
set -a && . ./.env && set +a

# 1) ÖNCE KURU KOŞUM — hiçbir şey yazmaz, ne olacağını gösterir
npx tsx scripts/odul-kademesi-genislet.ts

# 2) Çıktıyı oku. "genişletilecek 15 · dokunulmayan 0" diyorsa:
ALLOW_WRITE=1 npx tsx scripts/odul-kademesi-genislet.ts
```

**DOĞRULAMA:** Betik yazımdan sonra **kendi kendini bağımsız doğrular** ve şunu
basar:
```
🔎 BAĞIMSIZ DOĞRULAMA (yazımdan sonra yeniden okundu):
  konfigürasyon 15 · toplam kademe 45
  tek kademeli kalan: 0 ✅
  ödülün ulaştığı en uzak sıra: 10
```

**BANA NE SÖYLE:** o üç satırı. `tek kademeli kalan: 0` değilse iş yarım
kalmıştır.

⚠ **GÜVENLİK:** Betik **yalnız genişletir, asla daraltmaz** — mevcut kademe
sayısı tohumdakinden az değilse o konfigürasyona dokunmaz. 1. sıranın ödülü
hiçbir hâlde değişmez. Ve `ALLOW_WRITE=1` olmadan **hiçbir şey yazmaz**.

## 2026-08-31 · Sıralama ve ödüller — ölçüm + ilk iki düzeltme

**Beş şikâyetinin beşi de doğru çıktı. Ama üçünün SEBEBİ sandığımdan başkaydı
— ve bir tanesinde ben yanıldım, ölçüm beni düzeltti.**

### 🔬 Önce ölçüm — iddiam çürüdü

İlk bakışta *"LFA sıralaması hiç ödül dağıtmamış"* dedim. **Yanlıştı.** Prod
logu şunu gösterdi:

```
🏆 Primal  "Tetsu Anvil"  → 1. sıra
🏆 Ancient "Tanren Core"  → 2. sıra
🏆 Ancient "APSMaster"    → 3. sıra
   Weekly: 3 verildi, 0 başarısız · 4 bot elendi, sıralar kaydırıldı
```

Ödül **veriliyor**, üstelik kademeli ve botlar dışlanıyor. Tek tabloya bakıp
"yok" demişim — kaydı düzelttim.

### 🔴 Gerçek kusur daha kötüydü: **ödül veriliyor, oyuncu HİÇ HABER ALMIYOR**

LFA ödül dosyasında `sendNotification` **sıfır isabet** veriyordu. Oyuncunun
envanterine oyunun en pahalı nesnesi giriyor ve kimse ona bir şey söylemiyor.

Diğer tahtalarda bildirim vardı ama gövdesi şuydu: *"you placed rank 2 …
and received a reward!"* — **ödülün adı yok**, oysa ödül tam o satırda elde.
Senin *"ne ödül geldiğini göstermiyor"* cümlen birebir buydu.

### ✅ BU TURDA KAPANANLAR

**① Ödül artık ADIYLA söyleniyor — iki yolda da.**
```
🏆 Weekly · 2. SIRA
Ancient · Tanren Core envanterine geçti.
```
Sıra + kademe + ödülün adı, EN+TR, ve dokununca **envantere götürüyor**
(eskiden hiçbir yere götürmüyordu).

🪞 Ve burada bir şey daha buldum: doğru şablon **zaten yazılmıştı** ve
kimse çağırmıyordu. Ben önce yenisini ekledim — sonra ölçüp kopyayı sildim,
mevcut olanı düzelttim.

**② Rekabet açıldı — 15 tahtanın 15'inde ödül YALNIZ 1. sıraya vardı.**

Prod kaydı bunu birebir gösteriyordu: `market WEEKLY · dağıtılan=1/3` — üç
yarışmacıdan biri. 44 oyuncunun 43'ü için sıralama bir **seyir yeriydi**.

Şimdi (LFA'nın kendi doğru tablosu emsal alındı, icat edilmedi):

| Sıra | Günlük | Haftalık | Aylık |
|---|---|---|---|
| **1** | APS_MASTER | APS_MASTER | APS_MASTER *(değişmedi)* |
| **2-3** | 300 Gold | 1.000 Gold | 3.000 Gold |
| **4-10** | 100 Gold | 400 Gold | 1.200 Gold |

Ve periyotlar **ayrıştı**: bugüne kadar günlük, haftalık ve aylık **aynı**
ödülü veriyordu — yani bir ay boyunca zirvede kalmanın bir gün zirvede
olmaktan farkı yoktu.

⚠ 1. sıranın ödülüne **dokunulmadı**: genişletme kimsenin elinden bir şey
almaz.

### 🔴 HENÜZ KAPANMAYANLAR (gizlemiyorum)

- **"Ne kazanacağımı bilmiyorum"** — ödül tablosunu okuyan tek uç hâlâ
  **`ADMIN` kapılı**. Oyuncuya açık bir önizleme ucu gerekiyor.
- **Saliselik güncelleme** — iOS'ta canlı akış yok (ne WebSocket ne timer),
  yalnız elle yenileme.
- **Görsel deneyim** — sıralama ekranının hiçbir yerinde "ödül" geçmiyor:
  ne önizleme, ne kazanılan, ne kademe.
- **6 dağıtım `IN_PROGRESS`'te asılı** (bugün 00:05'ten beri) — o günün
  ödülleri dağıtılmamış durumda.
- **LFA günlük tahtası boş** çıkıyor ("Daily leaderboard is empty") —
  sıfırlama ve ödül aynı saniyede koşuyor olabilir; ölçülecek.

## 2026-08-31 · Tören TAMAMLANDI — ark şeridi de indi

Bir önceki cevapta *"ark şeridini yapmadım, çünkü sunucuda faz hesabı yok"*
demiştim. **Aynı turda yaptım.** Şimdi tören iki şey birden gösteriyor.

### Oturuş sonunda ne görüyorsun

```
▁ ▂ ▄ █ ▓        ← ARK: oturuşun ŞEKLİ (tempo eğrisi)
● ● ○            ← DURUŞ: kaç kez durup devam ettiğin
You still hold it. Difficulty is what keeps it yours.
```

**Ark** oturuşun NASIL gittiğini söyler, **duruş şeridi** KAÇ KEZ durduğunu.
Biri tempo, diğeri sebat.

### Arkın beş basamağı

| Şekil | Ne demek |
|---|---|
| `▁` **STABLE** | başladın — taban, hep yanar |
| `▂` **ACCELERATING** | hızlanıyorsun — *acı yer değiştirdikçe vücut hızlanıyor* |
| `▄` **İLK DURUŞ** | başaramadığın yerde tekrar denedin |
| `█` **BURST** | patlama geldi — *"bunun için tutuyordun"* |
| `▓` **MONO LOOP** | tempo kilitlendi; artık düşünmüyorsun, akıyorsun |

### 🔴 Ve üç kuralı ihlal etmedim — üçü de senin kendi cümlelerinden

**① Eşikler MUTLAK değil, ORANSAL.** Bir "hızlanma" herkeste aynı saniye
değil — **senin kendi tempona** göre. Sabit bir saniye eşiği koysaydım hızlı
oyuncu bedavaya kazanır, yavaş oyuncu sonsuza dek ilk basamakta kalırdı. Senin
kuralın: *"ölçü KUR DEĞİL — 999 milyar dolar ≡ 10.000 hareket, aynı antrenman
mertebesi."*

**② Bir BOŞLUK asla bir DURUŞ değildir.** 5 dakika uzaklaşıp dönmek duruş
sayılmaz. Duruş = **açık bir taahhüdün altında** kalmak, sonuç alamamak ve
**aynı yerde tekrar denemek**. Bu bit sunucunun otomatik hesabından
**türetilemez** — onu yalnız gerçek bir kanıt yazabilir. Kapı bunu çiviliyor.

**③ Ark PUANA dokunmaz.** Ne mindScore'a, ne borca, ne lige, ne mühüre. Yalnız
his. Aksi hâlde oyuncu tempoyu **oynamaya** başlardı — antrenman değil oyun
oynardı.

### Ve bir kaza yakalandı (paranın değil ama hızın sessiz kaybı)

Migration üretirken araç şunu yazmak istedi: **`DROP INDEX
ExchangeOrder_status_expiresAt_idx`**. Sebebi bendeydi — o index'i K-1'de
elle yaratmış, şemaya yazmayı unutmuşum. Prod'a gitseydi süresi dolan
ilanları süpüren sorgu **sessizce yavaşlardı**: hiçbir hata, hiçbir kırmızı
test, sadece yavaş. Şemaya yazıldı, migration temiz çıktı.

### Nerede görülür

Ark **build 276'da HENÜZ YOK** (o build töreni taşıyor, arkı değil). Ark bir
sonraki build'e girecek. Ve `standPhase` verisi ancak migration prod'a
uygulandıktan sonra dolmaya başlar — o ayrı bir adım ve senin onayınla.

---

## 2026-08-31 · "oyuncu gözünden deneyimi yaşatabiliyor musun?"

**Kısa cevap: ARTIK EVET — ve bugüne kadar HAYIRDI, o boşluk kapandı.**

### Bugüne kadar neredeydi eksik

Zihin eğitimi sunucuda **tamdı**: durumu tutuyor, borcu sayıyor, günü
kapatıyor, doğru satırı seçiyor. Telefonda da **görünüyordu** — Activity
ekranındaki kart WILL, kalan, borç, duruş ve adlandırma satırını basıyor.

**Ama bir sessizlik vardı ve tam da en önemli yerdeydi.** Oyunda bir şey
kazandığında hep bir tören olur: item düşer → kutlama · pozisyon kapanır →
kutlama · Forge'da dövülür → animasyon · takım tamamlanır → tören.
**Oturuşunu bitirdiğinde ise hiçbir şey olmuyordu.** Yani oyunun *kalbi* olan
şeyi yaptığında, oyun susuyordu.

### Bugün ne değişti

Oturuş bittiğinde açılan **sonuç perdesine** (LFA'nın kendi tören ekranı) TME
girdi. Perde açılırken, başlığın damgalandığı anda, altında iki şey belirir:

1. **Duruş şeridi** — bugünkü koşunun şekli. **Rakam değil, şekil.** Senin
   kendi kuralın: *"sayı zihni limitin altında tutan çıpadır"* — o yüzden
   `327` yazmıyor, dolu ve boş işaretlerle **görünüyor**.
2. **Adlandırma satırı** — bugün olan şeyin adı. Motivasyon değil, **tespit**:
   *"It was heavy. Heavy is what working feels like."* ·
   *"You still hold it. Difficulty is what keeps it yours."* ·
   *"Momentum resets. Wanting does not."*

Satır **günde en fazla bir kez** konuşur. Tekrar edilen bir teselli teselli
değildir.

### Neye DOKUNMADIM (ve neden bu önemli)

O tören ekranı bu deponun en kırılgan yeri: dosyanın kendisi **altı kez**
*"tören zamanlamasına dokunmak YASAK"* yazıyor ve başlığında *"yeni kaynak
eklemek YASAK — cihaz donması"* uyarısı var (o donma bir kez yaşandı ve
kaydı duruyor).

**Hiçbirine dokunmadım.** Yeni animasyon kurmadım, hiçbir süreyi değiştirmedim,
ekrana yeni bir veri kaynağı bağlamadım. TME'nin son hâli düz bir köprüden
geçiyor ve tören onu **yaprak düzeyinde** okuyor — oyunda zaten ~30 yüzeyin
kullandığı kanonik desen. Ve bunu bir kapıyla çiviledim: biri ileride
zamanlamaya dokunmaya kalkarsa test kırmızı yanar.

### 🔴 Açık bıraktığım, gizlemediğim

Tasarım belgesi tören anında bir de **ark şeridi** istiyordu
(`STABLE · ACCEL · STAND · BURST · MONO` — koşunun içindeki faz eğrisi).
**Onu yapmadım** çünkü sunucuda o fazı hesaplayan `phaseOf` **hiç yazılmamış**.
Uydurma bir eğri çizmek, senin *"sahtelik churn'dür"* kuralının ihlali olurdu.
Bugün inen şey **ark değil duruş şeridi** — fark bu ve yazılı duruyor.

Ve tören **cihaz karesiyle** doğrulanmadı: kod kapalı, kare borçlu.

### Nerede görülür

TestFlight **build 276** (bu turda atıldı). LFA oturuşunu bitir → sonuç
perdesi → başlık damgalandıktan sonra alt kısımda.
