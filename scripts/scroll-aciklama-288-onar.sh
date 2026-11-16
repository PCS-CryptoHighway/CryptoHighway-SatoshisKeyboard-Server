#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# SCROLL AÇIKLAMASI ONARIMI — Onay 288 G15 · KARAR 120 (a) · READER KOŞAR
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/scroll-aciklama-288-onar.sh dev           # yerel dev DB: yalnız OKUR (varsayılan KURU=1)
#   KURU=0 bash scripts/scroll-aciklama-288-onar.sh dev    # yerel dev DB: ÖNCE/SONRA okur, YAZAR
#   bash scripts/scroll-aciklama-288-onar.sh prod          # üretim (ssh tüneli): yalnız OKUR
#   KURU=0 bash scripts/scroll-aciklama-288-onar.sh prod   # üretim: ÖNCE/SONRA okur, YAZAR
#
#   Kalıp `seed-aciklama-318-onar.sh` (+ `reforge-aciklama-494-onar.sh` `where = ESKİ`); tek fark:
#   varsayılan KURU=1 — yazma yalnız açık `KURU=0` bayrağıyla.
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Boost Scroll ve Copy Scroll tek eşya, iki motorda iki kuralla çalışır (teçhizat
# `refinement.service.ts` · klavye + Quantum Reforge Master `sk-klavye` / `sk-forge`).
# Eski EN açıklamalar ikisinde de yanlıştı («Use up to 5 per try» klavyede 1;
# «Required for Paragon levels» teçhizatta Paragon geçişi Copy Scroll kabul etmez).
# Onay 288 G15 KARAR 120 (a)'nın onaylı iki motorlu cümlesini aldı (EN + TR).
# Var olan DB satırı master seed'le DEĞİŞMEZ (`start.ts` master upsert'ü
# `update: {}`) → betiksiz DB'de EN de TR de inmez.
#   REFINEMENT_BOOST_SCROLL  "Increases the success chance of your next refinement attempt. Use up to 5 per try."
#                         →  "Boost Scrolls: +5% success chance each on equipment (max +25%); on keyboards
#                             and Quantum Reforge Masters one Boost Scroll makes it 100%."
#   REFINEMENT_COPY_SCROLL   "A special scroll that acts as a duplicate of the item you are refining. Required for Paragon levels."
#                         →  "Copy Scrolls replace the sacrifice item: on keyboards and Quantum Reforge Masters
#                             at every step; on equipment only on Standard, up to +9 — the Paragon step and
#                             above need a real sacrifice."
#   TR (ContentTranslation ITEM · tr · description; bu iki eşyanın satırı HİÇ yoktu, TR oyuncu EN
#   görüyordu → satır YOKSA YARATILIR):
#   REFINEMENT_BOOST_SCROLL  «Boost Scroll: teçhizatta her biri +%5 başarı şansı (en çok +%25); klavyede ve
#                             Quantum Reforge Master'ında tek Boost Scroll şansı %100 yapar.»
#   REFINEMENT_COPY_SCROLL   «Copy Scroll feda eşyasının yerine geçer: klavyede ve Quantum Reforge Master'ında
#                             her adımda; teçhizatta yalnız Standard'da +9'a kadar — Paragon geçişi ve üstü
#                             gerçek feda ister.»
#   Baytlar `src/seed/master-items.seed.ts` · `src/seed/start.ts` · `src/seed/content-translation.seed.ts`
#   ile aynı (sha256[:12] EN 975743ca5e7a · d6130e55271c · TR 9291bcd47af3 · 2df2207f5c6d;
#   `tests/sk/onay-288-soz.test.ts` iki kaynağı da çiviler).
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# · Hiçbir kod `Item.description` ya da çeviri değeriyle eşleştirme yapmaz; yalnız gösterimdir.
# · EN: YALNIZ bu iki eşyanın YALNIZ `description` alanı; `where` itemCode + `description = ESKİ`
#   → değer başka bir şeyse (elle düzeltilmiş) DOKUNULMAZ; ikinci koşu 0 satır yazar.
# · TR: satır YOKSA yaratılır; varsa ve aynıysa 0; varsa ve FARKLIYSA DOKUNULMAZ ve ekrana
#   yazılır (bilinen eski TR bayt yok — elle yazılmış satır ezilmez). Eşya yoksa atlanır.
# · Varsayılan KURU=1: bayraksız koşu yalnız ÖNCE'yi basar, hiçbir şey yazmaz.
# · ÖNCE/SONRA ekrana basılır; bağlantı dizesi ASLA basılmaz.
# · prod: `.env` kopyalanmaz; tünel + dize bir DEĞİŞKENE (emsal seed-aciklama-318-onar.sh).
# · Deneme: `ESYA_DB_URL` verilirse (ad `_test` ile bitmeli) o DB kullanılır —
#   `tests/seed/scroll-aciklama-288-onar.test.ts` kendi izole test DB'sinde sınar.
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
  echo "kullanım: [KURU=0] bash scripts/scroll-aciklama-288-onar.sh dev|prod   (varsayılan KURU=1: yalnız okur)"; exit 2
fi
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

export ESKI_REFINEMENT_BOOST_SCROLL="Increases the success chance of your next refinement attempt. Use up to 5 per try."
export ESKI_REFINEMENT_COPY_SCROLL="A special scroll that acts as a duplicate of the item you are refining. Required for Paragon levels."
export YENI_REFINEMENT_BOOST_SCROLL="Boost Scrolls: +5% success chance each on equipment (max +25%); on keyboards and Quantum Reforge Masters one Boost Scroll makes it 100%."
export YENI_REFINEMENT_COPY_SCROLL="Copy Scrolls replace the sacrifice item: on keyboards and Quantum Reforge Masters at every step; on equipment only on Standard, up to +9 — the Paragon step and above need a real sacrifice."
export YENI_TR_REFINEMENT_BOOST_SCROLL="Boost Scroll: teçhizatta her biri +%5 başarı şansı (en çok +%25); klavyede ve Quantum Reforge Master'ında tek Boost Scroll şansı %100 yapar."
export YENI_TR_REFINEMENT_COPY_SCROLL="Copy Scroll feda eşyasının yerine geçer: klavyede ve Quantum Reforge Master'ında her adımda; teçhizatta yalnız Standard'da +9'a kadar — Paragon geçişi ve üstü gerçek feda ister."

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const kodlar = ["REFINEMENT_BOOST_SCROLL", "REFINEMENT_COPY_SCROLL"];
  const r = await prisma.item.findMany({
    where: { itemCode: { in: kodlar } },
    select: { id: true, itemCode: true, description: true },
    orderBy: { itemCode: "asc" },
  });
  for (const kod of kodlar) {
    const s = r.find((x) => x.itemCode === kod);
    console.log(s ? `${kod} = "${s.description}"` : `${kod} = (satır yok)`);
  }
  const tr = await prisma.contentTranslation.findMany({
    where: { entityType: "ITEM", locale: "tr", field: "description", entityId: { in: r.map((s) => s.id) } },
    select: { entityId: true, value: true },
  });
  for (const s of r) {
    const t = tr.find((x) => x.entityId === s.id);
    console.log(t ? `TR ${s.itemCode} = "${t.value}"` : `TR ${s.itemCode} = (satır yok)`);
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

echo "── YAZ (yalnız iki scroll'un \`description\` alanı, yalnız değer ESKİ ise; TR satırı yoksa yaratılır) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  const e = process.env as Record<string, string>;
  let toplam = 0;
  for (const kod of ["REFINEMENT_BOOST_SCROLL", "REFINEMENT_COPY_SCROLL"]) {
    const r = await prisma.item.updateMany({
      where: { itemCode: kod, description: e[`ESKI_${kod}`] },
      data: { description: e[`YENI_${kod}`] },
    });
    console.log(`${kod} → yeni açıklama · güncellenen satır: ${r.count}`);
    toplam += r.count;
  }
  for (const kod of ["REFINEMENT_BOOST_SCROLL", "REFINEMENT_COPY_SCROLL"]) {
    const yeni = e[`YENI_TR_${kod}`];
    const item = await prisma.item.findUnique({ where: { itemCode: kod }, select: { id: true } });
    if (!item) { console.log(`TR ${kod} → eşya yok, atlandı`); continue; }
    const anahtar = { entityType: "ITEM", entityId: item.id, locale: "tr", field: "description" };
    const var_ = await prisma.contentTranslation.findFirst({ where: anahtar, select: { value: true } });
    if (!var_) {
      await prisma.contentTranslation.create({ data: { ...anahtar, value: yeni } });
      console.log(`TR ${kod} → satır yoktu, yaratıldı: 1`);
      toplam += 1;
    } else if (var_.value === yeni) {
      console.log(`TR ${kod} → aynı, yazılmadı: 0`);
    } else {
      console.log(`TR ${kod} → başka değer var, DOKUNULMADI: 0`);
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
