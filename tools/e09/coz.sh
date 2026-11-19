#!/usr/bin/env bash
#
# E09 — 1.3 istemci modelleriyle çözme ölçümü (X393 yöntemi).
#
#   bash tools/e09/coz.sh [örnek klasörü]      (varsayılan: tools/e09/ornekler)
#
# Üç sayı basar, üçü de ayrı:
# 1) kirik   — `tools/e09/kirik/*.json`: coin ağının METİN adetli defter / tahmin / emir
#    şekilleri. 1.3 bunları ÇÖZEMEMELİ (çözücü gerçekten sıkı; boş başarı yok).
# 2) hata    — örnek klasörü: `tests/market/e09-eski-istemci.test.ts`in 1.3 User-Agent'ıyla
#    aldığı yanıtlar (iddialardan ÖNCE yazılır; test düşse de dosya durur). Hepsi ÇÖZÜLMELİ.
#    1.3 coin ağında 200 alırsa o gövde de buraya yazılır ve burada DÜŞER.
# 3) coin çifti — 1.3'e giden çift listelerindeki coin çifti sayısı. Süzgeç varken 0;
#    süzgeç kalkarsa ≥ 1. (1.3 coin çiftini çözebildiği için bunu 2. sayı göstermez.)
# Çıkış 0 = (kirik hata 0) ve (hata 0) ve (coin çifti 0). Klasör boşsa / çift listesi yoksa
# ölçüm YAPILMAMIŞTIR (çıkış 2): önce testi koş.
#
# Modeller ch-repos/CryptoHighwayIOS 36f8aff3'ten kopyadır (salt okunur kaynak).
set -euo pipefail
ORNEK="${1:-$(cd "$(dirname "$0")" && pwd)/ornekler}"
ORNEK="$(cd "$ORNEK" && pwd)"
cd "$(dirname "$0")"

export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
CIKTI="$(mktemp -d)/e09-coz"
xcrun swiftc -O -o "$CIKTI" ch13-modeller/*.swift

"$CIKTI" --kirik kirik

if ! ls "$ORNEK"/*.json >/dev/null 2>&1; then
  echo "ornekler: dosya = 0 — ÖLÇÜLMEDİ (önce: bash scripts/test-izole.sh tests/market/e09-eski-istemci.test.ts)"
  exit 2
fi
"$CIKTI" "$ORNEK"
