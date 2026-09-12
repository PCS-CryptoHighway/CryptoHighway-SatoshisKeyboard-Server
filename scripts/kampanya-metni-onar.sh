#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# KAMPANYA AÇIKLAMASI ONARIMI — PROD (2026-09-12, Reader ONAYLI)
# ═══════════════════════════════════════════════════════════════════════════
#
#   bash scripts/kampanya-metni-onar.sh
#
# ═══ NİYE VAR ══════════════════════════════════════════════════════════════
# ÖDÜLLER ekranı simülatörde açıldı (`karne/probe/rewards.png`) ve oyuncunun
# gördüğü kampanya kartı şunu yazıyordu:
#
#     Daily onboarding reward campaign for development environment.
#
# İç not, oyuncuya gösterilen bir cümle olamaz — ve bu CANLI (deponun kendi
# göç künyeleri prod'da o kampanyada 17 katılım ölçmüş). Tohum metni yalnız
# YOKSA yazıyordu, VARSA hiç dokunmuyordu; artık AÇIKLAMAYI onarıyor.
#
# ═══ NİYE TOHUMUN TAMAMI DEĞİL ═════════════════════════════════════════════
# 🔴 `src/seed/start.ts` argümansız koşarsa `seedUsers` · `seedUserItems` ·
#    `seedStoreItems` da koşar ve PROD'A TOHUM KULLANICILARI + TOHUM ENVANTERİ
#    YAZAR. Bu, onaylanan işin ÇOK ÖTESİDİR — ve tam da bugün düzelttiğimiz
#    "sahte hesap gösterimde" kusurunu yeniden doğururdu.
#    ⇒ Tohumun KENDİ tekil komutu kullanılır: `reward-campaigns`.
#      O komut YALNIZ `seedRewardCampaigns()` koşar:
#        · kampanya AÇIKLAMASINI hizalar (onarılan şey budur),
#        · eksik gün görevlerini yaratır (`update: {}` — var olanı EZMEZ),
#        · süre/ödül/aktiflik gibi LiveOps alanlarına DOKUNMAZ.
#
# ═══ GÜVENLİK ══════════════════════════════════════════════════════════════
# · `.env` HİÇBİR YERE KOPYALANMAZ; bağlantı dizesi ssh ile bir DEĞİŞKENE
#   okunur ve ASLA basılmaz (yalnız uzunluğu doğrulanır) — 2026-09-10'da yedi
#   sır kopyası tam bu yoldan doğmuştu.
# · Sunucuda `tsc`/`tsx` KOŞMAZ (911MB kutu, OOM geçmişi): tünel açılır ve
#   komut MAC'te koşar. Emsal: `scripts/perf-taban-tunel.sh`.
# · ÖNCE/SONRA okunur ve EKRANA BASILIR: değişmeyen bir "onarım" bir iddiadır.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${KAMPANYA_TUNEL_PORT:-15434}"
PEM="${PERF_PEM:-$HOME/.ssh/cryptohighway-server.pem}"
SUNUCU="${PERF_SUNUCU:-ubuntu@api.cryptohighway.app}"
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
  echo "🔴 ONARILAMADI: tünel açılmadı. Bu 'metin düzeldi' DEĞİLDİR."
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

echo "── ÖNCE ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  const k = await prisma.rewardCampaign.findFirst({ where: { type: "NEW_USER_DAILY" },
    select: { id: true, name: true, description: true, durationDays: true, isActive: true } });
  console.log(JSON.stringify(k, null, 2));
  await prisma.$disconnect();
})();' 2>/dev/null

echo "── TOHUM (yalnız reward-campaigns) ──"
DATABASE_URL="$URL" npx tsx src/seed/start.ts reward-campaigns
KOD=$?

echo "── SONRA ──"
DATABASE_URL="$URL" npx tsx -e '
import prisma from "./src/core/config/db";
(async () => {
  const k = await prisma.rewardCampaign.findFirst({ where: { type: "NEW_USER_DAILY" },
    select: { id: true, name: true, description: true, durationDays: true, isActive: true } });
  console.log(JSON.stringify(k, null, 2));
  const g = await prisma.rewardDailyTask.count({ where: { campaignId: k?.id } });
  console.log("gün görevi sayısı:", g);
  await prisma.$disconnect();
})();' 2>/dev/null

unset URL
exit $KOD
