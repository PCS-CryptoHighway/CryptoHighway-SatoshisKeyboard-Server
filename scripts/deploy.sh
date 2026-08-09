#!/usr/bin/env bash
#
# KANONİK PROD DEPLOY — sunucuda repo kökünden: bash scripts/deploy.sh
#
# Bu script 2026-08-08 kırığından yeniden üretildi. O gün üç ayrı hata sınıfı
# üst üste geldi:
#  1. Mac'ten `ssh ... | grep -vE ...` — pipeline'ın çıkış kodu grep'indi;
#     KIRIK build "exit 0" olarak raporlandı. KURAL: deploy çıktısı asla
#     dışarıdan pipe'lanmaz; bu script kendi özetini basar.
#  2. Şema değişmişti ama `npx prisma generate` çalışmamıştı — sunucudaki
#     Prisma client eski kaldı, tsc yeni modeli bulamadı. KURAL: generate
#     her deploy'da koşulsuz koşar (değişiklik yoksa saniyeler sürer).
#  3. `rm -rf dist` build'den ÖNCE koşmuştu; build kırılınca prod DİSKSİZ
#     kaldı (pm2 bellekteki kodla yaşıyordu — restart/reboot = ölüm).
#     KURAL: eski dist, yeni build DOĞRULANANA kadar dist.prev'de yaşar;
#     kırıkta otomatik geri konur.
#
# Ek kurallar (feedback_deploy_discipline):
#  - `npm run build` asla yarıda kesilmez.
#  - `git add -A` yasak (bu script git'e yazmaz, yalnız çeker).
#
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== 1/7 git pull (ff-only) =="
git pull --ff-only

echo "== 2/7 prisma generate (koşulsuz — client/şema uyumu) =="
npx prisma generate 2>&1 | tail -1

echo "== 3/7 prisma migrate deploy =="
npx prisma migrate deploy 2>&1 | tail -2

echo "== 4/7 build (rollback'li: eski dist build doğrulanana kadar yaşar) =="
# 2026-08-09 kazası: makine 911MB RAM, build 6GB heap istiyor (swap taşıyor).
# SSH kopunca yetim kalan tsc + yeniden başlatılan deploy = İKİ tsc üst üste
# → OOM sarmalı, makine ~2 saat ağ seviyesinde kilitli kaldı. KURAL: başka
# bir build koşarken deploy BAŞLAMAZ. Kaçış yolu (makine build kaldırmıyorsa):
# Mac'te `npm run build` + dist'i rsync'le + burada dist takası (dist saf JS).
if pgrep -f "typescript/bin/tsc" >/dev/null 2>&1; then
  echo "!! BAŞKA BİR BUILD KOŞUYOR (tsc canlı) — bitmesini bekle ya da öldür:"
  pgrep -af "typescript/bin/tsc"
  exit 1
fi
rm -rf dist.prev
[ -d dist ] && mv dist dist.prev
if ! npm run build > /tmp/build.log 2>&1; then
  echo "!! BUILD KIRIK — son 30 satır:"
  tail -30 /tmp/build.log
  if [ -d dist.prev ]; then
    mv dist.prev dist
    echo "!! Eski dist geri kondu — prod diskte çalışır kodla kaldı."
  fi
  exit 1
fi
test -f dist/app.js
rm -rf dist.prev

echo "== 5/7 pm2 restart =="
pm2 restart all --update-env > /dev/null

echo "== 6/7 health (başarısızsa script KIRMIZI biter) =="
sleep 3
curl -sf http://localhost:3000/health
echo ""

echo "== 7/7 DEPLOY OK =="
