# AUTHENTICITY · KATMAN 2 — PLAN

> Katman 0 yöntemi kurdu, Katman 1 ölçtü. **Bu plan tek bir satırını
> tahminden almaz**: her kalem Katman 1'de ÖLÇÜLMÜŞ bir bulguya bağlıdır
> ve bağlandığı ölçüm adıyla yazılıdır.
>
> **Tarih:** 2026-09-15 · **Girdi:** KATMAN-0 (yöntem) + KATMAN-1 (tespit)

---

## 0 · PLANIN KENDİ KAPISI — bu plan neyi YAPMAZ

Katman 0 §5'in stop kuralı burada da geçerlidir:

1. **Ölçülmemiş kalem plana girmez.** "Şuraya da bakılmalı" bir plan
   kalemi değildir; bir ÖLÇÜM kalemidir ve Katman 1'e döner.
2. **Mandal yükseltilmez.** Hiçbir kalem bir sayıyı gevşeterek kapanmaz.
3. **Mühürlü karar açılmaz.** Kapsam dışı: LFA mekaniği · tap zone ·
   ESC konumu · `main`'e push · prod yazımı · yeni jest.
4. **Silme yok** (hüküm 21.137): ölü ekran diriltilir ya da bekler.
5. **Her kalem kare ya da mutasyonla kapanır** — "düzelttim" bir kanıt
   değildir.

---

## 1 · ELDEKİ GERÇEK — Katman 1'in kapanış tablosu

| aile | alet | 🔴 canlı | 🟡 borç |
|---|---|---|---|
| A1 yokluk sıfır gibi | `yokluk_sifir_degil_guard` | 0 | 0 |
| A2 aynı gerçek iki sayı | `drop_merdiveni_aynasi_guard` | 0 | 0 |
| A3 mutlak yasak açığa | `sahte-rakip-kalkani` | 0 | 0 |
| A4 cümle ürüne uymuyor | `deneme_vaadi_kapisi_guard` | 0 | 0 |
| **A5 ham kayıt ekranda** | `ham_kayit_ekranda_guard` | 0 | 0 |
| **A6 sahte veri maketi** | `sahte_veri_guard` | **0** | **0** |
| **A7 yutan düşüş** | `yutan_dusus_guard` | 0 | **18** |
| A8 ölü tuş | `olu_tus_guard` | 0 | 8 |
| A9 görünmeyen zorunlu metin | `compliance_metin_guard` | 0 | 0 |
| A10 kanıt dili yanlış yerde | `altin_yasasi_guard` | 0 | 0 |
| A11 sessiz geri bildirim | `dokunus_hissi_guard` | 0 | 0 |
| A12 sahte kıtlık | sözlük taraması | 0 | 0 |
| **ZİNCİR** iOS ↔ sunucu | `pazar_araligi_aynasi_guard` + 64 ayna | 0 | 0 |
| **EKRAN TURU** (göz) | `karne/probe/*.png` | 0 | 0 |

**🔴 CANLI İHLAL: 0.** 307 nöbet, kırmızı yok.

---

## 2 · AÇIK BORÇLAR — üç küme, hepsi adıyla

### K1 · YUTAN DÜŞÜŞ — 18 dal (14 doğru sessiz + 4 kanal)

| kalem | ölçüm | iş |
|---|---|---|
| K1.1 `LFAViewModel.getLfaItemsError` | kanal 0 görünür okuyucu | **Dikkatli**: LFA mekaniği DONUK, `LFAPlayView` bir ODAK yüzeyi. Toast oyunun tezine aykırı ⇒ dürüst yer **kuşanma rayının boş hâli** |
| K1.2 `SignalViewModel.signalError` | `getCurrentSignal`; geçmiş yüzeyinin kendi dili var, bu AYRI çağrı | sinyal kartının boş/hata hâli |
| K1.3 `AppInfoViewModel.getAppInfoError` | sürüm kapısı **bilerek fail-open** (kodda yazılı) | ⓐ'ya taşınabilir; karar ÖLÇÜMLE |
| K1.4 `StoreItemsViewModel.marketBuyError` | fonksiyonun **çağıranı yok** | 🟡 ölü; `marketBuy` diriltilirse ÖNCE bu |
| K1.5 · 14 doğru sessiz | gerekçesi kodda yazılı | **iş yok** — kayıt altında |

