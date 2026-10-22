#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# FIRE MASTER AÇIKLAMASI ONARIMI — KARAR 107 + onay 35 §D-4 · Blok 310 · READER KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   KURU=1 bash scripts/fire-aciklama-310-onar.sh dev    # yerel dev DB: yalnız OKUR
#   bash scripts/fire-aciklama-310-onar.sh dev           # yerel dev DB: ÖNCE/SONRA okur, yazar
#   KURU=1 bash scripts/fire-aciklama-310-onar.sh prod   # üretim (ssh tüneli): yalnız OKUR
#   bash scripts/fire-aciklama-310-onar.sh prod          # üretim: ÖNCE/SONRA okur, yazar
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Seed açıklaması Blok 310'da düzeldi; var olan DB satırı seed'le DEĞİŞMEZ
# (`start.ts` master upsert'ü `update: {}`). `game/lfa` DTO `description`
# bu sütunu RN Classic kartına taşır (onay 35 §D-4):
#   FIRE_MASTER "Every 10 APS drops a fire charge. Each charge deals auto-combo damage every 0.1s. 100s lifetime."
#            →  "Every 10 APS adds a fire stack. Each fire stack adds +1 combo every 0.1s. 100s lifetime."
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hiçbir kod `Item.description` ile eşleştirme yapmaz; açıklama yalnız gösterimdir.
# · YALNIZ `FIRE_MASTER` satırının YALNIZ `description` alanı; `where` kod +
#   `NOT description = yeni` → ikinci koşu 0 satır yazar (idempotent).
# · ÖNCE/SONRA ekrana basılır; bağlantı dizesi ASLA basılmaz.
# · prod: `.env` kopyalanmaz; tünel + dize bir DEĞİŞKENE (emsal esya-adi-290-onar.sh).
# · Deneme: `ESYA_DB_URL` verilirse (ad `_test` ile bitmeli) o DB kullanılır —
#   `tests/seed/fire-aciklama-310-onar.test.ts` kendi izole test DB'sinde sınar.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HEDEF="${1:-}"
KURU="${KURU:-0}"
PORT="${OGE_TUNEL_PORT:-15436}"
PEM="${PERF_PEM:-$HOME/.ssh/cryptohighway-server.pem}"
SUNUCU="${PERF_SUNUCU:-ubuntu@api.cryptohighway.app}"
cd "$KOK" || exit 1

TUNEL=""
kapat() { [ -n "$TUNEL" ] && kill "$TUNEL" 2>/dev/null; }
trap kapat EXIT

URL=""
if [ -n "${ESYA_DB_URL:-}" ]; then
  case "$ESYA_DB_URL" in
    *_test|*_test\?*) URL="$ESYA_DB_URL"; echo "deneme DB (_test)";;
    *) echo "🔴 ESYA_DB_URL yalnız _test DB için"; exit 1;;
  esac
elif [ "$HEDEF" = "dev" ]; then
  [ -f .env ] || { echo "🔴 .env yok — ana Server klasöründe koş"; exit 1; }
  URL="$(grep -m1 '^DATABASE_URL=' .env | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/')"
  case "$URL" in
    *localhost*|*127.0.0.1*) echo "dev DB (yerel; dize basılmaz)";;
    *) echo "🔴 .env DATABASE_URL yerel değil — dev hedefi reddedildi"; exit 1;;
  esac
elif [ "$HEDEF" = "prod" ]; then
  [ -f "$PEM" ] || { echo "🔴 ONARILAMADI: anahtar yok ($PEM)"; exit 1; }
  ssh -o BatchMode=yes -o ExitOnForwardFailure=yes -N \
      -L "${PORT}:localhost:5432" -i "$PEM" "$SUNUCU" 2>/dev/null &
  TUNEL=$!
  for _ in $(seq 1 12); do
    nc -z 127.0.0.1 "$PORT" 2>/dev/null && break
    perl -e 'select undef,undef,undef,0.6'
  done
  nc -z 127.0.0.1 "$PORT" 2>/dev/null || { echo "🔴 ONARILAMADI: tünel açılmadı."; exit 1; }
  echo "tünel açık (127.0.0.1:${PORT})"
  URL="$(ssh -o BatchMode=yes -i "$PEM" "$SUNUCU" \
        'grep -m1 "^DATABASE_URL=" ~/CryptoHighwayServer/.env | cut -d= -f2-' 2>/dev/null)"
  [ -z "$URL" ] && { echo "🔴 ONARILAMADI: bağlantı dizesi okunamadı"; exit 1; }
  URL="$(DB_URL="$URL" PORT="$PORT" python3 -c '
import os, re, sys
u = os.environ["DB_URL"].strip().strip("\"'"'"'")
sys.stdout.write(re.sub(r"^(.*)@[^@/]+/", r"\1@127.0.0.1:" + os.environ["PORT"] + "/", u))
')"
else
  echo "kullanım: [KURU=1] bash scripts/fire-aciklama-310-onar.sh dev|prod"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

YENI="Every 10 APS adds a fire stack. Each fire stack adds +1 combo every 0.1s. 100s lifetime."

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const r = await prisma.item.findMany({
    where: { itemCode: "FIRE_MASTER" },
    select: { itemCode: true, description: true },
  });
  for (const s of r) console.log(`${s.itemCode} = "${s.description}"`);
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" = "1" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız FIRE_MASTER · yalnız \`description\` alanı) ──"
YENI="$YENI" DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  const yeni = process.env.YENI as string;
  const r = await prisma.item.updateMany({ where: { itemCode: "FIRE_MASTER", NOT: { description: yeni } }, data: { description: yeni } });
  console.log(`FIRE_MASTER → yeni açıklama · güncellenen satır: ${r.count}`);
  console.log("TOPLAM:", r.count, "(ikinci koşuda 0 beklenir)");
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
