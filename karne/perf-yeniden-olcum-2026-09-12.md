# KARE BÜTÇESİ — YENİDEN ÖLÇÜM (prod, salt okur · 2026-09-12)

> **Hüküm: KAPI HİÇ AÇILMADI VE DURUM KÖTÜLEŞTİ.** Efektlerin park olma
> sebebi artık "ölçüm yok" değil — ölçüm VAR ve kırmızı.

## Yöntem

Prod `.env`in `DATABASE_URL`i `localhost:5432` diyor: veritabanı sunucunun
kendisinde. Mac'ten doğrudan bağlanılamaz ⇒ **ssh tüneli** (`-L`), ve
`scripts/perf-taban-oku.ts` tünel üzerinden koştu. Yalnız `SELECT`.

⚠ **SIR DİSKE YAZILMADI.** Bağlantı dizesi yalnız süreç belleğinde yaşadı;
host değişimi SON `@`dan sonraki bölümde yapıldı (parola `@`/`:` içerebilir);
stderr `/dev/null`. Basılan tek şey uzunluktu.

⚠ **ARACIN KENDİ KAPISI DOĞRU ÇALIŞTI:** ilk denemede betik `kaynak: localhost`
görüp hüküm VERMEDİ. Yanlış veritabanına bakıp "ölçüm" demedi.

## Ölçülen — build kırılımı

Alan: `hitchOrt` (30 sn ORTALAMASI — kapının ölçtüğü sayı).
Debug ve simülatör örnekleri düşüldü (330 Debug · 0 sim).

| build | gün | n | min fps | hitch 30s ORT |
|---|---|---|---|---|
| 348 | 09-10 | 23 | 58 | 18,4 |
| 354 | 09-10 | 60 | 66 | 14,0 |
| 356 | 09-10 | 57 | 78 | 13,2 |
| 359 | 09-10 | 32 | 72 | 14,5 |
| 360 | 09-10 | 81 | 48 | 15,6 |
| 364 | 09-11 | 1 | 66 | 37,6 |
| 368 | 09-11 | 3 | 46 | 81,0 |
| 371 | 09-11 | 16 | **18** | **91,0** |
| 376 | 09-11 | 33 | 40 | 21,4 |
| 377 | 09-11 | 27 | 41 | 25,0 |
| 378 | 09-11 | 8 | 21 | 26,3 |
| 379 | 09-11 | 14 | 46 | 19,7 |
| 380 | 09-11 | 68 | **20** | 20,5 |

**Kapı: min fps ≥ 110 VE hitch 30s ORT ≤ 5.**

## Ekran kırılımı (en kötüden)

| ekran | n | min fps | en kötü 0,5 sn penceresi |
|---|---|---|---|
| `kok` (kök yığın) | 30 | 18 | 852,1 ms/s |
| `activity` | 18 | 22 | 690,9 |
| `kazanimDolabi` | 5 | 38 | 624,0 |
| `profile` | 19 | 40 | 576,5 |
| `tab.main` (Terminal) | 89 | 49 | 516,9 |

## Hüküm

**1. KAPI HİÇ AÇILMADI.** En iyi gün bile (356 · 09-10) 13,2 ms/s ve min 78 —
kapı 5 ms/s ve 110 istiyor. Yani *"taban alındı, kırmızı"* hükmü 2026-09-10'da
doğruydu ve BUGÜN DE doğru; değişen şey, kırmızının DERİNLEŞMESİ.

**2. 09-10 → 09-11 ARASINDA KÖTÜLEŞTİ.** En çok örnekli iki build:
360 (n=81 · min 48 · 15,6) → 380 (n=68 · min 20 · 20,5). Min fps YARIYA indi.
Bu pencerede inen işler: F21 içerik yüzeyleri (beş yüzey · SEFER · ÇIPLAK
ZİNCİR · AV DEFTERİ). ⚠ BU BİR KORELASYONDUR, NEDEN DEĞİL — hangi ekranın
hangi işi yaptığı ayrıca ölçülür. Ama sıra artık tartışmasız: **yeni efekt
eklenmez, önce bütçe geri kazanılır.**

**3. ESKİ KARNENİN SAYISI YANLIŞ ANLAŞILMIŞTI.** `perf-taban-2026-08-22/OLCUM.md`
"min 107 · hitch 14,5" diyor; o sayı YALNIZ `tab.main` + uzun oturum dilimidir,
uygulamanın tamamı değil. Bütün ekranlar katılınca aynı gün min 48.
⇒ Dilim ile bütün aynı cümleye sığmaz ([[feedback_ham_sayi_yaniltir]]).

