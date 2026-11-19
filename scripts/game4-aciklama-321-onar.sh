#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# GAME-4 (MARKET) EN AÇIKLAMASI ONARIMI — sk-orkestra#321 · plan § 0.3 «Canlı dil» · KARAR 52 · ORKESTRA KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/game4-aciklama-321-onar.sh dev           # yerel dev DB: yalnız OKUR (varsayılan KURU=1)
#   KURU=0 bash scripts/game4-aciklama-321-onar.sh dev    # yerel dev DB: ÖNCE/SONRA okur, YAZAR
#   bash scripts/game4-aciklama-321-onar.sh prod          # üretim (ssh tüneli): yalnız OKUR
#   KURU=0 bash scripts/game4-aciklama-321-onar.sh prod   # üretim: ÖNCE/SONRA okur, YAZAR (Reader)
#
#   Kalıp `h2o-aciklama-290-onar.sh` (varsayılan KURU=1, `where = ESKİ`).
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Seed kaynağı a2131041 (2026-10-06) ile düzeldi (`src/seed/game.seed.json:32`):
#   "Simulated market. Real discipline."  →  "Live Data · Virtual Money · Real Discipline"
# DB satırı seed yeniden koşmadıkça DEĞİŞMEZ. EN yol ham `Game.description`
# sütununu oyuncuya taşır (`game.service.ts`); TR `ContentTranslation GAME tr
# description` ile giydirilir ve zaten doğru → yalnız OKUNUR.
# Ölçüm (2026-11-19, dev, salt SELECT): game-4 | MARKET | crypto | "Simulated market. Real discipline."
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hedef: (id='game-4' OR gameCode='MARKET' OR slug='crypto') VE description = ESKİ
#   → değer başka bir şeyse (elle düzeltilmiş) DOKUNULMAZ; ikinci koşu 0 satır yazar.
# · YALNIZ `description`; TR çeviri satırına YAZILMAZ.
# · Varsayılan KURU=1: bayraksız koşu yalnız ÖNCE'yi basar.
# · ÖNCE/SONRA: id, gameCode, slug, description; bağlantı dizesi ASLA basılmaz.
# · Deneme: `ESYA_DB_URL` (ad `_test` ile bitmeli) → `tests/seed/game4-aciklama-321-onar.test.ts`.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HEDEF="${1:-}"
KURU="${KURU:-1}"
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
  echo "kullanım: [KURU=0] bash scripts/game4-aciklama-321-onar.sh dev|prod   (varsayılan KURU=1: yalnız okur)"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

export ESKI_GAME4="Simulated market. Real discipline."
export YENI_GAME4="Live Data · Virtual Money · Real Discipline"

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const satirlar = await prisma.game.findMany({
    where: { OR: [{ id: "game-4" }, { gameCode: "MARKET" }, { slug: "crypto" }] },
    select: { id: true, gameCode: true, slug: true, description: true },
  });
  if (!satirlar.length) console.log("game-4 = (satır yok)");
  for (const s of satirlar) {
    console.log(`GAME ${s.id} | ${s.gameCode} | ${s.slug} | "${s.description}"`);
    const t = await prisma.contentTranslation.findFirst({
      where: { entityType: "GAME", entityId: s.id, locale: "tr", field: "description" },
      select: { value: true },
    });
    console.log(t ? `TR ${s.id} = "${t.value}" (dokunulmaz)` : `TR ${s.id} = (satır yok) (dokunulmaz)`);
  }
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" != "0" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI (yazmak için açık KURU=0) ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız game-4/MARKET/crypto · yalnız EN \`description\` · yalnız değer ESKİ ise; TR satırına yazılmaz) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  const e = process.env as Record<string, string>;
  const r = await prisma.game.updateMany({
    where: { OR: [{ id: "game-4" }, { gameCode: "MARKET" }, { slug: "crypto" }], description: e.ESKI_GAME4 },
    data: { description: e.YENI_GAME4 },
  });
  console.log(`game-4 → yeni açıklama · güncellenen satır: ${r.count}`);
  console.log("TOPLAM:", r.count, "(ikinci koşuda 0 beklenir)");
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
