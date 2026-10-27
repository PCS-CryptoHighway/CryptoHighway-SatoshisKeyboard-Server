#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# REFORGE AÇIKLAMASI ONARIMI — KARAR 57 (f) · Blok 494 · onay 147 · READER KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   KURU=1 bash scripts/reforge-aciklama-494-onar.sh dev    # yerel dev DB: yalnız OKUR
#   bash scripts/reforge-aciklama-494-onar.sh dev           # yerel dev DB: ÖNCE/SONRA okur, yazar
#   KURU=1 bash scripts/reforge-aciklama-494-onar.sh prod   # üretim (ssh tüneli): yalnız OKUR
#   bash scripts/reforge-aciklama-494-onar.sh prod          # üretim: ÖNCE/SONRA okur, yazar
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Blok 494 iki seed açıklamasını reforge fiiline çekti. Var olan DB satırı seed'le
# DEĞİŞMEZ: `start.ts` packDefinition için «Var olan satır KORUNUR — hiçbir alan
# yazılmaz»; item açıklaması yalnız tam seed koşusunda senkronlanır, deploy'da koşmaz.
# `purchase.controller.ts` paket `description`'ını DB'den sunar.
#   PackDefinition starter_499   "First forge provisions. One-time."
#                             →  "First reforge provisions. One-time."
#   Item REFINE_MASTER           "… Without it the target level cannot be forged. …"
#                             →  "… Without it the target level cannot be reforged. …"
#   TR: yazılmaz (paket açıklamasının TR satırı yok; REFINE_MASTER TR seed'i zaten
#   «reforge edilemez»). Geçmiş defter satırları (REFINEMENT_COST «Quantum Forge (…)»)
#   o anın kaydıdır, YAZILMAZ.
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hiçbir kod bu iki açıklamayla eşleştirme yapmaz; yalnız gösterimdir.
# · YALNIZ bu iki satırın YALNIZ `description` alanı; `where` anahtar + `description =
#   ESKİ` → değer başka bir şeyse (elle düzeltilmiş, null) DOKUNULMAZ ve ekrana yazılır;
#   ikinci koşu 0 satır yazar (idempotent).
# · ÖNCE/SONRA ekrana basılır; bağlantı dizesi ASLA basılmaz.
# · prod: `.env` kopyalanmaz; tünel + dize bir DEĞİŞKENE (emsal seed-aciklama-318-onar.sh).
# · Deneme: `ESYA_DB_URL` verilirse (ad `_test` ile bitmeli) o DB kullanılır —
#   `tests/seed/reforge-aciklama-494-onar.test.ts` kendi izole test DB'sinde sınar.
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
  echo "kullanım: [KURU=1] bash scripts/reforge-aciklama-494-onar.sh dev|prod"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

export ESKI_PAKET="First forge provisions. One-time."
export YENI_PAKET="First reforge provisions. One-time."
export ESKI_RM="Unlocks the refinement level gate. Without it the target level cannot be forged. Exempt from the gate itself."
export YENI_RM="Unlocks the refinement level gate. Without it the target level cannot be reforged. Exempt from the gate itself."

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const p = await prisma.packDefinition.findUnique({ where: { key: "starter_499" }, select: { description: true } });
  console.log(p ? `PAKET starter_499 = "${p.description}"` : "PAKET starter_499 = (satır yok)");
  const i = await prisma.item.findUnique({ where: { itemCode: "REFINE_MASTER" }, select: { description: true } });
  console.log(i ? `REFINE_MASTER = "${i.description}"` : "REFINE_MASTER = (satır yok)");
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" = "1" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız starter_499 + REFINE_MASTER \`description\` alanı, yalnız değer ESKİ ise) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  const e = process.env as Record<string, string>;
  let toplam = 0;
  const p = await prisma.packDefinition.updateMany({ where: { key: "starter_499", description: e.ESKI_PAKET }, data: { description: e.YENI_PAKET } });
  console.log(`PAKET starter_499 → yeni açıklama · güncellenen satır: ${p.count}`);
  toplam += p.count;
  const i = await prisma.item.updateMany({ where: { itemCode: "REFINE_MASTER", description: e.ESKI_RM }, data: { description: e.YENI_RM } });
  console.log(`REFINE_MASTER → yeni açıklama · güncellenen satır: ${i.count}`);
  toplam += i.count;
  console.log("TOPLAM:", toplam, "(ikinci koşuda 0 beklenir)");
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
