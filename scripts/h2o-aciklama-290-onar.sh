#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# H2O AÇIKLAMASI ONARIMI — Onay 290 (3a) · plan § 0.3 «Canlı dil» · ORKESTRA KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/h2o-aciklama-290-onar.sh dev           # yerel dev DB: yalnız OKUR (varsayılan KURU=1)
#   KURU=0 bash scripts/h2o-aciklama-290-onar.sh dev    # yerel dev DB: ÖNCE/SONRA okur, YAZAR
#   bash scripts/h2o-aciklama-290-onar.sh prod          # üretim (ssh tüneli): yalnız OKUR
#   KURU=0 bash scripts/h2o-aciklama-290-onar.sh prod   # üretim: ÖNCE/SONRA okur, YAZAR
#
#   Kalıp `scroll-aciklama-288-onar.sh` (varsayılan KURU=1, `where = ESKİ`); tek fark:
#   yalnız EN satırı — TR çeviri satırı zaten doğru, yalnız OKUNUR.
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Prototipin «Play / Craft» mod adı her yerde «Fun / Ranked» (plan § 0.3). H2O'nun EN
# açıklaması seed'de `cb196f5e` (2026-10-06) ile düzeldi; var olan DB satırı seed'le
# DEĞİŞMEZ (`src/seed/sk-items.seed.ts` upsert'ü `update: {}`). iOS Keyboard › INVENTORY
# › H2O satırı bu sütunu EN oyuncuya taşıyor (TR oyuncu çeviri satırını görüyor):
#   H2O  "In-game currency for packs and Craft batteries. Stored in hundredths."   (93d7b6ca487c · 69/69)
#     →  "In-game currency for packs and Ranked batteries. Stored in hundredths."  (8cc84b20d2ae · 70/70)
#   TR (ContentTranslation ITEM · tr · description) DEĞİŞMEZ, yalnız ÖNCE/SONRA'da okunur:
#        «Paketler ve Ranked bataryaları için oyun içi para birimi. Yüzde birlik birimlerle tutulur.»
#   Baytlar `src/seed/sk-items.seed.ts:45` · `src/seed/content-translation.seed.ts:55` ve
#   `DENETIM-TR-ONAY-290.md` «Kesin baytlar» (3a) ile aynı.
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hiçbir kod `Item.description` ile eşleştirme yapmaz; açıklama yalnız gösterimdir.
# · YALNIZ `H2O` satırının YALNIZ `description` alanı; `where` itemCode + `description = ESKİ`
#   → değer başka bir şeyse (elle düzeltilmiş) DOKUNULMAZ; ikinci koşu 0 satır yazar.
# · TR çeviri satırına YAZILMAZ (yalnız okunur).
# · Varsayılan KURU=1: bayraksız koşu yalnız ÖNCE'yi basar, hiçbir şey yazmaz.
# · ÖNCE/SONRA ekrana basılır; bağlantı dizesi ASLA basılmaz.
# · prod: `.env` kopyalanmaz; tünel + dize bir DEĞİŞKENE (emsal scroll-aciklama-288-onar.sh).
# · Deneme: `ESYA_DB_URL` verilirse (ad `_test` ile bitmeli) o DB kullanılır —
#   `tests/seed/h2o-aciklama-290-onar.test.ts` kendi izole test DB'sinde sınar.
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
  echo "kullanım: [KURU=0] bash scripts/h2o-aciklama-290-onar.sh dev|prod   (varsayılan KURU=1: yalnız okur)"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

export ESKI_H2O="In-game currency for packs and Craft batteries. Stored in hundredths."
export YENI_H2O="In-game currency for packs and Ranked batteries. Stored in hundredths."

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const s = await prisma.item.findUnique({ where: { itemCode: "H2O" }, select: { id: true, description: true } });
  if (!s) { console.log("H2O = (satır yok)"); await prisma.$disconnect(); return; }
  console.log(`H2O = "${s.description}"`);
  const t = await prisma.contentTranslation.findFirst({
    where: { entityType: "ITEM", entityId: s.id, locale: "tr", field: "description" },
    select: { value: true },
  });
  console.log(t ? `TR H2O = "${t.value}" (dokunulmaz)` : "TR H2O = (satır yok) (dokunulmaz)");
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" != "0" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI (yazmak için açık KURU=0) ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız H2O · yalnız EN \`description\` alanı · yalnız değer ESKİ ise; TR satırına yazılmaz) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  const e = process.env as Record<string, string>;
  const r = await prisma.item.updateMany({
    where: { itemCode: "H2O", description: e.ESKI_H2O },
    data: { description: e.YENI_H2O },
  });
  console.log(`H2O → yeni açıklama · güncellenen satır: ${r.count}`);
  console.log("TOPLAM:", r.count, "(ikinci koşuda 0 beklenir)");
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
