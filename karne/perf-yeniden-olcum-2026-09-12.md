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

## Sıradaki ölçüm — yeni eksen

Fiyat ekseni elendi. Sıradaki aday eksenler (hepsi örneklerde ZATEN var,
yeni telemetri gerekmez): `hnA/hnB/hnC` (hitch kaynağı sayaçları) ·
`mem_used` · `windows` · `faz` (açılış/orta/uzun). Bir sonraki tur bunları
aynı yöntemle tarar: önce korelasyon, sonra kod.
