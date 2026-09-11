#!/usr/bin/env bash
# SEFER YOLU — mutasyon sınavı (2026-09-12)
#   nöbet: tests/sefer/sefer-yolu.test.ts (izole DB)
#
#   MS1 · kazanım izi kapısı sökülür        → S3 kırmızı
#   MS2 · yapısal kilit (acikAnahtar) düşer → S2 kırmızı
#   MS3 · erken toplama serbest bırakılır   → S4 kırmızı
#   MS4 · söz değişir (kırılım yeniden hesaplanır) → S5 kırmızı
#   KONTROL · yalnız YORUM eklenir          → yeşil
#
# Yedek DİSKTE; koşum bitince dosya SHA ile bire bir geri gelmiş olmalı,
# yoksa karne geçersizdir.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

HEDEF="src/features/sefer/sefer.service.ts"
YEDEK_DIZIN="tools/nobet/.mutasyon-sefer-yolu"
mkdir -p "$YEDEK_DIZIN"
ORJ="$YEDEK_DIZIN/sefer.service.ts.orijinal"
cp "$HEDEF" "$ORJ"
ILK_SHA=$(shasum -a 256 "$HEDEF" | cut -d' ' -f1)

kos() {
  npm run test:izole -- tests/sefer/sefer-yolu.test.ts >/tmp/sefer-mut-$$.log 2>&1
  echo $?
}

geri() { cp "$ORJ" "$HEDEF"; }

M0=$(kos)
echo "M0 (temiz)                                   exit=$M0 (beklenen 0)"
if [ "$M0" != "0" ]; then
  echo "🔴 M0 yeşil değil — mutasyon koşulmaz."; geri; exit 1
fi

SONUC=0
adim() {
  local ad="$1" eski="$2" yeni="$3" bekle="${4:-kirmizi}"
  geri
  python3 - "$HEDEF" "$eski" "$yeni" <<'PY'
import sys
from pathlib import Path
p, eski, yeni = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
s = p.read_text(encoding="utf-8")
assert s.count(eski) >= 1, "çıpa yok: %r" % eski[:60]
p.write_text(s.replace(eski, yeni, 1), encoding="utf-8")
PY
  local rc; rc=$(kos); geri
  if { [ "$bekle" = "kirmizi" ] && [ "$rc" != "0" ]; } || { [ "$bekle" = "yesil" ] && [ "$rc" = "0" ]; }; then
    printf '✅ %-42s exit=%s\n' "$ad" "$rc"
  else
    printf '🔴 %-42s exit=%s (beklenen %s)\n' "$ad" "$rc" "$bekle"; SONUC=1
  fi
}

adim "MS1 · kazanım izi kapısı sökülür" \
  "  if (!seferEUygunMu(parca.acquisition)) {" \
  "  if (false) {"

adim "MS2 · yapısal kilit düşer" \
  "        acikAnahtar: userItemId," \
  "        acikAnahtar: null,"

adim "MS3 · erken toplama serbest" \
  "  if (simdi.getTime() < sefer.donus.getTime()) {" \
  "  if (false) {"

adim "MS4 · söz değişir (kırılım yeniden hesaplanır)" \
  "  const kirilim = sefer.kirilim as unknown as SeferKirilimi;" \
  "  const kirilim = { ...(sefer.kirilim as unknown as SeferKirilimi), toplamP1x: 0 };"

adim "KONTROL · yalnız YORUM eklenir" \
  "// ─── TOPLA ───" \
  "// KONTROL: bu satır bir YORUMDUR, ölçüm değil.
// ─── TOPLA ───" "yesil"

geri
SON_SHA=$(shasum -a 256 "$HEDEF" | cut -d' ' -f1)
[ "$ILK_SHA" = "$SON_SHA" ] && AYNI="evet" || AYNI="HAYIR"
echo
echo "GERİ → dosya bire bir: $AYNI"
[ "$AYNI" = "evet" ] || SONUC=1
exit $SONUC
