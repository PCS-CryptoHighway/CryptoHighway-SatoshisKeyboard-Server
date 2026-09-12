#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# ORTAK ALETİN KENDİ SINAVI — karar fonksiyonu da bir KAPIDIR, o da sınanır.
#
# 🔴 NİYE: `nobet_hukum` beş mutasyon koşucusunun hükmünü veriyor. Yanlış
#    kararı, YANLIŞ BİR KANIT üretir — ve yanlış kanıt, kanıtsızlıktan daha
#    tehlikelidir çünkü ölçülmüş gibi görünür. Bu yüzden karar fonksiyonu
#    KENDİ konserve girdileriyle sınanır: gerçek jest koşmadan, saniyeler içinde.
#
# Koşum:  bash tools/nobet/ortak-kos-sinav.sh   → 0 temiz · 1 kusurlu
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail
KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$KOK/tools/nobet/ortak-kos.sh"

KUSUR=0

sina() { # $1=ad  $2=beklenen  $3=girdi
  local gercek; gercek="$(nobet_hukum "$3")"
  if [[ "$gercek" == "$2" ]]; then
    printf '  ✅ %-34s → %s\n' "$1" "$gercek"
  else
    printf '  ❌ %-34s → %s (BEKLENEN %s)\n' "$1" "$gercek" "$2"
    KUSUR=$((KUSUR + 1))
  fi
}

echo "── nobet_hukum · üç hâl ──"
sina "hepsi geçti"              GREEN      "Tests:       38 passed, 38 total"
sina "biri düştü"               RED        "Tests:       1 failed, 37 passed, 38 total"
sina "süit koşamadı"            DERLENMEDI "Test suite failed to run
  TS2300: Duplicate identifier."
sina "sıfır iddia koştu"        DERLENMEDI "Tests:       0 total"
sina "hiç Tests satırı yok"     DERLENMEDI "Cannot find module './yok'"
# ⚠ ANSI kaçış dizileri jest'in gerçek çıktısında VAR; karar onlara takılmamalı.
sina "renkli çıktı — düştü"     RED        "$(printf 'Tests:       \033[1m\033[31m2 failed\033[39m\033[22m, 36 passed, 38 total')"
sina "renkli çıktı — geçti"     GREEN      "$(printf 'Tests:       \033[1m\033[32m38 passed\033[39m\033[22m, 38 total')"

echo "── nobet_yama · çıpa tekliği ──"
GECICI="$(mktemp -t ortakkos)"
printf 'aa\nbb\naa\n' > "$GECICI"

nobet_yama "$GECICI" "bb" "cc" 2>/dev/null
[[ $? -eq 0 ]] && printf '  ✅ %-34s → uygulandı\n' "tek çıpa" \
               || { printf '  ❌ %-34s\n' "tek çıpa"; KUSUR=$((KUSUR + 1)); }

nobet_yama "$GECICI" "aa" "zz" 2>/dev/null
[[ $? -eq 4 ]] && printf '  ✅ %-34s → REDDEDİLDİ (4)\n' "iki çıpa (belirsiz)" \
               || { printf '  ❌ %-34s (belirsiz çıpa kabul edildi!)\n' "iki çıpa"; KUSUR=$((KUSUR + 1)); }

nobet_yama "$GECICI" "yok-boyle-bir-sey" "x" 2>/dev/null
[[ $? -eq 3 ]] && printf '  ✅ %-34s → REDDEDİLDİ (3)\n' "çıpa yok" \
               || { printf '  ❌ %-34s\n' "çıpa yok"; KUSUR=$((KUSUR + 1)); }

rm -f "$GECICI"

echo
if [[ "$KUSUR" -eq 0 ]]; then
  echo "HÜKÜM: TEMİZ — karar fonksiyonu üç hâli de doğru ayırıyor."
else
  echo "HÜKÜM: $KUSUR KUSUR — beş mutasyon koşucusunun hükmü GÜVENİLMEZ."
fi
exit $(( KUSUR > 0 ? 1 : 0 ))