### K2 · ÖLÜ TUŞ — 8, hepsi ulaşılamaz yüzeyde
`MineRift` ×6 · `CryptoHighwayHome` ×2. Ekranlar diriltilirse **önce**
bunlar kapanır (diriliş bedeli; nöbet ulaşılabilirliği ayrıca ölçüyor).

### K3 · BEKLEYEN DÖRT EKRAN — engeli ÜRÜN kararı, kod değil

| ekran | engel | kararı veren |
|---|---|---|
| `ProSearchView` | kimliği `selectedTerminalTab`a bağlı, o alanın **yazıcısı yok**; `TerminalTabs` hiç kullanılmıyor | önce ÖLÇÜM: Terminal'e sekme mi gelecek? |
| `LFAModeSelectionView` | **tek seçenekli** "seçim"; LFA donuk, ikinci mod yok | Reader |
| `CryptoHighwayHome` | canlı karşılığı VAR (Terminal kervanı) ⇒ ikinci mağaza yüzeyi | Reader |
| `MineRift` | modülün MEKANİĞİ yok; açmak YENİ yalan üretir | Reader |

---

## 3 · SIRA — ve sıranın GEREKÇESİ

Ağırlık merdiveni (CLAUDE.md): sessiz kayıp → iddia doğruluğu → paraya
yakınlık → bağ → alet → cila.

1. **K1.2 sinyal** — oyuncunun her gün baktığı yüzey, düşüşü görünmez.
2. **K1.1 LFA eşyaları** — oyunun kalbi; ama ODAK yüzeyi olduğu için
   çözüm rayın boş hâlidir, toast DEĞİL. Yanlış çözüm burada kusurdan kötüdür.
3. **K1.3 AppInfo** — ölç ve sınıfını KESİNLEŞTİR (ⓐ mı ⓑ mi).
4. **K2** — yalnız ilgili ekran diriltilirse.
5. **K3** — Reader kararı bekler; **hiçbiri silinmez**.

⚠ **K1.4 sıraya girmez**: ölü fonksiyonun düşüşünü düzeltmek, kimsenin
gitmediği yolu aydınlatmaktır (GEREK-0065).

---

## 4 · HER KALEMİN BİTİŞ TANIMI

Bir kalem şunlar olmadan kapanmaz:
1. **Ölçüm** — kusurun GERÇEK olduğu ve nerede olduğu (kare ya da sayı).
2. **Düzeltme** — deponun kendi reçetesiyle (elle boş durum yazılmaz —
   hüküm 21.146).
3. **Kanıt** — kare (görsel kusur) ya da mutasyon (yapısal kusur).
4. **Mandal** — ilgili sayı AYNI TURDA sıkılır (hüküm 21.133).
5. **Defter** — DURUM + CEVAPLAR + gerekirse hüküm.

---

## 5 · PLANIN VAKUMU — bu plan nasıl yanlış olur

· **Ölçüm bayatlar.** 18 sayısı bugünün ağacına aittir; nöbet her koşuda
  yeniden ölçer ve plan ondan sonra gelir.
· **Sınıflandırma öznel olabilir.** "Doğru sessiz" 14 kalemin hepsinin
  gerekçesi KODDA yazılı; yazılı olmayan bir gerekçe bu plana giremez.
· **Kalan üç aile ölçüldü ama kapanmadı sayılmaz:** A7'nin 18'i bir
  ARAŞTIRMA LİSTESİDİR, kusur sayısı değil (nöbetin kendi çıktısı bunu
  söyler).
· **Ve bu planın kendisi bir HİPOTEZDİR.** Karar, ölçüm karnesidir
  (`feedback_karar_kaydi_once`).

---

## ⟶ KATMAN 3 — İNŞA

Sıra K1.2'den başlar. Her kalem: ölç → düzelt → kanıtla → mandalı sık →
deftere yaz. Kalem bitmeden sonrakine geçilmez.
