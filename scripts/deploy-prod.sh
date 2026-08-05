#!/usr/bin/env bash
#
# ÜRETİM DEPLOY — sırası ve tuzakları koda geçmiş hâli.
#
#   bash scripts/deploy-prod.sh --preflight   # HİÇBİR ŞEY DEĞİŞTİRMEZ, sadece bakar
#   bash scripts/deploy-prod.sh               # gerçek deploy
#
# ─────────────────────────────────────────────────────────────────────────────
# NEDEN VAR
#
# Deploy sırası bugüne dek kimsenin kafasındaydı ve her adımının kendi tuzağı
# var. Kafada duran bilgi, yanlış sırada uygulanır. Bu dosya o bilgiyi
# çalıştırılabilir hâle getirir.
#
# ÖĞRENİLMİŞ TUZAKLAR (hepsi gerçekten yaşandı):
#   1. `prisma generate` ATLANIRSA client yeni kolonu bilmez → çalışma
#      zamanında "column does not exist" hataları. Migration yetmez.
#   2. Sunucuda ÇIPLAK `tsc` çalıştırmak belleği tüketip derlemeyi öldürür.
#      `npm run build` heap'i 6144MB'a ayarlar — DAİMA o kullanılır.
#   3. `dist/` silinmeden yeniden derlenirse silinmiş dosyaların derlenmiş
#      hâli ortada kalır ve eski kod çalışmaya devam eder.
#   4. devDependencies kurulu değilse derleme sessizce patlar (typescript
#      devDeps'te). `npm ci --omit=dev` ile deploy edilemez.
#   5. Çalışma ağacı kirliyse `git pull` çakışır ve deploy yarıda kalır.
#
# ─────────────────────────────────────────────────────────────────────────────
# ÖN KOŞUL — BU SCRIPT ÇALIŞMADAN ÖNCE
#
#   npx tsx scripts/audit-underwater-positions.ts    (kaç pozisyon likide olur?)
#   npx tsx scripts/audit-harvested-open-positions.ts (kaç fazla ödeme var?)
#
# İkisi de salt-okunurdur ve deploy'un canlı etkisini RAKAMLA verir. Sayıları
# görmeden deploy kararı verilmez.
#
set -euo pipefail

HOST="${DEPLOY_HOST:-api.cryptohighway.app}"
USER_NAME="${DEPLOY_USER:-ubuntu}"
PEM="${DEPLOY_PEM:-$HOME/Downloads/cryptohighway-server.pem}"
APP_DIR="${DEPLOY_DIR:-/home/ubuntu/CryptoHighwayServer}"
BRANCH="${DEPLOY_BRANCH:-main}"

PREFLIGHT=0
[[ "${1:-}" == "--preflight" ]] && PREFLIGHT=1

# ServerAliveInterval: derleme sırasında makine ağır takasa girince oturum
# sessizleşiyor ve bağlantı düşüyordu (2026-08-06'da yaşandı). Canlı tutma
# paketleri bunu önler.
ssh_run() {
  ssh -i "$PEM" -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=40 \
    "${USER_NAME}@${HOST}" "$@"
}

say() { printf '\n\033[1m%s\033[0m\n' "$1"; }

# ── 1. YEREL: her şey gönderilmiş mi ────────────────────────────────────────
say "1/8  YEREL DURUM"
if [[ -n "$(git status --porcelain)" ]]; then
  echo "  ✗ Çalışma ağacı kirli. Deploy edilen şey commit'li olmalı — yoksa"
  echo "    prod'da ne çalıştığını kimse bilemez."
  git status -s
  exit 1
fi
AHEAD="$(git rev-list --count "origin/${BRANCH}..HEAD")"
if [[ "$AHEAD" != "0" ]]; then
  echo "  ✗ ${AHEAD} commit push edilmemiş. Deploy edilecek kod önce origin'de olmalı."
  exit 1
fi
echo "  ✓ temiz ve push'lanmış — $(git rev-parse --short HEAD)"

# ── 2. UZAK: ne değişecek ───────────────────────────────────────────────────
say "2/8  ÜRETİMDE NE DEĞİŞECEK"
REMOTE_HEAD="$(ssh_run "cd $APP_DIR && git rev-parse --short HEAD")"
echo "  prod şu an : $REMOTE_HEAD"
echo "  hedef      : $(git rev-parse --short HEAD)"
echo "  aradaki commit sayısı: $(git rev-list --count "${REMOTE_HEAD}..HEAD" 2>/dev/null || echo '?')"
echo
echo "  migration farkı:"
git diff --name-only "${REMOTE_HEAD}..HEAD" -- prisma/migrations/ 2>/dev/null | sed 's/^/    /' || true

