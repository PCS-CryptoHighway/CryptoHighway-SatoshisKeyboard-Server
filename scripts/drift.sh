#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# DRİFT NÖBETİ — eski hatta ne girdi, bizde ne yok (koruma kuralı 5)
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/drift.sh              # bütün dalları özetler
#   bash scripts/drift.sh --tam        # commit listelerini de basar
#   bash scripts/drift.sh --dal inis/gorsel-1
#
# NE İŞE YARAR: koruma kuralı 5 — *"eski ajan 1.3.x bakımını eski repolarda
# sürdürür; her kilometre taşı başında eski repoların canlı dalları fetch
# edilip fark listelenir, düzeltmeler `sk` dalına cherry-pick edilir."*
# O cümle bugüne kadar ELLE yapılıyordu; elle yapılan bir denetim, yapılmadığı
# gün de "yapıldı" görünür. Bu betik farkı SAYIYLA koyar.
#
# ⚠ SALT OKUNUR — ÜÇ KATMAN:
#   1. Yalnız `git fetch` (eski depodan OKUR). Hiçbir şey push etmez,
#      cherry-pick etmez, çalışma ağacına dokunmaz, dal oluşturmaz.
#   2. Başlamadan ÖNCE `eski` remote'unun push URL'sinin `no_push` olduğunu
#      DOĞRULAR; değilse çalışmayı reddeder. Koruma kuralının kendisi bir
#      betiğin varsayımı olamaz — ölçülür.
#   3. `--no-tags`: eski hattın etiketleri bizim depoya karışmaz.
#
# ⚠ ÖLÇÜLEMEDİ ≠ TEMİZ: ağ yoksa, `eski` remote'u yoksa ya da fetch düşerse
#   betik **2** döner ve "ölçülemedi" der. "Drift yok" ile "bakamadım" aynı
#   şekle sahip olamaz.
#
# ⚠ BU BETİK CHERRY-PICK ETMEZ ve etmemeli: hangi commit'in alınacağı bir
#   HÜKÜMDÜR (M1-A7'de olduğu gibi gerekçesiyle yazılır). Araç listeyi verir,
#   kararı insan verir.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$KOK" || exit 2

BIZIM_DAL="${DRIFT_DAL:-sk}"
TAM=0
TEK_DAL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tam) TAM=1; shift ;;
    --dal) TEK_DAL="${2:-}"; shift 2 ;;
    *) echo "bilinmeyen seçenek: $1"; exit 2 ;;
  esac
done

olculemedi() { echo "🔴 ÖLÇÜLEMEDİ: $1"; exit 2; }

# ── 0/3 KORUMA: `eski` var mı ve push kapalı mı ───────────────────────────
git remote get-url eski >/dev/null 2>&1 || olculemedi "\`eski\` remote'u yok ($KOK)"
PUSH_URL="$(git remote get-url --push eski 2>/dev/null)"
[ "$PUSH_URL" = "no_push" ] || olculemedi "\`eski\` remote'unun push URL'si \`no_push\` DEĞİL ($PUSH_URL) — koruma kuralı 1 kırık, drift ölçümü yapılmaz"

git rev-parse --verify "$BIZIM_DAL" >/dev/null 2>&1 || olculemedi "\`$BIZIM_DAL\` dalı yok"

echo "══ DRİFT · $(basename "$KOK") · bizim dal: $BIZIM_DAL ══"
echo "   eski: $(git remote get-url eski)  (push: $PUSH_URL)"

# ── 1/3 FETCH (tek yazma yeri: kendi `.git`imizdeki remote-tracking) ──────
if ! git fetch --no-tags --prune eski >/dev/null 2>&1; then
  olculemedi "fetch düştü (ağ yok ya da erişim reddedildi) — drift BİLİNMİYOR"
fi

# ── 2/3 DALLARI SAY ───────────────────────────────────────────────────────
DALLAR="$(git for-each-ref --format='%(refname:short)' refs/remotes/eski \
  | grep -v '^eski/HEAD$' || true)"
[ -n "$TEK_DAL" ] && DALLAR="eski/$TEK_DAL"
[ -z "$DALLAR" ] && olculemedi "eski remote'unda dal görünmüyor — fetch boş döndü"

TOPLAM=0
DRIFTLI=0
SATIRLAR=()
while IFS= read -r dal; do
  [ -z "$dal" ] && continue
  git rev-parse --verify "$dal" >/dev/null 2>&1 || continue
  n="$(git rev-list --count "$BIZIM_DAL..$dal" 2>/dev/null || echo 0)"
  TOPLAM=$((TOPLAM + n))
  if [ "$n" -gt 0 ]; then
    DRIFTLI=$((DRIFTLI + 1))
    son="$(git log -1 --format='%ad · %s' --date=short "$dal" 2>/dev/null | cut -c1-70)"
    SATIRLAR+=("$(printf '%6s  %-34s %s' "$n" "${dal#eski/}" "$son")")
  fi
done <<< "$DALLAR"

# ── 3/3 RAPOR ─────────────────────────────────────────────────────────────
echo
if [ "$DRIFTLI" -eq 0 ]; then
  echo "✅ DRİFT YOK — eski hattın hiçbir dalında \`$BIZIM_DAL\`de olmayan commit yok."
  exit 0
fi

printf '%6s  %-34s %s\n' "commit" "dal" "eski hattın son commit'i"
printf '%s\n' "${SATIRLAR[@]}"
echo
echo "ⓘ $DRIFTLI dal · toplam $TOPLAM commit \`$BIZIM_DAL\`de YOK."
echo "   Bu bir KUSUR DEĞİL, bir LİSTEdir: 1.3 bakımı eski repoda sürüyor."
echo "   Hangisinin alınacağı hükümdür (emsal: reports/M1-A7-birlestirme-provasi.md)."

if [ "$TAM" -eq 1 ]; then
  while IFS= read -r dal; do
    [ -z "$dal" ] && continue
    n="$(git rev-list --count "$BIZIM_DAL..$dal" 2>/dev/null || echo 0)"
    [ "$n" -eq 0 ] && continue
    echo
    echo "── ${dal#eski/} ($n) ──"
    git log --oneline --no-decorate "$BIZIM_DAL..$dal" | head -40
    [ "$n" -gt 40 ] && echo "   … $((n - 40)) commit daha"
  done <<< "$DALLAR"
fi

# Liste bir kapı değil: çıkış 0. Kapıya çevrilecekse eşiği hüküm belirler.
exit 0
