#!/usr/bin/env bash
#
# E09 — 1.3 istemci modelleriyle çözme ölçümü (X393 yöntemi).
#
#   bash tools/e09/coz.sh
#
# 1) `tools/e09/kirik/*.json`  — coin ağının METİN adetli yanıtları. 1.3 bunları
#    ÇÖZEMEMELİ: çözücünün gerçekten sıkı olduğunun kanıtı (boş başarı yok).
# 2) `tools/e09/ornekler/*.json` — `tests/market/e09-eski-istemci.test.ts`in 1.3
#    User-Agent'ıyla aldığı gerçek yanıtlar. Hepsi ÇÖZÜLMELİ → hata = 0.
#    Klasör boşsa ölçüm YAPILMAMIŞTIR (çıkış 2): önce testi koş.
#
# Modeller ch-repos/CryptoHighwayIOS 36f8aff3'ten kopyadır (salt okunur kaynak).
set -euo pipefail
cd "$(dirname "$0")"

export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
CIKTI="$(mktemp -d)/e09-coz"
xcrun swiftc -O -o "$CIKTI" ch13-modeller/*.swift

"$CIKTI" --kirik kirik

if ! ls ornekler/*.json >/dev/null 2>&1; then
  echo "ornekler: dosya = 0 — ÖLÇÜLMEDİ (önce: bash scripts/test-izole.sh tests/market/e09-eski-istemci.test.ts)"
  exit 2
fi
"$CIKTI" ornekler