# ── 3. UZAK: çalışma ağacı temiz mi ─────────────────────────────────────────
say "3/8  ÜRETİM ÇALIŞMA AĞACI"
DIRTY="$(ssh_run "cd $APP_DIR && git status --porcelain" || true)"
if [[ -n "$DIRTY" ]]; then
  echo "  ⚠ Üretim ağacı KİRLİ:"
  echo "$DIRTY" | sed 's/^/    /'
  echo
  echo "  Bu değişiklikler deploy sırasında ATILACAK. Atmadan önce içeriklerinin"
  echo "  git'te zaten var olduğunu DOĞRULA (kayıp olmadığını kanıtla), yoksa dur."
  if [[ $PREFLIGHT -eq 0 ]]; then
    read -r -p "  Atılsın mı? (evet yazın): " ONAY
    [[ "$ONAY" == "evet" ]] || { echo "  durduruldu."; exit 1; }
  fi
else
  echo "  ✓ temiz"
fi

if [[ $PREFLIGHT -eq 1 ]]; then
  say "PREFLIGHT BİTTİ — hiçbir şey değiştirilmedi."
  exit 0
fi

# ── 4. Çek ──────────────────────────────────────────────────────────────────
say "4/8  KOD ÇEKİLİYOR"
ssh_run "cd $APP_DIR && git checkout -- . && git clean -fd prisma/migrations && git fetch origin && git reset --hard origin/${BRANCH} && git rev-parse --short HEAD"

# ── 5. Bağımlılıklar (devDeps ŞART — typescript orada) ──────────────────────
say "5/8  BAĞIMLILIKLAR"
ssh_run "cd $APP_DIR && npm ci 2>&1 | tail -3"

# ── 6. Derleme ──────────────────────────────────────────────────────────────
#
# `rm -rf dist` YOK — YERİNE TAŞI.
#
# Eski sıra "önce sil, sonra derle" idi ve gerçek bir tuzağı vardı: makine
# 911MB RAM ile derleme sırasında ağır takasa giriyor; 2026-08-06'da SSH tam bu
# aralıkta düştü. Bağlantı düşerken derleme de tamamlanmasaydı ÜRETİM DIST'SİZ
# KALACAKTI ve ilk yeniden başlatma uygulamayı öldürecekti.
#
# Şimdi çalışan sürüm `dist.prev` olarak yaşamaya devam ediyor: derleme
# başarısızsa geri alınır, başarılıysa atılır. Bayat dosya sorunu da çözülür,
# çünkü `dist` yine sıfırdan doğar.
say "6/8  DERLEME (çalışan sürüm dist.prev olarak korunur)"
ssh_run "cd $APP_DIR && rm -rf dist.prev && { [ -d dist ] && mv dist dist.prev || true; } && \
  if npm run build 2>&1 | tail -5 && test -f dist/server.js; then \
    rm -rf dist.prev; echo '  ✓ dist/server.js üretildi'; \
  else \
    echo '  ✗ DERLEME BAŞARISIZ — çalışan sürüm geri alınıyor'; \
    rm -rf dist; mv dist.prev dist; exit 1; \
  fi"

# ── 7. Veritabanı: migrate SONRA generate (generate ATLANAMAZ) ──────────────
say "7/8  VERİTABANI"
ssh_run "cd $APP_DIR && npx prisma migrate deploy 2>&1 | tail -6"
ssh_run "cd $APP_DIR && npx prisma generate 2>&1 | tail -3"

# ── 8. Yeniden başlat + duman testi ─────────────────────────────────────────
say "8/8  YENİDEN BAŞLATMA VE DUMAN TESTİ"
ssh_run "cd $APP_DIR && pm2 restart cryptohighway cryptohighway-worker --update-env 2>&1 | tail -4"
sleep 6
HEALTH="$(curl -s -o /dev/null -w '%{http_code}' "https://${HOST}/health")"
echo "  /health → HTTP ${HEALTH}"
[[ "$HEALTH" == "200" ]] || { echo "  ✗ AYAĞA KALKMADI. pm2 logs cryptohighway --lines 50"; exit 1; }

say "KAYIT KANITI"
ssh_run "cd $APP_DIR && npx tsx scripts/verify-signup.ts --base https://${HOST} 2>&1 | tail -18"

say "DEPLOY TAMAM"
echo "Geri alma: prod'da  git reset --hard ${REMOTE_HEAD} && rm -rf dist && npm run build && npx prisma generate && pm2 restart cryptohighway cryptohighway-worker"
echo "NOT: migration'lar geri ALINMAZ — şema değişiklikleri additive tasarlandığı için eski kod yeni şemayla çalışır."
