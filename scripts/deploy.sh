#!/usr/bin/env bash
#
# KANONİK PROD DEPLOY — İKİ PARÇA:
#
#   MAC'TE (build makinesi):   bash scripts/deploy.sh          # build + rsync + sunucu adımları
#   SUNUCUDA (yalnız aktivasyon): bash scripts/deploy.sh --server
#
# 2026-08-09 OLAYI — SUNUCUDA BUILD DEVRİ İKİNCİ KEZ VE SON KEZ KAPANDI:
# Bu script'in ilk sürümü (2026-08-08) `npm run build`i sunucuya geri koydu;
# oysa memory kuralı (2026-07-25 prod-down olayı) "sunucuda ASLA tsc" diyordu.
# Sonuç: SSH koptu → yetim tsc + yeniden başlatılan build = 911MB makinede
# İKİ tsc (6GB heap ister) → OOM sarmalı → ~2 saat ağ-seviyesi kilit, oyun
# offline. Bu sınıfın ÜÇÜNCÜ tekrarıydı (2026-07-20, 2026-07-25, 2026-08-09).
#
# YAPISAL KURAL: dist saf JS'tir, platform bağımsızdır — build DAİMA Mac'te,
# sunucuya yalnız rsync ile gider. Sunucu tarafı yalnız: pull + prisma
# generate (hafif) + migrate + dist takası + pm2 + health.
#
# Korunan eski kurallar (2026-08-08 kırığından):
#  1. Deploy çıktısı dışarıdan pipe'lanmaz; script kendi özetini basar.
#  2. `npx prisma generate` her deploy'da koşulsuz koşar.
#  3. Eski dist, yeni dist DOĞRULANANA kadar yaşar (takas deseni, rm önce değil).
#  - `git add -A` yasak (bu script git'e yazmaz, yalnız çeker).
#
set -euo pipefail

SERVER=ubuntu@api.cryptohighway.app
PEM="$HOME/.ssh/cryptohighway-server.pem"
REMOTE_DIR=/home/ubuntu/CryptoHighwayServer

if [ "${1:-}" != "--server" ]; then
  # ---------- MAC PARÇASI ----------
  cd "$(dirname "$0")/.."

  echo "== 1/6 push kontrolü =="
  if [ -n "$(git status --porcelain -- src prisma package.json)" ]; then
    echo "!! Commit'lenmemiş src/prisma değişikliği var — önce commit+push."
    exit 1
  fi
  git push origin main 2>&1 | tail -1

  # ⚠ 2026-08-21'de ÖLÇÜLDÜ: bu adım yıllardır YOKTU. CI yok, precommit kancası
  # yok, ve deploy testleri hiç koşturmuyordu — yani kırmızı bir süitle prod'a
  # çıkmak tek komutluk bir işti ve hiçbir şey uyarmazdı. Kapıların kendisi
  # kapıda değildi. Kırmızı CIRCIRI: taban `tools/test-baseline.json`, artamaz.
  echo "== 1.5/6 test kapısı (kırmızı cırcırı — taban ARTAMAZ) =="
  bash scripts/test-gate.sh

  echo "== 2/6 lokal build (Mac, 6GB heap burada güvenli) =="
  rm -rf dist
  npm run build > /tmp/build.log 2>&1 || { echo "!! BUILD KIRIK:"; tail -30 /tmp/build.log; exit 1; }
  test -f dist/app.js

  echo "== 3/6 dist.new rsync =="
  rsync -az --delete -e "ssh -i $PEM -o ConnectTimeout=20" dist/ "$SERVER:$REMOTE_DIR/dist.new/"

  echo "== 4-6/6 sunucu aktivasyonu =="
  # Pull AKTİVASYONDAN ÖNCE ve AYRI: bash script'i satır satır okur — pull
  # script'in İÇİNDE olursa sunucu güncellenene kadar ESKİ sürüm koşar
  # (2026-08-09'daki ikinci tsc tam böyle doğdu: eski script --server'ı
  # tanımayıp build'e girdi).
  ssh -i "$PEM" -o ConnectTimeout=20 -o ServerAliveInterval=15 "$SERVER" \
    "cd $REMOTE_DIR && git pull --ff-only && bash scripts/deploy.sh --server"
  exit 0
fi

# ---------- SUNUCU PARÇASI (yalnız aktivasyon — build YOK, tsc YASAK) ----------
cd "$(dirname "$0")/.."

echo "== S1 git pull (ff-only) =="
# ⚠ `| tail -1` BURADAN SÖKÜLDÜ (2026-08-16, canlı olay). git, "Updating
# X..Y" satırını stdout'a, "error: … Aborting"ı stderr'e yazar; `2>&1 | tail -1`
# ikisini karıştırıp SON satır olarak "Updating"i gösterebiliyor — yani
# BAŞARISIZ bir pull EKRANDA BAŞARILI görünüyordu. Bugün tam bu oldu:
# sunucuda `scripts/open-season-2.ts` izlenmeyen bir kopya olarak duruyordu
# (önceki turda elle scp edilmiş, sonra repo'ya girmiş), pull "would be
# overwritten by merge" diye ABORT etti, script "Updating…" bastı ve deploy
# sessizce yarım kaldı — üstelik `pipefail` de `tail` yüzünden tetiklenmedi.
# Kural: KAPININ ÇIKTISI KISALTILMAZ. Hata görünür olmalı.
git pull --ff-only

echo "== S2 prisma generate (hafif, koşulsuz — client/şema uyumu) =="
NODE_OPTIONS=--max-old-space-size=512 nice -n 19 npx prisma generate 2>&1 | tail -1

echo "== S3 prisma migrate deploy =="
npx prisma migrate deploy 2>&1 | tail -2

echo "== S4 dist takası (rollback'li) =="
if [ ! -d dist.new ] || [ ! -f dist.new/app.js ]; then
  echo "!! dist.new YOK — build Mac'te yapılır: bash scripts/deploy.sh (argümansız)."
  echo "!! Sunucuda tsc ÇALIŞTIRILMAZ (2026-07-25 + 2026-08-09 olayları)."
  exit 1
fi
rm -rf dist.old
[ -d dist ] && mv dist dist.old
mv dist.new dist

echo "== S5 pm2 restart =="
pm2 restart all --update-env > /dev/null

echo "== S6 health (başarısızsa eski dist geri konur) =="
sleep 4
if ! curl -sf -m 10 http://localhost:3000/health; then
  echo ""
  echo "!! HEALTH KIRMIZI — eski dist geri konuyor"
  if [ -d dist.old ]; then
    rm -rf dist && mv dist.old dist
    pm2 restart all --update-env > /dev/null
    sleep 4
    curl -sf -m 10 http://localhost:3000/health || true
    echo ""
    echo "!! Rollback yapıldı — prod eski kodla ayakta, yeni dist incelenmeli."
  fi
  exit 1
fi
echo ""
rm -rf dist.old

echo "== DEPLOY OK =="
