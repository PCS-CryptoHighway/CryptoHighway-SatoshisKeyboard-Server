#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# KEYBOARD AÇIKLAMASI ONARIMI — onay 47 D-8 + KARAR 103 a · 109 · 111 · Blok 346 · READER KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   KURU=1 bash scripts/keyboard-aciklama-346-onar.sh dev    # yerel dev DB: yalnız OKUR
#   bash scripts/keyboard-aciklama-346-onar.sh dev           # yerel dev DB: ÖNCE/SONRA okur, yazar
#   KURU=1 bash scripts/keyboard-aciklama-346-onar.sh prod   # üretim (ssh tüneli): yalnız OKUR
#   bash scripts/keyboard-aciklama-346-onar.sh prod          # üretim: ÖNCE/SONRA okur, yazar
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# KEYBOARD seed açıklaması motoru söylemiyordu (Blok 346 ölçümü):
#   motor  `deployment.service.ts` `resolveKeyboardMultiplier`: leverage = min(level, 11010) + 1 → tavan 11011x;
#          kademe tabanları `refinement.service.ts`: Standard 0 · Paragon 10 · Ancient 1010 · Primal Ancient 11010.
#   KEYBOARD  "Equip in slot 3 to unlock trading. Enhancement level determines your leverage multiplier:
#              +0 = 1x, +1 = 2x, ..., +999 = 1000x."
#          →  "Equip in slot 3 to unlock trading. Each enhancement level adds 1x leverage: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1,011x, Primal Ancient = 11,011x (the ceiling)."
#   TR (ContentTranslation ITEM · tr · description):
#             «Trade'i açmak için 3. yuvaya kuşan. … +999 = 1000x.» (dev DB'de 241 öncesi bayt) ya da
#             «İşlem yapmak için 3. yuvaya kuşan. … +999 = 1000x.» (241 eki 3 seed'i upsert edildiyse)
#          →  «İşlem yapmak için 3. yuvaya kuşan. Her geliştirme seviyesi kaldıraca 1x ekler: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1.011x, Primal Ancient = 11.011x (tavan).»
#   346 eki: KEYBOARD `metadata.maxLevel` 999 → 11010 (= `MAX_KEYBOARD_LEVEL`; okuyan kod 0, yalan veri kalmaz —
#             KARAR 109). Öteki metadata anahtarları (slot · color · type) aynen kalır.
# Var olan Item satırı yalnız tam seed koşusunda (`start.ts` item.seed.json senkronu) düzelir; bu
# betik yalnız bu iki alanı yazar, tam seed koşturmaz.
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hiçbir kod `Item.description` ya da çeviri değeriyle eşleştirme yapmaz; yalnız gösterimdir.
# · YALNIZ KEYBOARD'un YALNIZ `description` + `metadata.maxLevel` alanı + TR çeviri satırının YALNIZ `value` alanı;
#   `where` kod + `NOT = yeni` → ikinci koşu 0 satır yazar (idempotent). TR satırı yoksa yaratılır
#   (seed `seedContentTranslations` de yaratırdı; KEYBOARD TR'si her ortamda beklenir); eşya yoksa atlanır.
# · ÖNCE/SONRA ekrana basılır; bağlantı dizesi ASLA basılmaz.
# · prod: `.env` kopyalanmaz; tünel + dize bir DEĞİŞKENE (emsal `sk-server-seed-318` dalındaki seed-aciklama-318-onar.sh).
# · Deneme: `ESYA_DB_URL` verilirse (ad `_test` ile bitmeli) o DB kullanılır —
#   `tests/seed/keyboard-aciklama-346-onar.test.ts` kendi izole test DB'sinde sınar.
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
  echo "kullanım: [KURU=1] bash scripts/keyboard-aciklama-346-onar.sh dev|prod"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

