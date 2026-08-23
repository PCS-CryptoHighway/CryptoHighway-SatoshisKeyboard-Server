# `_bayat/` — şema göçünde geride kalmış scriptler

**Buradaki hiçbir dosya koşmaz.** Her biri kendi başında bir çalışma-zamanı
kapısı taşır ve niye durduğunu söyler.

## Nasıl bulundular

`tsconfig.json` `include: ["src"]` taşıyordu — yani `scripts/` altındaki 85
dosyanın **hiçbiri** tip denetiminden geçmiyordu. `npm run build` de aynı
config'i okuduğu için deploy da görmüyordu.

Kapsam genişletilip ölçüldüğünde: **53 hata / 14 dosya.** Sınıflandırınca
(ham sayı yanıltır) 11'i "tip zayıf" değil **çalışmaz** çıktı:

| Kayıp dayanak | Etkilenen |
|---|---|
| `MarketOrder` · `TradePair` modelleri şemadan kalktı | 6 script |
| `MemoryCore.usdBalance` alanı kalktı | 3 bot scripti |
| `UserItem` bileşik anahtarına `level` eklendi | 3 script |
| `User.create` zorunlu alanları değişti | `verify-rewards` |

Hiçbiri `package.json`a bağlı değildi; en yenisi 2026-04-11 tarihliydi.

## Niye silinmediler

Dönüştür-silme. Ama asıl sebep pratik: bir bayat script'in en tehlikeli hâli
**yarısına kadar çalışıp ardında yarım veri bırakmasıdır**. İsim uyarır,
kapı DURDURUR — ikisi aynı şey değil.

## Diriltmek

```bash
npx tsc -p tsconfig.scripts.json   # bu dosyayı include'a geri al, hataları oku
```

Şemanın bugünkü karşılığına bağla, dosyayı `scripts/`e geri taşı, kapı
bloğunu sil. ⚠ Kapıyı silmek dosyayı çalışır yapmaz — tsc'yi yeşile boyamak
yapar.
