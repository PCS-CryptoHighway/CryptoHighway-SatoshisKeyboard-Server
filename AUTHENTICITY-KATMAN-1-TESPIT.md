# AUTHENTICITY · KATMAN 1 — TESPİT

> Katman 0'ın sözleşmesine göre koşuldu. **Her sayı ölçüldü; hiçbiri tahmin.**
> Sınıflar: 🔴 **CANLI İHLAL** · 🟡 **DİRİLİŞ BORCU** · ⚪ **MÜHÜRLÜ** · ✅ temiz
>
> **Tarih:** 2026-09-14, **güncelleme 2026-09-15** · **Durum:** 1. ve 2. adım
> koştu; **üç aletsiz aile (A5·A6·A7) kapandı** — 12/12 ailenin aleti VAR.
> 3. (ekran turu) ve 4. (zincir sınaması) adımlar sırada.

---

## ÖZET TABLO — 12 aile

| # | aile | alet | 🔴 canlı | 🟡 borç | durum |
|---|---|---|---|---|---|
| A1 | Yokluk sıfır gibi görünür | `yokluk_sifir_degil_guard` | **0** | 0 | ✅ kapalı |
| A2 | Aynı gerçek iki sayı | `drop_merdiveni_aynasi_guard` (Y5) | **0** | 0 | ✅ oran ekseni |
| A3 | Mutlak yasak açığa düşüyor | `sahte-rakip-kalkani` (sunucu) | **0** | 0 | ✅ kapalı |
| A4 | Cümle ürüne uymuyor | `deneme_vaadi_kapisi_guard` | **0** | 0 | ✅ kapalı |
| A5 | Ham kayıt ekranda | `ham_kayit_ekranda_guard` 🆕 | **0** | **0** | ✅ **bu turda** |
| A6 | Sahte veri maketi | `sahte_veri_guard` 🆕 | **0** | **1 ekran** | ✅ **bu turda** |
| A7 | Başarısızlık başarı gibi | `yutan_dusus_guard` 🆕 (geniş) | **0** | **26 dal** | ✅ **bu turda** |
| A8 | **Ölü tuş** | `olu_tus_guard` 🆕 | **0** | **8** | ✅ **bu turda** |
| A9 | Görünmeyen zorunlu metin | `compliance_metin_guard` | **0** | 0 | ✅ kapalı |
| A10 | Kanıt dili yanlış yerde | `altin_yasasi_guard` | **0** | 0 | ✅ kapalı |
| A11 | Sessiz geri bildirim | `dokunus_hissi_guard` · `uc_duyu_guard` | **0** | 0 | ✅ kapalı |
| A12 | Sahte kıtlık / aciliyet | sözlük taraması (6.026 kayıt) | **0** | 0 | ✅ **sıfır isabet** |

### 🔴 CANLI İHLAL TOPLAMI: **0** — artık ON İKİ AİLENİN DE ALETİYLE

2026-09-15 turunda son üç alet de yazıldı ve koştu. Bugün cümlenin
ağırlığı dünkünden BAŞKA: dün "üç aile ölçülmedi" kaydıyla okunuyordu,
bugün o kayıt kalktı.

⚠ **AMA HÂLÂ "TEMİZ" DEĞİL.** Üç yeni alet 🔴 sıfır buldu ama 🟡 **27
borç** buldu (1 sahte maket + 26 yutan düşüş) ve mandallar o sayılara
çakıldı. Yeşil "sıfır" demiyor, "bugünkünden kötü değil" diyor.

---

## 1 · MANDALLARIN ALTINDAKİ GERÇEK BORÇ

Nöbet yeşili *"şu sayıdan kötü değil"* der, *"sıfır"* demez. Okundu:

| sınıf | toplam | **oyuncunun ulaştığı** |
|---|---|---|
| C8 · ham EN cümle | 90 | **44** |
| C14 · çevrilmeyen model metni | 168 | **66** |
| C11 · C12 | 10 | **0** |
| A8 · ölü tuş | 8 | **0** |
| A8 · riskli varsayılan | 21 | **0** (dördü ölçüldü) |

