# AUTHENTICITY · KATMAN 0 — *tespit etmeden önce, tespit etme yöntemi*

> **Ne bu:** ölçümün kendisi değil, **ölçümün sözleşmesi.**
> Reader'ın istediği sıra: `yöntem planı → tespit → plan → inşa`.
> Bu dosya birinci halkadır ve **tek işi ikinciyi savunulabilir kılmaktır.**
>
> **Tarih:** 2026-09-14 · **Yazan:** oturum · **Durum:** Katman 0 TAMAM

---

## 0 · NİYE BU KATMAN VAR — bugünün kanıtıyla

Bu katman teori değil; **bugün ölçülmüş üç yöntem hatasının** ürünü.
Üçü de bir gün içinde, aynı oturumda oldu:

| # | ne oldu | yanlış yöntem | doğru yöntem |
|---|---|---|---|
| ① | 31 "ölü ekran" **uydurdum** | çağrı sayarken tanım dosyasını hariç tuttum | kendi dosyası **dâhil** say |
| ② | *"parmakla gezinme YOK"* dedim, **vardı** | hazır API adını (`chartXSelection`) aradım | **davranışın izlerini** ara |
| ③ | *"Market'te yerel grafik canlı"* dedim, **ekran yoktu** | dosyanın varlığına baktım | **gezinme grafiğinde mi** diye bak |

⇒ **Yöntem savunulmadan çıkan sayı, kendinden emin bir yalandır.**
Bu yüzden tespit başlamadan önce şu altı başlık kapanır.

---

## 1 · TANIM — hangi Authenticity?

🔴 **İLK ÖLÇÜM BİR AYRIM BULDU ve bu ayrım yapılmasa çift sayım olurdu.**

`~/.claude/plans/autenticity-envanter-2026-08-16.json` **zaten var**
(1,1 MB · 2.748 kalem doğrulanmış · **471 AÇIK** · 206 READER · 154 BLOKLU).
Ama o envanter **başka bir ekseni** ölçüyor:

| eksen | soru | örnek | nerede |
|---|---|---|---|
| **A · İDDİA doğruluğu** | *plan "X yaptık" diyor, gerçekten yapılmış mı?* | *"yük provası açık"* → hiç k6 betiği yok | mevcut envanter (471 açık) |
| **B · OYUNCU doğruluğu** | *oyuncu ekranda sahte bir şey görüyor mu?* | eksik kuşak `0g` diye basılıyor | **bu plan** |

**Bu plan B eksenidir.** A ekseni kapanmadı, kapsam dışı da değil —
**ayrı defterde** yaşıyor ve öyle kalacak. Karıştırmak iki hata üretirdi:
aynı kalemi iki kez saymak, ya da birini diğerinin altında kaybetmek.

### B ekseninin tek cümlelik tanımı

> **Oyuncuya gösterilen her şey ya ÖLÇÜLMÜŞ bir gerçeği söyler, ya da
> bilmediğini söyler. Üçüncü seçenek — bilmediğini biliyormuş gibi
> söylemek — Authenticity ihlalidir.**

---

## 2 · AİLELER — ihlal neye benzer

Aileler **icat edilmedi**, bugün kapatılan altı gerçek kusurdan ve mevcut
nöbetlerden **türetildi**. Her ailenin bir ALETİ ve aletin bir VAKUM sınavı
olacak (bölüm 3).

| # | aile | tek cümle | bugünkü kanıt |
|---|---|---|---|
| **A1** | **Yokluk sıfır gibi görünür** | veri gelmedi ama ekran bir değer yazdı | `?? 0` → altın renkli "0g" |
| **A2** | **Aynı gerçek iki sayı** | iki yüzey aynı şeyi farklı basıyor | oran 0,0999 vs "0,10" |
| **A3** | **Mutlak yasak açığa düşüyor** | kural "asla" diyor ama arıza hâlinde uygulanmıyor | sahte rakip kalkanı |
| **A4** | **Cümle ürüne uymuyor** | metin, satılan/yapılan şeyi yanlış anlatıyor | tek seferlik alım "aylık yenilenir" |
| **A5** | **Ham kayıt ekranda** | veritabanı kodu isim yerine geçiyor | ödül satırı "APSMaster" |
| **A6** | **Sahte veri maketi** | uydurma satır / boş gövdeli düğme | `CryptoHighwayHome` 15 sahte satır |
| **A7** | **Başarısızlık başarı gibi** | hata, yükleme/boşluk gibi görünüyor | sonsuz dönen çark |
| **A8** | **Ölü tuş** | düğme var, eylemi yok | `onOpenTerminal` varsayılanı `{}` |
| **A9** | **Görünmeyen zorunlu metin** | uyarı var ama okunamıyor/kayboluyor | compliance şeridi kaydırmada |
| **A10** | **Kanıt dili yanlış yerde** | kazanılanın rengi satın alınanda | `brandGold` (nöbet var) |
| **A11** | **Sessiz geri bildirim** | göz görüyor, parmak/kulak duymuyor | 7 sessiz dokunuş |
| **A12** | **Sahte kıtlık / aciliyet / kalabalık** | baskı dili | **ölçüldü: 0 isabet** ✅ |

