#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# TAKILMANIN ADRESİ — PROD'DAN SALT OKUR (2026-09-14)
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/perf-hitch-adresi.sh
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# `perf-taban-oku.sh` KAPI-1'i yargılar: *"min fps 77, hitch 5.7 — kapalı."*
# Ama bu bir ALARMDIR, bir ADRES değil. Oysa istemci adresi ZATEN gönderiyor:
# `FPSCounterHUD` her 30 sn'de takılmanın olduğu EN KÖTÜ ÜÇ yüzeyi
# `hnA/hnB/hnC` (+ `…ms`, `…n`) alanlarıyla yolluyor.
#
# ⇒ Sebep ölçülmüştü, yalnız OKUNMUYORDU. Bu betik onu okur.
#   *"Ölçüm bir alarm, ama bir adres değildir"* — HUD'un kendi cümlesi.
#
# ⚠ SALT OKUR. Yazma YOK.
# ⚠ `.env` KOPYALANMAZ, bağlantı dizesi BASILMAZ (yalnız uzunluk).
# ⚠ Sunucuda tsx KOŞMAZ: tünel açılır, komut MAC'te koşar.
#   Emsal: `scripts/perf-taban-oku.sh`
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${HITCH_TUNEL_PORT:-15438}"
PEM="${PERF_PEM:-$HOME/.ssh/cryptohighway-server.pem}"
SUNUCU="${PERF_SUNUCU:-ubuntu@api.cryptohighway.app}"
cd "$KOK" || exit 1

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
  echo "🔴 OKUNAMADI: tünel açılmadı. Bu 'adres yok' DEĞİLDİR."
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

# ⚠ TS AYRI DOSYADA: `npx tsx -e '...'` yolu Türkçe metindeki kesme
#   işaretlerinde kabuk tırnağını KESİYOR (ölçüldü: "Unterminated string
#   literal"). Emsal `perf-taban-oku.ts` zaten ayrı dosya.
DATABASE_URL="$URL" npx tsx scripts/perf-hitch-adresi.ts
KOD=$?
unset URL
exit $KOD
