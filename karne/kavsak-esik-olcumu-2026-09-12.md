# KAVŞAK EŞİĞİ ÖLÇÜMÜ — prod, salt okur (2026-09-12)

> **Hüküm: EŞİK YAZILAMAZ. Sebep ölçüm yapılmaması değil, NÜFUSUN YETMEMESİ.**
> Ölçüm KOŞTU ve cevabı "daha az oyuncu var" oldu. Bu bir başarısızlık değil
> bir SONUÇ: bilinmeyen bir boşluk, SAYILI bir sınıra dönüştü.

## Yöntem

`psql` ile doğrudan prod veritabanı, **yalnız `SELECT`**. Hiçbir satır
yazılmadı/güncellenmedi/silinmedi. Kimlik sütunu (e-posta · kullanıcı adı ·
`userId`) okunmadı ve basılmadı — yalnız sayısal sütunların YÜZDELİKLERİ.
Ham ortalama basılmadı: ortalama tek bir balinayla kayar.

⚠ **İLK DENEME SIR SIZDIRDI VE YÖNTEM O YÜZDEN DEĞİŞTİ.** Bağlantı dizesini
kabuk genişletmesiyle kırpmıştım (`${DATABASE_URL%%\?*}`); parolanın kendisi
`?` içerdiği için kırpma yanlış yerden kesti ve **psql'in HATA MESAJI parolanın
bir parçasını bastı**. Ders: bir aracın HATA yolu, başarı yolu kadar sır
sızdırabilir. İkinci yöntemde URL yalnız süreç belleğinde çözülüyor, node'un
stderr'i `/dev/null`, psql'e PG* değişkenleriyle veriliyor.

## Ölçülen

### Nüfus

| ne | kaç |
|---|---|
| kayıtlı hesap | 120 |
| fiilen zincir atmış | 26 |
| Omegatsu kapatmış | 26 |
| APS'si ölçülebilir (bestPeakAps > 0) | 15 |
| sezon ödülü talep etmiş KİŞİ | 3 |

### Dağılımlar (yalnız sıfır-olmayan)

| ölçü | n | p50 | p60 | p75 | p90 | en büyük |
|---|---|---|---|---|---|---|
| `bestPeakAps` | 15 | 7,00 | 9,20 | 24,50 | 33,80 | 35,00 |
| `longestChainCount` | 26 | 3 | 7 | 15 | 282 | 669 |
| `currentStreak` | 26 | 1 | 1 | 1 | 2 | **8** |

### Sezon XP (iki sezon)

| sezon | n | p50 | p75 | p90 | en büyük |
|---|---|---|---|---|---|
| 28ad0c6d… | 90 | 100 | 100 | 200 | 33.145 |
| bd0bf8f5… | 70 | 100 | 100 | 600 | 17.820 |

### Sezon ödül talebi

99 talep, **3 kişi**, en yüksek kademe 33 (FREE 66 · PREMIUM 33).

## Hüküm

**1. EŞİK YAZILAMAZ — ölçüm aletinin KENDİ kuralı gereği.**
`scripts/kavsak-esik-olcumu.ts` künyesinde yazılı: `MIN_ORNEK = 30`, ve
gerekçesi *"az örnekten eşik uydurmak, ölçmemekten daha tehlikelidir çünkü
ölçülmüş gibi görünür."* APS'de n = 15, zincir ve seride n = 26. Üçü de
tabanın ALTINDA. Dokuz kavşağın dokuz `esik` alanı `null` KALIR.

**2. `UserSeasonRoute` TABLOSU BUGÜN AÇILMAZ.** Eşikler yazılmadan çekirdek
(`InterchangeCore`) `bar == nil` iken YAPISAL olarak kapalıdır. Tabloyu şimdi
kurmak, kapısı hiç açılmayacak bir kalıcı yapı doğurmak olurdu —
[[feedback_canlida_kurulu_calisti_degil]]: kurulu olmak çalışmak değildir.

**3. 🔴 YAN BULGU — AV DEFTERİ'NİN İKİNCİ SLOTU FİİLEN ULAŞILMAZ.**
Slot 2'nin seri anahtarı `STREAK_LEVEL_2 = 316` gün. Yaşayan en uzun seri
**8**. Yani o anahtarla slot bu yıl kimsede açılmaz. Sabit uydurma DEĞİL —
`mission.progress.service.ts`in kendi canlı sabiti ve ben onu aynaladım; ama
"şart okunabilir" ile "şart ulaşılabilir" aynı şey değildir. Slotun İKİNCİ
anahtarı (mühürlü aylık tahta) çalışıyor, yani slot ölü değil; ölü olan SERİ
kolu. Eşik sahibi hat bunu bilerek karar vermeli.

**4. NE ZAMAN YENİDEN ÖLÇÜLÜR.** Tetik SAYIDIR, takvim değil: APS'si ölçülebilir
oyuncu **30**'a ulaştığında. Bugün 15 — yarısı. Aynı SQL yeniden koşar.
