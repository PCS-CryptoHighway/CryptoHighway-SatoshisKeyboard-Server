#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# KARE BÜTÇESİ — PROD'DAN OKUMA, SSH TÜNELİYLE (2026-09-12)
#
# 🔴 NİYE VAR: `scripts/perf-taban-oku.ts` prod'a bağlanamıyordu. Prod `.env`in
#   `DATABASE_URL`i `localhost:5432` diyor — veritabanı sunucunun KENDİSİNDE,
#   dışarı açık değil. Betik bunu görüp DOĞRU davrandı: hüküm VERMEDİ
#   ("kaynak: localhost" yazıp durdu). Eksik olan tek şey bir tüneldi.
#
#   O tünel bugüne kadar her seferinde ELDE kuruluyordu ve o yüzden ölçüm
#   "yapılabilir ama yapılmamış" hâlde kaldı. Bir işin hatırlanmaya bağlı
#   olması, o işin yapılmayacağı anlamına gelir
#   ([[feedback_hatirlamak_mekanizma_degil]]) ⇒ betik oldu.
#
# 🔴 SIR DİSKE YAZILMAZ, BASILMAZ (2026-09-12 sabahki ders): bağlantı dizesi
#   yalnız SÜREÇ BELLEĞİNDE yaşar; `.env` hiçbir yere kopyalanmaz; stderr
#   `/dev/null`; basılan tek şey uzunluktur. Host değişimi SON `@`dan sonraki
#   bölümde yapılır — parola `@` ya da `:` içerebilir ve naif bir kırpma
#   parolayı BÖLER (bu tam olarak yaşandı, psql'in HATA MESAJI bir parça bastı).
#
# Kullanım:  bash scripts/perf-taban-tunel.sh
# Çıkış   :  0 kapı açık · 1 kapı kapalı ya da ÖLÇÜLEMEDİ
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PERF_TUNEL_PORT:-15433}"
PEM="${PERF_PEM:-$HOME/.ssh/cryptohighway-server.pem}"
SUNUCU="${PERF_SUNUCU:-ubuntu@api.cryptohighway.app}"
cd "$KOK" || exit 1

TUNEL=""
kapat() { [ -n "$TUNEL" ] && kill "$TUNEL" 2>/dev/null; }
trap kapat EXIT

[ -f "$PEM" ] || { echo "🔴 ÖLÇÜLEMEDİ: anahtar yok ($PEM)"; exit 1; }

ssh -o BatchMode=yes -o ExitOnForwardFailure=yes -N \
    -L "${PORT}:localhost:5432" -i "$PEM" "$SUNUCU" 2>/dev/null &
TUNEL=$!
for _ in $(seq 1 12); do
  nc -z 127.0.0.1 "$PORT" 2>/dev/null && break
  perl -e 'select undef,undef,undef,0.6'
done
nc -z 127.0.0.1 "$PORT" 2>/dev/null || {
  echo "🔴 ÖLÇÜLEMEDİ: tünel açılmadı. Bu 'performans iyi' DEĞİLDİR."
  exit 1
}
echo "tünel açık (127.0.0.1:${PORT})"

URL="$(ssh -o BatchMode=yes -i "$PEM" "$SUNUCU" \
      'grep -m1 "^DATABASE_URL=" ~/CryptoHighwayServer/.env | cut -d= -f2-' 2>/dev/null)"
[ -z "$URL" ] && { echo "🔴 ÖLÇÜLEMEDİ: bağlantı dizesi okunamadı"; exit 1; }
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

URL="$(DB_URL="$URL" PORT="$PORT" python3 -c '
import os, re, sys
u = os.environ["DB_URL"].strip().strip("\"'"'"'")
# Host YALNIZ son `@`dan sonra değişir; parola `@`/`:` içerebilir.
sys.stdout.write(re.sub(r"^(.*)@[^@/]+/", r"\1@127.0.0.1:" + os.environ["PORT"] + "/", u))
')"

PROD_OK=1 DATABASE_URL="$URL" npx tsx scripts/perf-taban-oku.ts 2>/dev/null
KOD=$?
unset URL
exit $KOD