⚠ **A12 ZATEN TEMİZ** (3013 EN + 3013 TR kayıt tarandı). Listede duruyor
çünkü **regresyon ölçülmeli**; sıfır bir sonuçtur ve korunması gerekir.

---

## 3 · ALET SÖZLEŞMESİ — her aile için, ölçümden ÖNCE

Bir aile, aleti ve aletin vakum sınavı yazılmadan **ölçülmez**.
Sebep bugün ölçüldü: alet yanlışsa çıktı sıfır bulgu olur ve sıfır bulgu
temizlikle aynı şekle sahiptir.

Her alet şu beş soruyu **yazılı** cevaplar:

```
① NE ARIYOR      — kalıp/sorgu, tek cümle
② NEREDE ARIYOR  — kapsam (hangi ağaç, kaç dosya) ve NEREDE ARAMIYOR
③ NASIL YANILIR  — bilinen kaçış yolları, adıyla
④ VAKUM SINAVI   — bilinen bir kusuru YAKALADIĞI + masum örnekte SUSTUĞU
                   iki örnekle kanıtlanır
⑤ SINIFLANDIRMA  — isabet "ihlal" DEĞİL "aday"dır; kim/neye göre karara bağlar
```

### 3.1 · Üç demir kural (bugünün üç hatasından)

1. **SAYARKEN KENDİ DOSYASINI DIŞLAMA.** (hata ①)
2. **DAVRANIŞI API ADIYLA ARAMA, İZİYLE ARA.** (hata ②)
3. **DOSYADA OLMAK EKRANDA OLMAK DEĞİLDİR** — her ekran iddiası
   *gezinme grafiğinde mi* sorusuyla doğrulanır. (hata ③)

### 3.2 · Vakum yasası (deponun 1 numaralı dersi, aynen)

> Aracın **başarısızlığı**, başarısıyla **aynı şekle** sahip olamaz.
> `exit 0` · boş liste · sonsuz çark — üçü de "temiz" gibi görünür.

---

## 4 · KAPSAM — nereye bakılır, nereye BAKILMAZ

### İÇERİDE
- **Oyuncunun gerçekten ulaşabildiği** her yüzey (gezinme grafiğinde olan).
- iOS ekranları + onları besleyen sunucu cevapları (ikisi bir zincir).
- Metin · sayı · renk · ses/dokunuş · boş durum · hata durumu.

### DIŞARIDA (ve NİYE)
| ne | niye |
|---|---|
| Ulaşılamayan ekranlar | GEREK-0065: ulaşılamayan yoldaki kusur **canlı ihlal değildir**. Ama **diriltilirse** ihlal olur ⇒ ayrı kalem: *"diriliş borcu"*. |
| A ekseni (iddia doğruluğu) | ayrı defterde, 471 açık kalem |
| LFA mekaniği sayıları | anayasa ile **DONUK** — ayrışmada düzeltilecek olan EKRANDIR |
| Mühürlü kararlar | dokunulmaz; **ölçülür ve kayda geçer**, değiştirilmez |
| Prod veri yazımı | Reader onayı şart (bugün bir kez alındı, bir kez uygulandı) |

---

## 5 · SIRA ve DURMA KURALI

Tespit şu sırayla koşar — **ucuzdan pahalıya, kesinden belirsize**:

```
1. NÖBETİ OLAN AİLELER      → mevcut nöbetleri koş, mandalları oku (dakikalar)
2. NÖBETİ OLMAYAN AİLELER   → alet yaz + vakum sınavı + koş
3. EKRAN TURU               → simülatör karesi, oyuncunun gözü (tek tek)
4. ZİNCİR SINAMASI          → aynı gerçeğin iki ucu (iOS ↔ sunucu)
```

**DURMA KURALI:** bir aile *"iki tur üst üste yeni bulgu üretmiyorsa"*
kapanır ve sayısı deftere yazılır. Bulgu üretmemek de bir ölçümdür
(hüküm 21.109).

**BULGU SINIFLARI** — her bulgu üçe ayrılır, karışmaz:
- 🔴 **CANLI İHLAL** — oyuncu bugün görüyor ⇒ kapatılır
- 🟡 **DİRİLİŞ BORCU** — ulaşılamaz yüzeyde ⇒ yazılır, diriltilirse kapatılır
- ⚪ **MÜHÜRLÜ** — karar verilmiş ⇒ dokunulmaz, kaydı tazelenir

---

## 6 · BU KATMANIN KENDİ VAKUM SINAVI

Bu plan da bir araçtır ve **kendi yasasına tabidir**. Başarısız olduğunu
şundan anlarım:

- Tespit turu **sıfır bulgu** verirse ⇒ önce **aleti** şüphelen, kodu değil.
- Bir aile **hiç aday üretmiyorsa** ⇒ kapsamı yanlış olabilir (bugün
  `Market(` aramasının tüm ağaçta 2 isabet vermesi gibi).
- Bir bulgu **sınıflandırılamıyorsa** ⇒ tanım (bölüm 1) eksiktir.

---

## ⟶ KATMAN 0 KAPANDI — SIRADAKİ: TESPİT

Altı başlık kapandı: tanım · aileler · alet sözleşmesi · kapsam · sıra ·
öz-vakum. Tespit turu bu sözleşmeye göre koşar ve **her ailenin aleti
yazılmadan o aile ölçülmez**.