**4. ÖLÇÜM ARTIK KENDİ KENDİNE KOŞUYOR.** Reader'a "telefonda FPS aç" denmez
(kural: Reader'a telefon görevi YASAK). HUD açıkken örnekler kendiliğinden
düşüyor; bu karne tünelle, tek komutla yeniden üretilebilir.

## 🔴 HİPOTEZ SINANDI — VE ÇÜRÜDÜ (aynı koşumda)

Aracın kendi notu bir hipotez kuruyordu: *"Yüksek PS pub + yüksek hitch =
kaynak PriceStore."* Bu bir CÜMLEDİR. Sayıyla sınadım — 427 Release örneği:

```
Pearson r (fiyat yayını ↔ takılma) : 0,243
```

| yayın bandı (30 sn) | n | takılma ORT | min fps |
|---|---|---|---|
| 0-20 | 1 | 20,5 | 102 |
| 21-50 | 38 | **35,0** | 21 |
| 51-80 | 376 | **19,5** | 20 |
| 81+ | 12 | **72,8** | 18 |

**HÜKÜM: HİPOTEZ DOĞRULANMADI.** r = 0,24 zayıftır ve bantlar TEK YÖNLÜ
DEĞİL — 21-50 bandı (35,0) 51-80 bandından (19,5) DAHA KÖTÜ. Fiyat yayını tek
başına takılmayı açıklamıyor.

⇒ **Bu yüzden bugün bir "düzeltme" YAZILMADI.** Doğrulanmamış bir sebebe
  yazılan düzeltme, kareyi geri kazandırmadığı gibi kapanmış bir kalem
  görüntüsü üretir — ölçülmemiş bir işi bitmiş göstermek, hiç yapmamaktan
  kötüdür.

## ✅ AMA KESİN BİR İSRAF ÇIKTI (sebep olmasa da israf)

| ölçü | değer |
|---|---|
| fiyat GÖSTERMEYEN ekranda geçen örnek | 102 / 427 |
| o ekranlardaki fiyat yayını | 6.843 / 26.168 — **%26,2** |

Ekranlar: `activity` · `fightArenaGate` · `gamesHub` · `kazanimDolabi` ·
`kok` · `profile` · `quantumForge` · `settings` · `tab.ev`

Yani **her dört fiyat yayınından biri, ekranında hiç fiyat olmayan bir
oyuncuya gidiyor.** Bu, takılmanın sebebi OLMASA BİLE bir israftır ve
ölçülmüştür. Kapatılması ayrı bir kalemdir ve kendi önce/sonra kanıtıyla iner.

## ✅ ÜÇÜNCÜ EKSEN TUTTU — BELLEK (aynı gün, aynı veri)

| eksen | sonuç |
|---|---|
| fiyat yayını | r = 0,243 · bantlar tek yönlü DEĞİL ⇒ elendi |
| oturum uzunluğu | r = **−0,239** ⇒ sızıntı DEĞİL (açılış 55,5 · orta 30,9 · uzun 16,1) |
| **bellek** | **r = 0,492 · TEK YÖNLÜ** ⇒ TUTAN EKSEN |

| bellek (MB) | n | takılma ORT |
|---|---|---|
| 71-74 | 107 | 12,0 |
| 74-79 | 107 | 13,1 |
| 79-111 | 107 | 14,6 |
| **114-267** | 106 | **50,1** |

⚠ **KENDİ HATAMI DÜZELTTİM:** ilk okumada `uzun` fazın TOPLAMI en büyük diye
"oyun uzadıkça kötüleşiyor, sızıntı" dedim. O toplam 297 kayıttan geliyordu;
örnek başına bakınca sıra TERSİNE döndü. Toplam, gerçeği değil KAYIT SAYISINI
takip eder ([[feedback_ham_sayi_yaniltir]]).

### Bellek geri inmiyor — ekran kırılımı

| ekran | n | min MB | p50 | max | takılma |
|---|---|---|---|---|---|
| `tab.main` | 324 | **71** | 75 | 223 | 12,4 |
| `kok` | 48 | 95 | 142 | 267 | 35,7 |
| `activity` | 19 | 108 | 134 | 200 | 78,7 |
| `profile` | 19 | 108 | 132 | 168 | 45,1 |
| `kazanimDolabi` | 5 | 134 | 138 | 160 | 68,9 |

Terminal'in MİNİMUMU 71 MB — uygulamanın temiz tabanı. Sonraki her ekranın
MİNİMUMU 95-134 MB. Bir ekranın minimumu yüksekse yük oraya GELMEDEN ÖNCE
zaten vardı ⇒ **sorun ekran başına maliyet değil, BIRAKMAMA.**

### Mekanizma ve inen iş

iOS deposunda Kingfisher önbellek yapılandırması HİÇBİR YERDE yoktu
(`totalCostLimit` · `memoryStorage` · `ImageCache.default` → sıfır isabet);
yapılandırma yokken varsayılan cihaz belleğinin %25'idir. Üstüne dokuz çağrı
yeri `.cacheMemoryOnly()` diyor (`ItemIcon` dahil).

İnen: `CryptoHighway/Components/Common/GorselBellekKapisi.swift`
(RAM 48 MB · adet 150 · disk 200 MB / 7 gün · arka planda 5 dk).
Nöbet Y1-Y6 · mutasyon 6/6 + kontrol · suit 290 nöbet kırmızı yok ·
TestFlight **386** + telefona kuruldu.

🔴 **KALEM KAPANMADI.** Kanıt sonraki Release örneklerinden gelir: 114 MB üstü
bandın payı düşmediyse tavan yeniden ayarlanır ya da eksen değişir.

## Sıradaki ölçüm — yeni eksen

Fiyat ekseni elendi. Sıradaki aday eksenler (hepsi örneklerde ZATEN var,
yeni telemetri gerekmez): `hnA/hnB/hnC` (hitch kaynağı sayaçları) ·
`mem_used` · `windows` · `faz` (açılış/orta/uzun). Bir sonraki tur bunları
aynı yöntemle tarar: önce korelasyon, sonra kod.