⚠ **DİL BORCU AUTHENTICITY'YE SAYILMADI.** Çevrilmemiş metin *yalan* değil,
*okunmaz*. Ayrı eksen, kendi mandalı ve **tarihli hedefi** var (C8: 90→74,
31 Ekim). Karıştırmak, KATMAN-0 §1'de kaçındığım çift sayımın aynısı olurdu.

---

## 2 · A8 — ÖLÜ TUŞ (bu turda ölçüldü, alet yazıldı)

`tools/numbers/olu_tus_guard.py` — 715 dosya tarandı.

**🔴 8 ölü tuş** ve **hepsi ulaşılamaz yüzeyde**:
`MineRift/*` (6) · `CryptoHighwayHome` (2) — ikisi de gezinme grafiğinde yok.
⇒ GEREK-0065 gereği **canlı ihlal değil**, 🟡 diriliş borcu.

**🟡 21 riskli varsayılan**, 4'ü çağrı yerinde boş. Dördü de ölçüldü:

| parametre | bulgu | hüküm |
|---|---|---|
| `FavoritesCoinsAndSearch.onAnyTap` · `TimeButtons.onAnyTap` | yan kanca | kusur DEĞİL |
| `ProfileItem.onAttach` (18/18 boş) | düğme `buttonVisible` ile çizilir; **18/18 `false`**, ağaçta `true` YOK | **düğme hiç çizilmiyor** |
| `ProfileItem.onTapAction` (1 boş) | aynı gerekçe | kusur DEĞİL |

🔧 **YAPILAN SERTLEŞTİRME:** `ProfileItem.buttonVisible` varsayılanı
`true` → **`false`**. Kimsenin istemediği bir varsayılandı ve biri geçmeyi
unutsa ekrana **önce titreşip sonra hiçbir şey yapmayan** bir "Attach"
düğmesi düşerdi.

⚠ **BU BULGU BENİ YANLIŞ İDDİADAN DÖNDÜRDÜ.** *"Oyuncu hiçbir şey yapmayan
bir düğme görüyor"* anlatısı hazırdı; ölçüm onu çürüttü. Bugünkü **beşinci**
öz-düzeltme.

---

## 3 · ÜÇ ALET YAZILDI — ÖLÇÜM VE DERSLER (2026-09-15)

| aile | alet | tarama | aday | 🔴 | 🟡 | mutasyon |
|---|---|---|---|---|---|---|
| **A6** sahte veri maketi | `sahte_veri_guard` | 716 dosya | **0** | **0** | **0** | **11/11** |
| **A7** yutan düşüş | `yutan_dusus_guard` | 716 dosya | **22** | **0** | 22 | **13/13** |
| **A5** ham kayıt ekranda | `ham_kayit_ekranda_guard` | 715 dosya | 6 | **0** | 0 | **7/7** |

