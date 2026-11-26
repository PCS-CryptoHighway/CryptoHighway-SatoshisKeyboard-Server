#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# SIM-DOĞRULAMA TOKEN'I — YEREL MİNT (2026-07-31 · ONARILDI 2026-08-17)
# ═══════════════════════════════════════════════════════════════════════════
#
# NE İŞE YARAR: simülatöre 1 saatlik Firebase custom token basar. O token
# Debug build'in `-fbCustomToken` launch-arg'ına verilince oturum kurulur ve
# KİMLİK ARKASINDAKİ yüzeyler (Purchase / Packs / Gold / Activity …) `-uiProbe`
# ile ölçülebilir hâle gelir. Release ve cihaz davranışına ETKİSİ YOKTUR
# (`SessionManager.swift:99-111`, `#if DEBUG` içinde).
#
# NEDEN ÖNEMLİ: planın kanıt yasası *"rapor metin değil GÖRÜNTÜDÜR"*. Bu alet
# kırıkken para yüzeyinin tek görsel doğrulama yolu The Reader'ın telefonuydu —
# yani yasa fiilen bir insana bağımlıydı.
#
# ── 🔴 ONARIM (2026-08-17) — ALET VARDI VE ÇALIŞMIYORDU ────────────────────
# Eski sürüm iki şeyi yanlış yapıyordu:
#
#  1. PEM yolu `~/Downloads/cryptohighway-server.pem` yazıyordu. O dosya
#     YOK; kanonik yol `~/.ssh/cryptohighway-server.pem` (memory
#     `project_deploy_access` ve tüm deploy zinciri onu kullanıyor). Yani
#     script ilk satırda düşüyordu — `device-deploy.sh`'ın yalancı kapısıyla
#     AYNI SINIF: alet var, iddiasını yerine getirmiyor.
#  2. Token'ı SUNUCUDA, SSH üzerinden inline `node -e` ile basıyordu. Bu hem
#     gereksiz (aşağıya bak) hem de kırılgan: prod makinesinde kod koşturmak
#     her seferinde bir izin/erişim yüzeyi açıyor.
#
# ── NEDEN ARTIK YEREL (ve neden bu DAHA doğru) ─────────────────────────────
# Token için gereken TEK şey kullanıcının Firebase uid'i, ve `firebase-admin`
# onu e-postadan DOĞRUDAN verir: `getUserByEmail(email).uid`. Eski sürüm bunu
# Prisma'dan (`user.id`) okuyordu — o yüzden prod DB'ye, o yüzden SSH'e, o
# yüzden PEM'e ihtiyaç duyuyordu. Üçü de GEREKSİZDİ:
#   · admin anahtarı ZATEN yerelde  (secrets/firebase-admin-key.json)
#   · firebase-admin ZATEN yerelde kurulu
#   · uid'in gerçek kaynağı Firebase; DB onu yansıtıyor
# Sonuç: SSH yok, PEM yok, prod'da kod koşumu yok. Daha az hareketli parça.
#
# ── KULLANIM ───────────────────────────────────────────────────────────────
#   bash scripts/mint-sim-token.sh                      # hesap: ~/sk-data/sim-hesap (scripts/sim-hesap.sh)
#   CHW_SIM_EMAIL=<e-posta> bash scripts/mint-sim-token.sh
#   bash scripts/mint-sim-token.sh --yalniz-coz        # kuru: yalnız hesabı çöz (ağ yok)
#
#   SIM=<udid>
#   xcrun simctl terminate "$SIM" com.pcs.cryptohighway
#   xcrun simctl launch "$SIM" com.pcs.cryptohighway \
#     -fbCustomToken "$(cat ~/Documents/CryptoHighwayIOS/.sim-token)" \
#     -uiProbe store
#
# ── GÜVENLİK ───────────────────────────────────────────────────────────────
# Token EKRANA BASILMAZ; yalnız `.sim-token` dosyasına yazılır ve o dosya
# `.gitignore:79`da (`.sim-token*`). Ömrü 1 saat (Firebase custom-token
# varsayılanı). Admin anahtarı okunur ama İÇERİĞİ hiçbir yere yazılmaz.
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KEY="$REPO_DIR/secrets/firebase-admin-key.json"
OUT="$HOME/Documents/CryptoHighwayIOS/.sim-token"
# Sim hesabı depoda DURMAZ (#509): CHW_SIM_EMAIL → ~/sk-data/sim-hesap → açık hata.
. "$REPO_DIR/scripts/sim-hesap.sh"
if [ "${1:-}" = "--yalniz-coz" ]; then sim_hesap_kuru; exit $?; fi
EMAIL="$(sim_hesap_coz)" || exit $?

if [ ! -f "$KEY" ]; then
  echo "🔴 admin anahtarı yok: $KEY"
  echo "   (bu script yerel mint yapar; anahtar olmadan token basılamaz)"
  exit 1
fi

cd "$REPO_DIR"
EMAIL="$EMAIL" node -e "
const admin = require('firebase-admin');
const sa = require('$KEY');
admin.initializeApp({ credential: admin.credential.cert(sa) });
(async () => {
  const u = await admin.auth().getUserByEmail(process.env.EMAIL);
  const tok = await admin.auth().createCustomToken(u.uid);
  process.stdout.write(tok);
})().catch(e => { console.error('MINT HATASI:', e.message); process.exit(1); });
" > "$OUT"

# İDDİASINI DOĞRULAYAN KAPI: dosya yazıldı diye token var sayılmaz. Firebase
# custom token'ları JWT'dir → üç nokta-ayrık parça ve yüzlerce bayt. Boş ya da
# kısa çıktı SESSİZ BAŞARISIZLIKTIR ve script onu başarı diye raporlamaz.
BYTES=$(wc -c < "$OUT" | tr -d ' ')
PARTS=$(tr -cd '.' < "$OUT" | wc -c | tr -d ' ')
if [ "$BYTES" -lt 200 ] || [ "$PARTS" -ne 2 ]; then
  echo "🔴 TOKEN GEÇERSİZ: $BYTES bayt · $((PARTS + 1)) JWT parçası (3 olmalı)"
  rm -f "$OUT"
  exit 1
fi

echo "== TOKEN OK == hesap: $(sim_hesap_kaynak) · $BYTES bayt · JWT 3 parça · ~1 saat geçerli"
echo "   → $OUT  (git-dışı; token ekrana BASILMADI)"
