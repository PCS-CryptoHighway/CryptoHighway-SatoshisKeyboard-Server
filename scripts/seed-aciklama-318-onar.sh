#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# EŞYA AÇIKLAMASI ONARIMI — onay 37 §I b + onay 38 D-2 + KARAR 109 · Blok 318 · READER KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   KURU=1 bash scripts/seed-aciklama-318-onar.sh dev    # yerel dev DB: yalnız OKUR
#   bash scripts/seed-aciklama-318-onar.sh dev           # yerel dev DB: ÖNCE/SONRA okur, yazar
#   KURU=1 bash scripts/seed-aciklama-318-onar.sh prod   # üretim (ssh tüneli): yalnız OKUR
#   bash scripts/seed-aciklama-318-onar.sh prod          # üretim: ÖNCE/SONRA okur, yazar
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Seed açıklamaları Blok 318'de motorun cümlesine çekildi ("damage"/"Limit" 0).
# Var olan DB satırı master seed'le DEĞİŞMEZ (`start.ts` master upsert'ü
# `update: {}`); `game/lfa` DTO ve künye ucu `description` + TR çeviriyi
# RN Classic kartına taşır (onay 35 D-4 kalıbı):
#   APS_MASTER       "Amplifies damage based on your current APS. Limit equals item level."
#                 →  "Each APS adds +100% to a strike's combo. The APS ceiling equals item level."
#   OMEGATSU_MASTER  "Multiplies damage during Omegatsu boss phase. Level determines multiplier."
#                 →  "Inside Omegatsu the chain multiplies by item level, minimum 1x."
#   ATACK_MASTER     "Amplifies all combo damage by its enhancement level."
#                 →  "Every strike carries +1 combo per item level."
#   PRISM_REFRACTOR  "Increases laser efficiency by 1.5x." / "Boosts laser efficiency by x1.5."
#                 →  "Omegatsu phase base rises from 10x by +1x per item level."
#   TR (ContentTranslation ITEM · tr · description, YALNIZ var olan satır):
#   ATACK_MASTER     «Tüm kombo hasarını geliştirme seviyesi kadar yükseltir.»
#                 →  «Her vuruş eşya seviyesi başına +1 kombo taşır.»
#   PRISM_REFRACTOR  «Laser verimliliğini 1,5x artırır.»
#                 →  «Omegatsu faz tabanı 10x'ten eşya seviyesi başına +1x yükselir.»
#   TR (orkestra eki 3 — bu üçünün satırı HİÇ yoktu, TR oyuncu EN görüyordu; satır YOKSA YARATILIR):
#   APS_MASTER       «Her APS vuruşun kombosuna +%100 ekler. APS tavanı eşya seviyesine eşittir.»
#   OMEGATSU_MASTER  «Omegatsu içinde zincir eşya seviyesi kadar katlanır, en az 1x.»
#   FIRE_MASTER      «Her 10 APS bir fire yığını ekler. Her fire yığını 0,1 sn'de bir +1 kombo ekler. Ömür 100 sn.»
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hiçbir kod `Item.description` ya da çeviri değeriyle eşleştirme yapmaz; yalnız gösterimdir.
# · YALNIZ bu dört eşyanın YALNIZ `description` alanı + beş TR çeviri satırının
#   YALNIZ `value` alanı; `where` kod + `NOT = yeni` → ikinci koşu 0 satır yazar (idempotent).
#   ATACK/PRISM TR satırı yoksa YARATILMAZ (seed `seedContentTranslations` yaratır; o
#   eşyanın TR'si bilerek silinmiş olabilir). APS/OMEGATSU/FIRE TR satırı hiçbir ortamda
#   yoktu (Blok 318'de doğdu) → YOKSA YARATILIR, varsa yalnız farklıysa güncellenir;
#   eşya yoksa atlanır. Yaratma da idempotent: ikinci koşuda satır var + değer aynı → 0.
# · ÖNCE/SONRA ekrana basılır; bağlantı dizesi ASLA basılmaz.
# · prod: `.env` kopyalanmaz; tünel + dize bir DEĞİŞKENE (emsal fire-aciklama-310-onar.sh).
# · Deneme: `ESYA_DB_URL` verilirse (ad `_test` ile bitmeli) o DB kullanılır —
#   `tests/seed/seed-aciklama-318-onar.test.ts` kendi izole test DB'sinde sınar.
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
  echo "kullanım: [KURU=1] bash scripts/seed-aciklama-318-onar.sh dev|prod"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

