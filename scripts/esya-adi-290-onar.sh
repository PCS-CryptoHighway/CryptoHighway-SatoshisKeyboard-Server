#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# EŞYA ADI ONARIMI — KARAR 105 (DERSLER satır 290) · Blok 290 · READER KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   KURU=1 bash scripts/esya-adi-290-onar.sh dev    # yerel dev DB: yalnız OKUR
#   bash scripts/esya-adi-290-onar.sh dev           # yerel dev DB: ÖNCE/SONRA okur, yazar
#   KURU=1 bash scripts/esya-adi-290-onar.sh prod   # üretim (ssh tüneli): yalnız OKUR
#   bash scripts/esya-adi-290-onar.sh prod          # üretim: ÖNCE/SONRA okur, yazar
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Seed adları Blok 290'da düzeldi; var olan DB satırları seed'le DEĞİŞMEZ
# (`start.ts` master upsert'ü `update: {}`). Denetim 287 §0 dev DB'de ölçtü:
#   REFINEMENT_BOOST_SCROLL "Refinement Boost Scroll" → "Boost Scroll"
#   REFINEMENT_COPY_SCROLL  "Refinement Copy Scroll"  → "Copy Scroll"
#   FIRE_MASTER   "FireMaster"   → "Fire Master"
#   REFINE_MASTER "RefineMaster" → "Refine Master"
#   ATACK_MASTER  "AttackMaster" → "Attack Master"   (kod yazımı KALIR)
# Oyuncu adı artık pack DTO'sundan (`itemsJson[i].name`) ve rozet adından
# bu sütunla okunur — eski satır kalırsa oyuncu eski adı görür.
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hiçbir kod `Item.name` ile EŞLEŞTİRME yapmaz; her arama `itemCode` üzerinden
#   (emsal `scripts/oge-adi-onar.sh` 2026-09-14 ölçümü). Ad yalnız gösterimdir.
# · YALNIZ bu 5 satırın YALNIZ `name` alanı; `where` kod + eski ad değil
#   (`NOT name = yeni`) → ikinci koşu 0 satır yazar (idempotent).
# · ÖNCE/SONRA ekrana basılır; bağlantı dizesi ASLA basılmaz.
# · prod: `.env` kopyalanmaz; tünel + dize bir DEĞİŞKENE (emsal oge-adi-onar.sh).
# · Deneme: `ESYA_DB_URL` verilirse (ad `_test` ile bitmeli) o DB kullanılır —
#   Blok 290 betiği kendi test DB'sinde böyle sınadı.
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
  echo "kullanım: [KURU=1] bash scripts/esya-adi-290-onar.sh dev|prod"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const r = await prisma.item.findMany({
    where: { itemCode: { in: ["REFINEMENT_BOOST_SCROLL", "REFINEMENT_COPY_SCROLL", "FIRE_MASTER", "REFINE_MASTER", "ATACK_MASTER", "APS_MASTER", "OMEGATSU_MASTER", "ULTIMATE_MASTER"] } },
    select: { itemCode: true, name: true },
    orderBy: { itemCode: "asc" },
  });
  for (const s of r) console.log(`${s.itemCode} = "${s.name}"`);
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" = "1" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız 5 kod · yalnız \`name\` alanı) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
const AD: Record<string, string> = {
  REFINEMENT_BOOST_SCROLL: "Boost Scroll",
  REFINEMENT_COPY_SCROLL: "Copy Scroll",
  FIRE_MASTER: "Fire Master",
  REFINE_MASTER: "Refine Master",
  ATACK_MASTER: "Attack Master",
};
(async () => {
  let toplam = 0;
  for (const [kod, ad] of Object.entries(AD)) {
    const r = await prisma.item.updateMany({ where: { itemCode: kod, NOT: { name: ad } }, data: { name: ad } });
    console.log(`${kod} → "${ad}" · güncellenen satır: ${r.count}`);
    toplam += r.count;
  }
  console.log("TOPLAM:", toplam, "(ikinci koşuda 0 beklenir)");
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
