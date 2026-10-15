#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# OKUYUCUSUZ EŞYA AÇIKLAMASI → LORE — KARAR 111 · Blok 329 · READER KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   KURU=1 bash scripts/lore-aciklama-329-onar.sh dev    # yerel dev DB: yalnız OKUR
#   bash scripts/lore-aciklama-329-onar.sh dev           # yerel dev DB: ÖNCE/SONRA okur, yazar
#   KURU=1 bash scripts/lore-aciklama-329-onar.sh prod   # üretim (ssh tüneli): yalnız OKUR
#   bash scripts/lore-aciklama-329-onar.sh prod          # üretim: ÖNCE/SONRA okur, yazar
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Motorda okuyucusu olmayan iki eşyanın açıklaması var olmayan etkiyi anlatıyordu
# (KARAR 111). `item.seed.json` seed'i açıklamayı senkronlar ama dev/prod satırı
# seed yeniden koşana kadar eskidir; `game/lfa` DTO + iOS kart bu sütunu basar:
#   MOMENTUM_LENS       "Every 10 manual combos grant a +1 APS bonus." (+ polish/migrate varyantları)
#                    →  "Sees the wave before it names itself."
#   CRITICAL_OVERDRIVE  "5% chance of a 10x critical hit." (+ varyantlar)
#                    →  "Past the red line lives a quieter mind."
#   TR (ContentTranslation ITEM · tr · description):
#   MOMENTUM_LENS       «Her 10 manuel kombo +1 APS bonusu kazandırır.» → «Dalgayı, adı konmadan görür.»
#   CRITICAL_OVERDRIVE  «%5 ihtimalle 10x kritik vuruş!»                → «Kırmızı çizginin ötesinde daha sakin bir akıl yaşar.»
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · YALNIZ bu iki eşyanın YALNIZ `description` alanı + TR satırlarının YALNIZ `value`
#   alanı (4 satır). Eşya, fiyat, düşüş, grant, `metadata` DOKUNULMAZ.
# · `NOT = yeni` → ikinci koşu 0 (idempotent). TR satırı yoksa YARATILIR (seed
#   `seedContentTranslations` de yaratırdı; eksik satır TR oyuncuya EN gösterir);
#   eşya yoksa atlanır.
# · ÖNCE/SONRA basılır; bağlantı dizesi ASLA basılmaz. `ESYA_DB_URL` (_test) ile
#   `tests/seed/lore-aciklama-329-onar.test.ts` kendi izole DB'sinde sınar.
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
  echo "kullanım: [KURU=1] bash scripts/lore-aciklama-329-onar.sh dev|prod"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

export YENI_MOMENTUM_LENS="Sees the wave before it names itself."
export YENI_CRITICAL_OVERDRIVE="Past the red line lives a quieter mind."
export YENI_TR_MOMENTUM_LENS="Dalgayı, adı konmadan görür."
export YENI_TR_CRITICAL_OVERDRIVE="Kırmızı çizginin ötesinde daha sakin bir akıl yaşar."

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const r = await prisma.item.findMany({
    where: { itemCode: { in: ["MOMENTUM_LENS", "CRITICAL_OVERDRIVE"] } },
    select: { id: true, itemCode: true, description: true },
    orderBy: { itemCode: "asc" },
  });
  for (const s of r) console.log(`${s.itemCode} = "${s.description}"`);
  const tr = await prisma.contentTranslation.findMany({
    where: { entityType: "ITEM", locale: "tr", field: "description", entityId: { in: r.map(s => s.id) } },
    select: { entityId: true, value: true },
  });
  for (const t of tr) console.log(`TR ${r.find(s => s.id === t.entityId)?.itemCode} = "${t.value}"`);
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" = "1" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız iki eşyanın \`description\` alanı + TR \`value\`; TR satırı yoksa yaratılır) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  let toplam = 0;
  for (const kod of ["MOMENTUM_LENS", "CRITICAL_OVERDRIVE"]) {
    const yeni = process.env[`YENI_${kod}`] as string;
    const r = await prisma.item.updateMany({ where: { itemCode: kod, NOT: { description: yeni } }, data: { description: yeni } });
    console.log(`${kod} → lore · güncellenen satır: ${r.count}`);
    toplam += r.count;
    const yeniTr = process.env[`YENI_TR_${kod}`] as string;
    const item = await prisma.item.findUnique({ where: { itemCode: kod }, select: { id: true } });
    if (!item) { console.log(`TR ${kod} → eşya yok, atlandı`); continue; }
    const anahtar = { entityType: "ITEM", entityId: item.id, locale: "tr", field: "description" };
    const var_ = await prisma.contentTranslation.findFirst({ where: anahtar, select: { value: true } });
    if (!var_) {
      await prisma.contentTranslation.create({ data: { ...anahtar, value: yeniTr } });
      console.log(`TR ${kod} → satır yoktu, yaratıldı: 1`);
      toplam += 1;
    } else if (var_.value !== yeniTr) {
      const u = await prisma.contentTranslation.updateMany({ where: { ...anahtar, NOT: { value: yeniTr } }, data: { value: yeniTr } });
      console.log(`TR ${kod} → yeni çeviri · güncellenen satır: ${u.count}`);
      toplam += u.count;
    } else {
      console.log(`TR ${kod} → aynı, yazılmadı: 0`);
    }
  }
  console.log("TOPLAM:", toplam, "(ikinci koşuda 0 beklenir)");
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
