# CANLIYA İNİŞ STRATEJİSİ — Görsel Devrim (PBE → canlı) · 2026-09-10 (F24 · 24.11)

> Rol sınırı (F24 başlığı): **kod STÜDYONUN; benim rolüm KOORDİNASYON + CANLIYA İNİŞ.** Bu belge stüdyonun
> klasörüne YAZILMAZ (başka oturumun klasörü — `~/.claude/CLAUDE.md` çakışma kuralı); burada yaşar ve
> stüdyo deposunu yalnız OKUR. Yönetmen sözlüğü (K26, parafrazsız): *"canlıya al diyorsam burayı pbe'yi
> canlıya çevir, canlıya dokunma"* — yani "canlıya al" = PBE parçasını canlı görünüme DAHİL ET, canlı
> SUNUCUYA taşıma değil. Canlıya Claude dokunmadı, dokunmaz (K27). İniş, yönetmenin **parça parça**
> "canlıya al" çağrısıyla olur; bu belge o çağrı geldiğinde NE olacağını önceden yazar.

## 1 · İki depo, iki dal — bugünkü mesafe (ölçüldü)

| | Canlı (bu oyun) | PBE (stüdyo) |
|---|---|---|
| Depo | `CryptoHighwayIOS` | `CryptoHighwayIOS-gorsel` (aynı GitHub uzak deposu) |
| Dal | `feat/simulated-framing-compliance` (build **360**) | `feat/gorsel-deneyim` (son commit **2026-08-31**, K68) |
| Ortak ata | `e35f1711` (build 272, 2026-08-29) | aynı |
| Mesafe | **canlı 230 commit ileride** (PBE'de olmayan) | **PBE 72 commit ileride** (canlıda olmayan) |
| Ses varlıkları | 43 `.caf` | 43 `.caf` — **birebir aynı küme**; SOUNDS OF THE READER paketinden henüz hiçbir dosya kopyalanmamış |
| PulseWorld / LivingGlassLayer | **0** dosya | var (Terminal PulseKit, Yama 1) |

**Sonuç:** dal birleştirme (merge) YOK — 230 commit'lik canlı hattı (355→360 dahil altı sürüm, F10-F19
kapanışları) PBE'de yok; tek seferlik merge iki hattı da kırar. İniş **parça parça cherry-pick**tir.

## 2 · İniş birimi = "kademe" (K28 plan v3 modeli)

Sıfır noktası canlı görünümdür. Her kademe: (a) yönetmenin **o parça için** "canlıya al" cümlesi ·
(b) PBE'de o parçanın "vay testi" geçmiş olması (K18-c: **yama atlamak YASAK** — Yama 1 vay testi
geçmeden Yama 2 kapanmaz) · (c) aşağıdaki kapılar.

## 3 · Her kademenin kapıları (canlı hattın bitiş tanımı, eksiksiz)

1. **Cherry-pick** stüdyo commit'leri → canlı dalda ayrı bir dal (`inis/<kademe>`); çakışma çözümü
   canlı hattın lehine (canlı 230 commit önde; RDL token/`Color.` nitelemesi, `uzak_bayrak`, üç duyu…).
2. **249 nöbet yeşil** (`tools/nobetler.sh`) — özellikle: `tap_a11y`/`voiceover_kumanda` (yeni dokunuş yüzeyi
   duyurusuz doğamaz) · `uc_duyu` (göz+kulak+dokunuş aynı koşuldan) · `haptik_ayari` · `renk_rolu`/`kanon_hex`
   (ham hex 0) · `rdl` motion (doğrudan `withAnimation(.easeInOut(duration:` YASAK) · `offscreen_census` ·
   `hitch_olcum` · `ciplak_print`.
3. **Perf tabanı**: `karne/perf-taban-2026-08-22/OLCUM.md` dokuz satır DOLU olmalı (bugün 9/9 ÖLÇÜLEMEDİ) —
   Reader'ın FPS sayacı turu (plan A) ön koşuldur; kapı `min ≥ 110` VE `hitch ≤ 5 ms/s`, aynı sahnede
   önce/sonra. Ölçülmeden efekt inmez (F21'in yirmi üretimi de bu kapıda bekliyor).
4. **K27 dışlamaları**: JuiceEngine YAPILMAYACAK (merkezi his sistemi yok) · 120fps anahtarı
   (`CADisableMinimumFrameDurationOnPhone`) canlının malı, stüdyodan gelmez.
5. **Ses lisansı**: SOUNDS OF THE READER'dan kopyalanan HER dosya canlıya inmeden ticari lisans teyidi
   (READER-EL, runbook 0l). Bugün 0 dosya → bugün bloklamıyor; ilk ses kademesinde şart.
6. **LFA mekaniği DONUK** · tap zone'a yeni jest ASLA · gizli jest bütçesi 1 ve DOLU · tek tuş ESC.
7. **Build + TestFlight + telefon** (T16/TALEP-52; `build_borcu_guard`), cihazda "vay" yönetmenin.
8. Kademe hükmü deftere (`defter-hukumleri.jsonl`) + DURUM/CEVAPLAR; PBE deposuna YAZILMAZ.

## 4 · Sıra (önerilen; her adım yönetmenin "canlıya al"ına bağlı)

| Kademe | İçerik (PBE) | Ön koşul |
|---|---|---|
| 0 | Perf tabanı (Reader FPS turu) | — |
| 1 | Yama 1 çekirdeği: Terminal PulseKit his kutusu (kopma flaşı K28 "kesinlikle geri getir" dahil) | vay testi ✓ (K23-K25 zinciri) · perf önce/sonra |
| 2 | ONE LANGUAGE dalga-1/2 (K60/K67 token'laşma) — çoğu RDL token işi, canlıda büyük kısmı zaten var (F13 16/16) | çakışma: canlı token adları kanon |
| 3 | THE GATE görünen yüzü (K56) · Island nişanı (24.7, READER-EL) | ses lisansı (varsa) |
| 4 | Yama 2 | Yama 1 vay testi (YASAK: yama atlamak) |

## 5 · Ne YAPILMAZ
- PBE dalını canlı dala merge etmek · canlı dalı PBE'ye zorla itmek · stüdyo klasörüne yazmak ·
  perf ölçülmeden efekt indirmek · lisanssız ses indirmek · "canlıya al" cümlesi olmadan kademe indirmek.
