# RAF TABLOSU — 2026-09-17 (D3.1 · salt-okur)

> **Soru:** bugün mağazada ne AÇIK, ne KAPALI — ve bunu nereden biliyoruz?
>
> Her sütun kaynağıyla birlikte yazılıdır. Ölçülemeyen hiçbir hücreye tahmin
> yazılmadı; ölçülemeyen ADIYLA söylendi ve komutu verildi.

## ① Apple tarafı — ÖLÇÜLDÜ (`npm run kapi:asc`, 2026-09-17)

11 ürünün **hepsi** `APPROVED` ve Apple tarafında satılabilir durumda.
Mutabakat temiz: Apple'da olup yerelde olmayan ya da tersi bir ürün yok.

## ② Ürün metni — ÖLÇÜLDÜ (`npm run kapi:urun-metni`, 2026-09-17)

10 yerel okundu: **sapma 0**. Gold paketlerinin sayıları sunucunun verdiğiyle
birebir (1.000 · 7.500 · 25.000), abonelik açıklamaları sayısız.
🔴 Dört aboneliğin de **yalnız `en-US`** yerelleştirmesi var (TR yok) — metin
hazır, ASC'ye yazım Reader'da (hüküm 21.277).

## ③ Paket rafı — depo tohumu (`src/seed/packdefinition.seed.json`)

| paket | tohum `active` | pencere | fiyat | not |
|---|---|---|---|---|
| `starter_499` | **true** | — | $4.99 | tohumda açık olan tek paket |
| `starter_099` | false | — | $0.99 | |
| `genesis_founder` | false | **72 saat** | $4.99 | pencere artık ÖDEME kapısında da uygulanıyor (21.278) |
| `season_launch_1__premium_pass` | false | — | $4.99 | |
| `season_2__premium_pass` | false | — | $4.99 | |
| `season_3__premium_pass` | false | — | $4.99 | |

⚠ **Bu sütun TOHUMDUR, canlı DB değildir.** Prod'daki `PackDefinition.active`
değerleri ayrı bir okumadır ve bu turda ÖLÇÜLMEDİ.

## ④ Faz bayrakları — ÖLÇÜLEMEDİ (bugüne kadar YOLU YOKTU)

`scripts/read-phase-flags.ts` bu ölçümü yapar ama başlığındaki kullanım satırı
sunucuda `npx tsx` diyor — bu deponun demir kuralı **sunucuda tsc/tsx yasak**.
Yani bayrakların canlı durumu prod'da okunamıyordu.

Bugün yolu açıldı: `tools/prod-yaz/bayrak-oku.js` (düz JS · node · prod kapısı ·
vakum kapısı · listeyi derlenmiş `dist`ten alır). Üç sınıfı AYIRIR:

- **DOĞMAMIŞ** — seed'de var, DB'de satır yok. Bu *kapalı değildir*: kapalı bir
  KARAR, doğmamış bir UNUTMADIR (deponun kayıtlı dersi: FIGHTARENA).
- **KISMİ** — `enabled` ama `rolloutPercent < 100`. "Açık" demek yanlıştır.
- **SÖZLÜKSÜZ** — DB'de var, seed'de yok.

Koşum (alet bir sonraki yayınla sunucuya iner):

```
ssh … 'cd /home/ubuntu/CryptoHighwayServer && set -a && . ./.env && set +a \
  && node tools/prod-yaz/bayrak-oku.js'
```

## ⑤ Bu tablonun söylemedikleri

- Prod DB'deki `PackDefinition.active` değerleri (yalnız tohum okundu).
- Bir bayrağın açık olması, o yüzeyin oyuncuya **ULAŞTIĞI** anlamına gelmez:
  paket aktifliği · ürün satılabilirliği · istemci sürümü ayrı kapılardır.
- Teklif rayının kişiselleştirme/bastırma kuralları (guardrail #6 vb.).