export YENI_APS_MASTER="Each APS adds +100% to a strike's combo. The APS ceiling equals item level."
export YENI_OMEGATSU_MASTER="Inside Omegatsu the chain multiplies by item level, minimum 1x."
export YENI_ATACK_MASTER="Every strike carries +1 combo per item level."
export YENI_PRISM_REFRACTOR="Omegatsu phase base rises from 10x by +1x per item level."
export YENI_TR_ATACK_MASTER="Her vuruş eşya seviyesi başına +1 kombo taşır."
export YENI_TR_PRISM_REFRACTOR="Omegatsu faz tabanı 10x'ten eşya seviyesi başına +1x yükselir."
export YENI_TR_APS_MASTER="Her APS vuruşun kombosuna +%100 ekler. APS tavanı eşya seviyesine eşittir."
export YENI_TR_OMEGATSU_MASTER="Omegatsu içinde zincir eşya seviyesi kadar katlanır, en az 1x."
export YENI_TR_FIRE_MASTER="Her 10 APS bir fire yığını ekler. Her fire yığını 0,1 sn'de bir +1 kombo ekler. Ömür 100 sn."

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const kodlar = ["APS_MASTER", "OMEGATSU_MASTER", "ATACK_MASTER", "PRISM_REFRACTOR", "FIRE_MASTER"];
  const r = await prisma.item.findMany({
    where: { itemCode: { in: kodlar } },
    select: { id: true, itemCode: true, description: true },
    orderBy: { itemCode: "asc" },
  });
  for (const s of r) if (s.itemCode !== "FIRE_MASTER") console.log(`${s.itemCode} = "${s.description}"`);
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

echo "── YAZ (yalnız dört eşyanın \`description\` alanı + beş TR çeviri satırının \`value\` alanı; üç TR satırı yoksa yaratılır) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  let toplam = 0;
  for (const kod of ["APS_MASTER", "OMEGATSU_MASTER", "ATACK_MASTER", "PRISM_REFRACTOR"]) {
    const yeni = process.env[`YENI_${kod}`] as string;
    const r = await prisma.item.updateMany({ where: { itemCode: kod, NOT: { description: yeni } }, data: { description: yeni } });
    console.log(`${kod} → yeni açıklama · güncellenen satır: ${r.count}`);
    toplam += r.count;
  }
  for (const kod of ["ATACK_MASTER", "PRISM_REFRACTOR"]) {
    const yeni = process.env[`YENI_TR_${kod}`] as string;
    const item = await prisma.item.findUnique({ where: { itemCode: kod }, select: { id: true } });
    if (!item) { console.log(`TR ${kod} → eşya yok, atlandı`); continue; }
    const r = await prisma.contentTranslation.updateMany({
      where: { entityType: "ITEM", entityId: item.id, locale: "tr", field: "description", NOT: { value: yeni } },
      data: { value: yeni },
    });
    console.log(`TR ${kod} → yeni çeviri · güncellenen satır: ${r.count}`);
    toplam += r.count;
  }
  for (const kod of ["APS_MASTER", "OMEGATSU_MASTER", "FIRE_MASTER"]) {
    const yeni = process.env[`YENI_TR_${kod}`] as string;
    const item = await prisma.item.findUnique({ where: { itemCode: kod }, select: { id: true } });
    if (!item) { console.log(`TR ${kod} → eşya yok, atlandı`); continue; }
    const anahtar = { entityType: "ITEM", entityId: item.id, locale: "tr", field: "description" };
    const var_ = await prisma.contentTranslation.findFirst({ where: anahtar, select: { value: true } });
    if (!var_) {
      await prisma.contentTranslation.create({ data: { ...anahtar, value: yeni } });
      console.log(`TR ${kod} → satır yoktu, yaratıldı: 1`);
      toplam += 1;
    } else if (var_.value !== yeni) {
      const r = await prisma.contentTranslation.updateMany({ where: { ...anahtar, NOT: { value: yeni } }, data: { value: yeni } });
      console.log(`TR ${kod} → yeni çeviri · güncellenen satır: ${r.count}`);
      toplam += r.count;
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
