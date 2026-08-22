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
# ═════════════════════════════════════════════════════════════════════════════
# KURTARILAN BİLGİ — `scripts/deploy-prod.sh`ten devralındı (2026-08-22)
#
# O dosya İKİNCİ bir deploy yoluydu ve komutlarını uzak kabuğa STRING olarak
# gönderiyordu (`ssh_run "… npm run build …"`). Bu kanonik script'in en pahalı
# dersini HİÇ öğrenmemişti: sunucuda build. Yol mühürlendi, ama başlığındaki
# beş tuzak GERÇEKTEN yaşanmış bilgiydi ve kaybolamazdı — buraya taşındı.
# Tam gövde git'te durur: blob 6e6b4cd (commit 2575b51).
#
#  T1. `npx prisma generate` ATLANIRSA client yeni kolonu bilmez → çalışma
#      zamanında "column does not exist". MIGRATION TEK BAŞINA YETMEZ; ikisi
#      ayrı adımdır. (Bu yüzden S2 koşulsuzdur ve S3'ten ÖNCE gelir.)
#  T2. Sunucuda ÇIPLAK `tsc` belleği tüketip derlemeyi öldürür. `npm run build`
#      heap'i 6144MB'a ayarlar — ve o heap 911MB'lık üretim makinesine SIĞMAZ.
#      Bu yüzden build DAİMA Mac'te (adım 2/6), sunucuya yalnız rsync gider.
#  T3. `dist/` silinmeden yeniden derlenirse SİLİNMİŞ dosyaların derlenmiş hâli
#      ortada kalır ve eski kod çalışmaya devam eder. Burada iki yerde birden
#      kapalı: Mac'te `rm -rf dist`, aktarımda `rsync --delete`.
#  T4. devDependencies kurulu değilse derleme SESSİZCE patlar — `typescript`
#      devDeps'tedir. `npm ci --omit=dev` ile deploy EDİLEMEZ.
#  T5. Çalışma ağacı kirliyse `git pull` çakışır ve deploy yarıda kalır. Aynı
#      sınıf 2026-08-16'da üretimde yaşandı (bkz. S1 başlığı: izlenmeyen bir
#      kopya pull'u ABORT etti, script "Updating…" bastı, deploy yarım kaldı).
#
# ÖN KOŞUL — bu script çalışmadan ÖNCE, ikisi de SALT-OKUNUR:
#   npx tsx scripts/audit-underwater-positions.ts       (kaç pozisyon likide olur?)
#   npx tsx scripts/audit-harvested-open-positions.ts   (kaç fazla ödeme var?)
# Deploy'un canlı etkisini RAKAMLA verirler. Sayıları görmeden deploy kararı
# verilmez.
# ═════════════════════════════════════════════════════════════════════════════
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

  # 1.6/6 — S6'daki health kapısının KENDİSİ sınanır. Kapı sınanmıyorsa
  # "kapı var" bir iddiadır: eski `curl -sf` hâli `db:"error"` taşıyan bir
  # HTTP 200 gövdesini sessizce geçiriyordu ve bunu kimse ölçmüyordu.
  echo "== 1.6/6 health hükmü nöbeti (S6 kapısının kendisi) =="
  bash scripts/health-verdict-selftest.sh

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
# 🔴 KAPI GÖVDEYİ OKUR — 2026-08-21'de ölçüldü ve kapatıldı.
#
# ESKİ HÂLİ: `curl -sf … /health` — `-f` YALNIZ HTTP kodu >= 400 olunca
# başarısız olur. Ama `/health` `degraded` iken **bilerek HTTP 200** döner
# (kalkanın kayıtlı tasarımı: sinyal ver, servisi düşürme). Sonuç:
# `storefront: violations` ya da `db: error` taşıyan bir gövde deploy'u
# SESSİZCE geçiyordu. Aracın BAŞARISIZLIĞI başarısıyla aynı şekle sahipti.
#
# ⚠ AMA "degraded → rollback" DA YANLIŞ OLURDU, ve ayrım burada yazılı:
#   · ALTYAPI (db/firebase/redis/workers) kırmızıysa → yeni dist suçlanabilir
#     → ROLLBACK. Eski kod bu makinede ayaktaydı, geri koymak anlamlı.
#   · VERİ denetimleri (storefront/mail/season) kırmızıysa → bunlar VERİ
#     durumudur, kodun değil. Rollback onları DÜZELTMEZ; eski kod da aynı
#     ihlali görürdü. Bu yüzden: YÜKSEK SESLE UYAR, deploy'u düşürme.
#   · `unknown` = "denetim henüz koşmadı" (soğuk boot) → ne kırmızı ne yeşil.
#     Bu yüzden aşağıda İKİNCİ, TAZE bir okuma alınır — ilk okuma soğuktur ve
#     onu "temiz" saymak `unknown`ı iyi habere çevirmek olurdu.
sleep 4
# Kapı mantığı AYRI dosyada çünkü inline hâli SINANAMAZDI (bkz. 1.6/6).
# ⚠ Dosya yoksa sessizce devam etmek en kötüsü olurdu: dist takas edilmiş ve
# pm2 restart edilmiş durumda, sağlık ise HİÇ denetlenmemiş olur. Açıkça dur.
HUKUM_DOSYA="$(dirname "$0")/lib/health-verdict.sh"
if [ ! -f "$HUKUM_DOSYA" ]; then
  echo "!! health-verdict.sh YOK ($HUKUM_DOSYA) — sağlık denetlenemez."
  echo "!! Sunucuda eski sürüm olabilir; git pull'un geçtiğini doğrula."
  exit 1
fi
# shellcheck source=lib/health-verdict.sh
. "$HUKUM_DOSYA"
SAGLIK=$(curl -s -m 10 http://localhost:3000/health || true)
# Soğuk gövde ("denetim henüz koşmadı") ne kırmızı ne yeşildir — taze oku.
if saglik_soguk_mu "$SAGLIK"; then
  sleep 6
  TAZE=$(curl -s -m 10 http://localhost:3000/health || true)
  [ -n "$TAZE" ] && SAGLIK="$TAZE"
fi
echo "$SAGLIK"
SAGLIK_KOTU=0
saglik_hukmu "$SAGLIK" || SAGLIK_KOTU=1

if [ "$SAGLIK_KOTU" -ne 0 ]; then
  echo ""
  echo "!! HEALTH KIRMIZI (ALTYAPI) — eski dist geri konuyor"
  if [ -d dist.old ]; then
    rm -rf dist && mv dist.old dist
    pm2 restart all --update-env > /dev/null
    sleep 4
    curl -s -m 10 http://localhost:3000/health || true
    echo ""
    echo "!! Rollback yapıldı — prod eski kodla ayakta, yeni dist incelenmeli."
  fi
  exit 1
fi
echo ""
rm -rf dist.old

echo "== DEPLOY OK =="
