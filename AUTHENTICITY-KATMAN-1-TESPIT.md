# AUTHENTICITY · KATMAN 1 — TESPİT

> Katman 0'ın sözleşmesine göre koşuldu. **Her sayı ölçüldü; hiçbiri tahmin.**
> Sınıflar: 🔴 **CANLI İHLAL** · 🟡 **DİRİLİŞ BORCU** · ⚪ **MÜHÜRLÜ** · ✅ temiz
>
> **Tarih:** 2026-09-14 · **Durum:** 1. ve 2. adım koştu, 3-4 sırada

---

## ÖZET TABLO — 12 aile

| # | aile | alet | 🔴 canlı | 🟡 borç | durum |
|---|---|---|---|---|---|
| A1 | Yokluk sıfır gibi görünür | `yokluk_sifir_degil_guard` | **0** | 0 | ✅ kapalı |
| A2 | Aynı gerçek iki sayı | `drop_merdiveni_aynasi_guard` (Y5) | **0** | 0 | ✅ oran ekseni |
| A3 | Mutlak yasak açığa düşüyor | `sahte-rakip-kalkani` (sunucu) | **0** | 0 | ✅ kapalı |
| A4 | Cümle ürüne uymuyor | `deneme_vaadi_kapisi_guard` | **0** | 0 | ✅ kapalı |
| A5 | Ham kayıt ekranda | — | **0** | ? | 🔶 **alet YOK** |
| A6 | Sahte veri maketi | — | **0** | **1 ekran** | 🔶 **alet YOK** |
| A7 | Başarısızlık başarı gibi | `grafik_hali_guard` (yalnız grafik) | **0** | 2 | 🔶 **kapsam dar** |
| A8 | **Ölü tuş** | `olu_tus_guard` 🆕 | **0** | **8** | ✅ **bu turda** |
| A9 | Görünmeyen zorunlu metin | `compliance_metin_guard` | **0** | 0 | ✅ kapalı |
| A10 | Kanıt dili yanlış yerde | `altin_yasasi_guard` | **0** | 0 | ✅ kapalı |
| A11 | Sessiz geri bildirim | `dokunus_hissi_guard` · `uc_duyu_guard` | **0** | 0 | ✅ kapalı |
| A12 | Sahte kıtlık / aciliyet | sözlük taraması (6.026 kayıt) | **0** | 0 | ✅ **sıfır isabet** |

### 🔴 CANLI İHLAL TOPLAMI: **0**

Bugün kapatılan altı kusurdan sonra, **aleti olan hiçbir ailede oyuncunun
gördüğü bir sahtelik kalmadı.** Bu bir "temiz" ilanı DEĞİL — üç ailenin
aleti henüz yok (A5 · A6 · A7'nin geniş hâli) ve **ölçülmeyen yer temiz
sayılmaz** (KATMAN-0 §6).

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

## 3 · ALETİ OLMAYAN ÜÇ AİLE — SIRADAKİ İŞ

| aile | niye zor | alet taslağı |
|---|---|---|
| **A5** ham kayıt ekranda | "kod gibi ad" öznel | `Text(x)` içeriği `[A-Z]{2,}[a-z]+[A-Z]` / `_` / `snake_case` kalıbı taşıyorsa aday; sözlükten türetilmiş adlar muaf |
| **A6** sahte veri maketi | uydurma veri gerçeğe benzer | sabit dizi literali + `ForEach` + ekran izi; **+ boş eylem** kesişimi (A8 ile birlikte kuvvetli sinyal) |
| **A7** başarısızlık başarı gibi | her yüzeyin kendi hâl makinesi | `isLoading`/`isEmpty` dallarında **hata dalı YOKSA** aday; emsal `grafik_hali_guard`ın kanal şartı |

**Sıra gerekçesi:** A6 en pahalı yanlış (sahte veri = doğrudan Authenticity
ihlali), A7 en yaygın (her liste), A5 en öznel. ⇒ **A6 → A7 → A5.**

---

## 4 · KATMAN 1'İN AÇIK KALEMLERİ

1. 🟡 **`CryptoHighwayHome`** — 15 sahte satır + 2 ölü tuş. Ya gerçek veriye
   bağlanır ya silinir; **Reader kararı** (ölçüm hazır).
2. 🟡 **`MineRift`** — 6 ölü tuş; yerine `RiftView` canlı. Muhtemelen
   süperseded ⇒ silme adayı, ama önce ölçüm.
3. 🔶 **A6 · A7 · A5 aletleri** yazılacak (yukarıdaki taslaklar).
4. 🔶 **3. adım (ekran turu)** ve **4. adım (zincir sınaması)** koşulmadı.

---

## ⟶ DURUM

**303 nöbet, kırmızı yok** · BUILD SUCCEEDED · `strings_doctor --strict`
temiz · iki depoda bekleyen 0.

**🔴 Canlı Authenticity ihlali: 0** — ama bu, üç ailenin ölçülmediği
kaydıyla birlikte okunur.