### A6 · sahte veri maketi
İki imza: ① `ForEach(0..<N)` gövdesi indeksi HİÇ kullanmıyorsa N tane
BİRBİRİNİN AYNI satır — liste değil liste TAKLİDİ; ② sabit dizi, elemanları
CANLI DEĞER kılığında. Tek isabet `CryptoHighwayHome` (15 × "P1X / USDT =
1 USDT") ve ekran **ulaşılamaz** (tek örnekleme kendi `#Preview`ında)
⇒ GEREK-0065, 🟡. Nöbet mandalın arkasına saklanmıyor: `ulasilabilir_mi()`
her adayın ekranını ayrıca ölçer — ekran diriltilirse sayı 1 kalsa bile
KIRMIZI yanar (diriliş bedeli önce ödenir).

### A7 · yutan düşüş — emsalin geniş hâli
`grafik_hali_guard` yalnız fiyat grafiğini ölçüyordu. Bu nöbet aynı soruyu
BÜTÜN `case .failure` / `catch` dallarına sorar. Bir düşüş üç yoldan
biriyle konuşmak zorunda: ① ses/haptik/toast ② yukarı taşıma (`throw`,
`onFailure?(`, `Fail(error:`) ③ ekranın OKUDUĞU bir alana yazma.
Ölçüm: konuşan **53** · **sessiz 22** (14 altyapı/taşıyıcı, 8 okunmayan kanal).

⚠ İlk ölçüm 26'ydı. `IAPManager`in dört dalı okunurken **④. konuşma yolu**
çıktı: `catch { return .unverified }` düşüşü yutmaz, çağırana ayırt
edilebilir bir sonuç verir. Eklendi, sayı düştü, mandal aynı turda sıkıldı.

🔴 **VE SAYI BİR KUSUR SAYISI DEĞİLDİR** — nöbet DALI ölçer, YÜZEYİ değil.
Paywall tam bunun kanıtı: `loadProducts` catch'i sessiz ama fiyat gelmezse
buton KAPANIYOR ve `offer.fault.storeNotReady` satırı düşüyor. Rapor
`IAPManager`i "muhtemelen gerçek kusur (PARA YOLU)" diye işaretlemişti;
ölçüm dördünü de AKLADI. Nöbetin başarı mesajına bu sınır YAZILDI.

### A5 · ham kayıt ekranda — kardeşin ikizi DEĞİL
`ham_kod_guard` VAR ama kapsamı `.strings` tablolarıdır ve gövdesinde
sınırını yazıyor ("Swift sembolleri TARANMAZ"). O YAZILMIŞ metni ölçer,
bu KOŞARKEN BAĞLANAN değeri. Sunucudan gelen `PARTIALLY_FILLED` hiçbir
tabloda yazmaz. 6 aday: 5 masum `rawValue` + 1 künye damgası; ölçüm
sırasında bulunan **1 borç aynı turda ödendi** (aşağıda).

---

## 3b · ÜÇ DERS — hepsi ölçümle, hiçbiri tahminle

**① VAKUM SINAVI KENDİ KOPYASINI SINARSA HER ZAMAN YEŞİL YANAR.**
A6'nın ilk kalıbı `ForEach(0..<15)\)` idi; gerçek satır `, id: \.self)`
taşıyor — **bilinen kusuru kaçırdı** ve vakum sınavım yeşil yandı, çünkü
sınav benim kalıbımın kopyasını deniyordu. Düzeltme: vakum artık GERÇEK
DOSYADAN okur; çıpa düşerse susmak yerine "VAKUM ÇIPASI DÜŞTÜ" der.
Aynı düzeltme A5 ve A7'ye de kuruldu.

**② GÖZLENEMEYEN MUTASYON KANIT DEĞİLDİR** — bugün İKİ KEZ.
· A6 `esik-kaldir`: eşiği kaldırdım, yeşil kaldı; sebep nöbetin körlüğü
  değil ağaçta eşik altında ÖRNEK OLMAMASIydı.
· A7 `ses-korlugu`: ses kalıbını kör ettim, yeşil kaldı; sesli dalların
  hemen hepsi AYNI ZAMANDA toast atıyor.
İkisi de düzeltildi: mutasyon artık örneği KENDİ enjekte ediyor. Bu,
*"derlenmeyen mutasyon kanıt değildir"* yasasının ikinci yüzü.

**③ HAM SAYI ÖNCE SINIFLANDIRILIR — yoksa yanlış iddia doğar.**
A7'nin ilk okuyucu kalıbı Combine yayıncısını (`$buyStoreError`) görmedi
ve *"satın alma hatası hiç okunmuyor"* diyecektim. `TerminalCaravanView`
onu `.onReceive` ile okuyor ve tam bir hata dili kuruyor. İkinci yanlış:
`acceptBid`/`rejectBid`/`cancelBid` kanalları gerçekten okunmuyor — ama
hata `onFailure:` ile üç duyudan söyleniyor. ⇒ ②. yol bu yüzden yasanın
parçası; olmasaydı ÜÇ YANLIŞ KIRMIZI doğardı.
(`marketBuy` düşüşü tamamen sessiz — ama fonksiyonun ÇAĞIRANI YOK,
ölçüldü: 0 çağrı yeri ⇒ 🟡.)

---

## 3c · AYNI TURDA ÖDENEN BORÇ — sinyal rozeti

`SignalHistorySection` rozeti `Text(card.status)` ile sunucudan gelen HAM
değeri basıyordu; sözleşme yalnız bir yorumda yazılıydı (`// OPEN, CLOSED`).
Bugün okunabilir bir kelime; sunucu `PARTIALLY_FILLED` ya da küçük harfli
`open` gönderse rozet onu oyuncuya aynen okuturdu.

`SignalCard.statusLabel` eklendi: tanınan iki durum sözlükten (EN+TR),
**tanınmayan durumda `ZeroLaw.unknown`**. Bilmediğimizi söylemek
uydurmaktan dürüsttür — ZERO LAW'ın bu oturumda eklenen `unknown`
kelimesinin ilk gerçek işi.

⚠ **MANDAL AYNI TURDA SIKILDI: 7 → 6.** Borç ödendiği hâlde taban 7'de
bırakılsaydı yerine yeni bir ham bağlama sessizce girebilirdi —
*"cırcır ancak sıkılırsa cırcırdır"*.

---

## 4 · KATMAN 1'İN AÇIK KALEMLERİ

1. 🟡 **`CryptoHighwayHome`** — 15 sahte satır + 2 ölü tuş. Ya gerçek veriye
   bağlanır ya silinir; **Reader kararı** (ölçüm hazır).
2. 🟡 **`MineRift`** — 6 ölü tuş; yerine `RiftView` canlı. Muhtemelen
   süperseded ⇒ silme adayı, ama önce ölçüm.
3. ✅ **A6 · A7 · A5 aletleri YAZILDI** (2026-09-15) — 306 nöbet, kırmızı yok.
4. 🟡 **A7'nin 26 sessiz dalı** iki grup hâlinde ayrı kalem:
   ⓐ altyapı/taşıyıcı 18 — bir kısmı DOĞRU sessizdir (bozuk WS karesi yok
   sayılır), bir kısmı değildir (**`IAPManager` ürün yükleme düşüşü PARA
   YOLUDUR**). Ayrım ölçüm ister.
   ⓑ okunmayan kanal 8 — düşüş bir alana yazılıyor, hiçbir görünür dosya
   okumuyor.
5. ✅ **4. adım (ZİNCİR SINAMASI) KOŞTU** ve ilk turunda 🔴 **CANLI İHLAL**
   buldu: Piyasa ekranı sunucunun bilmediği zaman aralıkları sunuyordu
   (`3m`·`5m`·`30m` + sayfa listesinde 9 tane daha). Bilinmeyen aralık
   sessizce 1 GÜNLÜK grafiğe düşüyordu — düğme bir şey der, ekran başka
   bir şey gösterir. Kapatıldı: tek kaynak `MarketIntervals` +
   `pazar_araligi_aynasi_guard` (iki depoyu birden okur, mutasyon 10/10).
   **Ders:** iki depo da KENDİ İÇİNDE tutarlıydı; bu yüzden 306 nöbetin
   hiçbiri göremezdi. Zincir sınaması bir "ekstra" değil, kendi
   göremediğimiz sınıfın TEK aletidir.
6. 🔶 Zincir sınamasının kalan çiftleri (ödül tablosu · abonelik ürünleri ·
   sezon sayıları · eşya nadirlikleri) ve **3. adım (ekran turu)** sırada.

---

## ⟶ DURUM

**307 nöbet, kırmızı yok** · BUILD SUCCEEDED · `strings_doctor --strict`
temiz (exit 0) · telefonda build 389 = son kod · iki depoda bekleyen 0.

**🔴 Canlı Authenticity ihlali: 0 — on iki ailenin ON İKİSİNDE de bir
aletle ölçülmüş hâliyle.** Yanında duran gerçek: 🟡 **27 borç** açık ve
mandalları çivili. Bu bir bitiş değil, ilk kez TAMAMI ÖLÇÜLMÜŞ bir başlangıç.
