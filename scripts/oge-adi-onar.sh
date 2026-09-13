#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# ÖĞE ADI ONARIMI — PROD (2026-09-14, Reader ONAYLI)
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/oge-adi-onar.sh            # ÖNCE/SONRA okur, yazar
#   KURU=1 bash scripts/oge-adi-onar.sh     # yalnız OKUR, yazmaz
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# Sıralama tahtası simülatörde açıldı (`karne/probe/leaderboard.png`).
# "WHAT YOU WIN" bloğunun BİRİNCİLİK satırı şunu yazıyordu:
#
#     1    APSMaster
#
# Oyuncunun uğruna yarıştığı ödül, ham bir veritabanı kodu gibi okunuyor.
# Ölçüm (8 tohum adı): altısı insan biçiminde — "Attack Master" ·
# "Ultimate Master" · "Laser Focus Again" · "Gold" · "Refinement Boost
# Scroll" · "Refinement Copy Scroll". İkisi bitişik: **APSMaster** ve
# **OmegatsuMaster** — üstelik "Attack Master"/"Ultimate Master" ile AYNI
# aileden, aynı "<X> Master" kalıbından. Yani icat edilen bir ad yok, yalnız
# eksik bir boşluk var.
#
# ═══ NİYE GÜVENLİ ══════════════════════════════════════════════════════════
# 🔴 ÖLÇÜLDÜ: hiçbir kod `Item.name` ile EŞLEŞTİRME yapmıyor. Her arama
#    `itemCode` üzerinden (`APS_MASTER` · `OMEGATSU_MASTER`); ad yalnız
#    GÖSTERİMDİR. Bu yüzden değişim hiçbir mekaniği, hiçbir ödül yolunu,
#    hiçbir envanter eşleşmesini kıramaz.
#    Kanıt: `grep -rn "'APSMaster'" src/` → yalnız tohum + göç betiği;
#           `name ===` ile eşleşme → 0 (yalnız Prisma meta alanları).
#
# ═══ NİYE TOHUM KULLANILMIYOR ══════════════════════════════════════════════
# 🔴 `src/seed/start.ts`in ÖĞE için dar bir komutu YOK; argümansız koşmak
#    `seedUsers` · `seedUserItems` · `seedStoreItems` DAHİL her şeyi koşar ve
#    PROD'A TOHUM KULLANICISI YAZAR. Bu, onaylanan işin çok ötesidir.
#    ⇒ Bu betik YALNIZ iki satırın `name` alanına dokunur. Başka hiçbir alan,
#      başka hiçbir satır.
#
# ═══ GÜVENLİK ══════════════════════════════════════════════════════════════
# · `.env` HİÇBİR YERE KOPYALANMAZ; bağlantı dizesi ssh ile bir DEĞİŞKENE
#   okunur ve ASLA basılmaz (yalnız uzunluğu doğrulanır).
# · Sunucuda `tsc`/`tsx` KOŞMAZ (911MB kutu, OOM geçmişi): tünel açılır,
#   komut MAC'te koşar. Emsal: `scripts/kampanya-metni-onar.sh`.
# · ÖNCE/SONRA okunur ve EKRANA BASILIR: değişmeyen bir "onarım" bir iddiadır.
# · `updateMany` + `where: { itemCode: { in: [...] } }` — tek satır bile
#   fazladan güncellenemez; dönen sayı EKRANA BASILIR ve 2 DEĞİLSE uyarır.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${OGE_TUNEL_PORT:-15436}"
PEM="${PERF_PEM:-$HOME/.ssh/cryptohighway-server.pem}"
SUNUCU="${PERF_SUNUCU:-ubuntu@api.cryptohighway.app}"
KURU="${KURU:-0}"
cd "$KOK" || exit 1

TUNEL=""
kapat() { [ -n "$TUNEL" ] && kill "$TUNEL" 2>/dev/null; }
trap kapat EXIT

[ -f "$PEM" ] || { echo "🔴 ONARILAMADI: anahtar yok ($PEM)"; exit 1; }

ssh -o BatchMode=yes -o ExitOnForwardFailure=yes -N \
    -L "${PORT}:localhost:5432" -i "$PEM" "$SUNUCU" 2>/dev/null &
TUNEL=$!
for _ in $(seq 1 12); do
  nc -z 127.0.0.1 "$PORT" 2>/dev/null && break
  perl -e 'select undef,undef,undef,0.6'
done
nc -z 127.0.0.1 "$PORT" 2>/dev/null || {
  echo "🔴 ONARILAMADI: tünel açılmadı. Bu 'ad düzeldi' DEĞİLDİR."
  exit 1
}
echo "tünel açık (127.0.0.1:${PORT})"

URL="$(ssh -o BatchMode=yes -i "$PEM" "$SUNUCU" \
      'grep -m1 "^DATABASE_URL=" ~/CryptoHighwayServer/.env | cut -d= -f2-' 2>/dev/null)"
[ -z "$URL" ] && { echo "🔴 ONARILAMADI: bağlantı dizesi okunamadı"; exit 1; }
echo "bağlantı dizesi alındı (uzunluk ${#URL}, değer BASILMAZ)"

URL="$(DB_URL="$URL" PORT="$PORT" python3 -c '
import os, re, sys
u = os.environ["DB_URL"].strip().strip("\"'"'"'")
sys.stdout.write(re.sub(r"^(.*)@[^@/]+/", r"\1@127.0.0.1:" + os.environ["PORT"] + "/", u))
')"

OKU='
import prisma from "./src/core/config/db";
(async () => {
  const r = await prisma.item.findMany({
    where: { itemCode: { in: ["APS_MASTER", "OMEGATSU_MASTER"] } },
    select: { itemCode: true, name: true },
    orderBy: { itemCode: "asc" },
  });
  console.log(JSON.stringify(r, null, 2));
  await prisma.$disconnect();
})();'

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

if [ "$KURU" = "1" ]; then
  echo "── KURU KOŞUM: yazma YAPILMADI ──"
  unset URL
  exit 0
fi

echo "── YAZ (yalnız 2 satır · yalnız \`name\` alanı) ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
const AD: Record<string, string> = {
  APS_MASTER: "APS Master",
  OMEGATSU_MASTER: "Omegatsu Master",
};
(async () => {
  let toplam = 0;
  for (const [kod, ad] of Object.entries(AD)) {
    const r = await prisma.item.updateMany({ where: { itemCode: kod }, data: { name: ad } });
    console.log(`${kod} → "${ad}" · güncellenen satır: ${r.count}`);
    toplam += r.count;
  }
  console.log("TOPLAM:", toplam);
  if (toplam !== 2) {
    console.log("⚠ BEKLENEN 2 SATIR — sayı farklı, ÖNCE/SONRA karşılaştır.");
  }
  await prisma.$disconnect();
})();' 2>/dev/null
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e "$OKU" 2>/dev/null

unset URL
exit $KOD