export YENI_KEYBOARD="Equip in slot 3 to unlock trading. Each enhancement level adds 1x leverage: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1,011x, Primal Ancient = 11,011x (the ceiling)."
export YENI_KEYBOARD_MAXLEVEL="11010"
export YENI_TR_KEYBOARD="İşlem yapmak için 3. yuvaya kuşan. Her geliştirme seviyesi kaldıraca 1x ekler: Standard +0 = 1x, Paragon +0 = 11x, Ancient +0 = 1.011x, Primal Ancient = 11.011x (tavan)."

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const s = await prisma.item.findUnique({ where: { itemCode: "KEYBOARD" }, select: { id: true, description: true, metadata: true } });
  if (!s) { console.log("KEYBOARD = (eşya yok)"); await prisma.$disconnect(); return; }
  console.log(`KEYBOARD = "${s.description}"`);
  console.log(`KEYBOARD maxLevel = ${(s.metadata as { maxLevel?: unknown } | null)?.maxLevel ?? "(yok)"}`);
  const t = await prisma.contentTranslation.findFirst({
    where: { entityType: "ITEM", entityId: s.id, locale: "tr", field: "description" },
    select: { value: true },
  });
  console.log(t ? `TR KEYBOARD = "${t.value}"` : "TR KEYBOARD = (satır yok)");
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" = "1" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız KEYBOARD \`description\` + \`metadata.maxLevel\` + TR çeviri \`value\`; TR satırı yoksa yaratılır) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  let toplam = 0;
  const yeni = process.env.YENI_KEYBOARD as string;
  const yeniTr = process.env.YENI_TR_KEYBOARD as string;
  const item = await prisma.item.findUnique({ where: { itemCode: "KEYBOARD" }, select: { id: true } });
  if (!item) { console.log("KEYBOARD → eşya yok, atlandı"); console.log("TOPLAM:", 0); await prisma.$disconnect(); return; }
  const r = await prisma.item.updateMany({ where: { itemCode: "KEYBOARD", NOT: { description: yeni } }, data: { description: yeni } });
  console.log(`KEYBOARD → yeni açıklama · güncellenen satır: ${r.count}`);
  toplam += r.count;
  const tavan = Number(process.env.YENI_KEYBOARD_MAXLEVEL);
  const m = await prisma.item.findUnique({ where: { itemCode: "KEYBOARD" }, select: { metadata: true } });
  const meta = (m?.metadata && typeof m.metadata === "object" && !Array.isArray(m.metadata)) ? (m.metadata as Record<string, unknown>) : null;
  if (meta && meta.maxLevel !== tavan) {
    await prisma.item.update({ where: { itemCode: "KEYBOARD" }, data: { metadata: { ...meta, maxLevel: tavan } } });
    console.log(`KEYBOARD maxLevel → ${tavan} · güncellenen satır: 1`);
    toplam += 1;
  } else {
    console.log(meta ? "KEYBOARD maxLevel → aynı, yazılmadı: 0" : "KEYBOARD metadata yok/nesne değil → atlandı: 0");
  }
  const anahtar = { entityType: "ITEM", entityId: item.id, locale: "tr", field: "description" };
  const var_ = await prisma.contentTranslation.findFirst({ where: anahtar, select: { value: true } });
  if (!var_) {
    await prisma.contentTranslation.create({ data: { ...anahtar, value: yeniTr } });
    console.log("TR KEYBOARD → satır yoktu, yaratıldı: 1");
    toplam += 1;
  } else if (var_.value !== yeniTr) {
    const t = await prisma.contentTranslation.updateMany({ where: { ...anahtar, NOT: { value: yeniTr } }, data: { value: yeniTr } });
    console.log(`TR KEYBOARD → yeni çeviri · güncellenen satır: ${t.count}`);
    toplam += t.count;
  } else {
    console.log("TR KEYBOARD → aynı, yazılmadı: 0");
  }
  console.log("TOPLAM:", toplam, "(ikinci koşuda 0 beklenir)");
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
