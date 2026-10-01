#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# PERF TABANI — PROD'DAN SALT OKUR (2026-09-14)
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/perf-taban-oku.sh
#   bash scripts/perf-taban-oku.sh --build 2009 --ekran   (→ karne/kapi1/2009.md)
#
# Argümanlar `perf-taban-oku.ts`e AYNEN geçer; `--help` tünel açmadan basar.
#
# NİYE VAR: `npm run perf:taban` yerel DB'yi görünce DOĞRU şekilde reddediyor
# ("yerel DB test verisi taşır; oradan çıkan sayı TABAN DEĞİLDİR") ve prod
# yolunu söylüyor. Bu betik o yolu kurulu hâle getirir — böylece taban okumak
# için kimsenin telefonda gezmesi gerekmez.
#
# ⚠ SALT OKUR. Hiçbir yazma yapmaz; `PROD_OK=1` yalnız okuma kapısını açar.
# ⚠ `.env` KOPYALANMAZ, bağlantı dizesi BASILMAZ (yalnız uzunluk).
# ⚠ Sunucuda tsx KOŞMAZ: tünel açılır, komut MAC'te koşar.
#   Emsal: `scripts/kampanya-metni-onar.sh` · `scripts/oge-adi-onar.sh`
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PERF_TUNEL_PORT:-15437}"
PEM="${PERF_PEM:-$HOME/.ssh/cryptohighway-server.pem}"
SUNUCU="${PERF_SUNUCU:-ubuntu@api.cryptohighway.app}"
cd "$KOK" || exit 1

for a in "$@"; do
  case "$a" in -h|--help) exec npx tsx scripts/perf-taban-oku.ts --help ;; esac
done

TUNEL=""
kapat() { [ -n "$TUNEL" ] && kill "$TUNEL" 2>/dev/null; }
trap kapat EXIT

[ -f "$PEM" ] || { echo "🔴 OKUNAMADI: anahtar yok ($PEM)"; exit 1; }

ssh -o BatchMode=yes -o ExitOnForwardFailure=yes -N \
    -L "${PORT}:localhost:5432" -i "$PEM" "$SUNUCU" 2>/dev/null &
TUNEL=$!
for _ in $(seq 1 12); do
  nc -z 127.0.0.1 "$PORT" 2>/dev/null && break
  perl -e 'select undef,undef,undef,0.6'
done
nc -z 127.0.0.1 "$PORT" 2>/dev/null || {
  echo "🔴 OKUNAMADI: tünel açılmadı. Bu 'taban yok' DEĞİLDİR."
  exit 1
}
echo "tünel açık (127.0.0.1:${PORT})"

URL="$(ssh -o BatchMode=yes -i "$PEM" "$SUNUCU" \
      'grep -m1 "^DATABASE_URL=" ~/CryptoHighwayServer/.env | cut -d= -f2-' 2>/dev/null)"
[ -z "$URL" ] && { echo "🔴 OKUNAMADI: bağlantı dizesi okunamadı"; exit 1; }
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

URL="$(DB_URL="$URL" PORT="$PORT" python3 -c '
import os, re, sys
u = os.environ["DB_URL"].strip().strip("\"'"'"'")
sys.stdout.write(re.sub(r"^(.*)@[^@/]+/", r"\1@127.0.0.1:" + os.environ["PORT"] + "/", u))
')"

DATABASE_URL="$URL" PROD_OK=1 npx tsx scripts/perf-taban-oku.ts "$@"
KOD=$?
unset URL
exit $KOD
