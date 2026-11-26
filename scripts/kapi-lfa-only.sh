#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# LFA_ONLY_LAUNCH PROD NÖBETİ — "gate KODDA kapalı" ≠ "gate CANLIDA kapalı"
# (2026-08-22)
# ═══════════════════════════════════════════════════════════════════════════
#
# ── KUSUR NEYDİ ────────────────────────────────────────────────────────────
# `src/app.ts` SEMBOL `const LFA_ONLY_LAUNCH = process.env.LFA_ONLY_LAUNCH !==
# 'false'` güvenli varsayılanla duruyor ve tests/app/lfa-only-mount.test.ts
# artık beş mount'un da gate arkasında olduğunu ÇİVİLİYOR. Ama bunların hepsi
# KOD iddiasıdır. Canlıda `LFA_ONLY_LAUNCH=false` yazılı bir env dosyası ya da
# eski bir process, aynı kodu gate AÇIK koşturur; `/offers` `/trades`
# `/v3/exchange` `/v3/prompts` `/photon` sessizce yayına çıkar. P2P yolu
# (ONCHAIN_IN) App Store ban riskidir. Prod tarafında HİÇBİR nöbet yoktu.
#
# ── 🔴 ÖNCEKİ TASARIM NEDEN ÇÖPE GİTTİ (ölçüldü, uydurulmadı) ─────────────
# İlk reçete "token'sız curl at, 404 bekle" diyordu. Canlıya salt-okur curl
# atıldı ve `/offers` `/trades` `/v3/exchange` `/v3/prompts` `/photon` HEPSİ
# **401** döndü — dahası `/lfa` de, hiç var olmayan uydurma bir yol da 401
# döndü. Sebep `src/app.ts`te görünüyor: `app.use(authenticator)` bu uçların
# HEPSİNDEN ÖNCE mount ediliyor, yani token'sız istek ROTALAMAYA HİÇ VARMIYOR.
# Böyle bir kapı gate KAPALIYKEN de AÇIKKEN de aynı 401'i görür: aracın
# başarısızlığı başarısıyla AYNI ŞEKLE sahiptir. Bu yüzden ölçüm KİMLİKLİ.
#
# ── İKİ VAKUM (kapı ÖNCE kendini sınar, sonra hüküm verir) ────────────────
#  VAKUM-1 · 404 ULAŞILABİLİR Mİ: aynı token'la UYDURMA bir yol sorulur ve
#            404 DÖNMELİ. 401/403/200 gelirse "hepsi 404 = temiz" hükmü
#            anlamsızdır (her yola aynı cevabı veren bir katman vardır) →
#            ÖLÇÜLEMEDİ.
#  VAKUM-2 · KİMLİK GEÇERLİ Mİ: aynı token'la `GET /lfa/badge` sorulur ve
#            **200** DÖNMELİ. Token çürükse/expire'sa buradan anlaşılır ve
#            aşağıdaki 404'ler "gate kapalı" diye OKUNMAZ.
#            ⚠ Reçete önce `/lfa` kökünü öneriyordu — BAYAT: `lfa.route.ts`te
#            yalnız `router.get('/badge')` ve `router.get('/debug')` var,
#            `/lfa` kökü mükemmel bir token'la bile 404 döner.
#  İkisi birlikte 404'ün DE 200'ün DE bu token için ulaşılabilir olduğunu
#  kanıtlar; ancak o zaman "beş uç 404" iki değerli gerçek bir ölçümdür.
#
# ── UÇLAR NEDEN BU YOLLAR (mount edilmişse 404 DIŞI cevap vermeli) ────────
#   /offers            GET  /offers                  → router.get('/')  200/400/403
#   /trades            GET  /trades                  → router.get('/')  200/403
#   /v3/prompts        GET  /v3/prompts/radar        → getRadarIntel    200
#   /v3/exchange       POST /v3/exchange/list        → listObject'in İLK satırı
#                      gövde {"priceP1x":-1}           `priceP1x <= 0` → 400.
#                      DB'ye DOKUNMAZ, HİÇBİR ŞEY YAZMAZ (exchange.service.ts).
#                      GET kullanılamaz: router yalnız POST tanımlar, GET
#                      mount EDİLMİŞ hâlde bile 404'e düşer — ayırt etmez.
#   /photon            GET  /photon/minerift/kapi-probe → validateApiKey
#                      `x-api-key-minerift` başlığı yok → 401. Bu 401 photon'un
#                      KENDİ ara katmanındandır; global auth'un 401'i olamaz
#                      çünkü VAKUM-2 aynı token'la 200 almıştır.
#
# ── ÇIKIŞ KODLARI ─────────────────────────────────────────────────────────
#   0  GATE KAPALI ve ÖLÇÜLDÜ
#   1  İHLAL (bir uç canlıda cevap veriyor)  **ya da**  ÖLÇÜLEMEDİ
#      ("bakamadım" ASLA "temiz" diye raporlanmaz — ikisi de sıfır-dışıdır,
#       ama çıktı metni hangisi olduğunu açıkça söyler)
#
# ── KULLANIM ──────────────────────────────────────────────────────────────
#   npm run kapi:lfa-only
#   CHW_ID_TOKEN=<firebase ID token> npm run kapi:lfa-only
#   CHW_API_BASE=http://localhost:3000 npm run kapi:lfa-only
#
# ── GÜVENLİK ──────────────────────────────────────────────────────────────
# Token ve API anahtarı EKRANA BASILMAZ, dosyaya YAZILMAZ; yalnız bellekte
# tutulur. Tüm probe'lar salt-okur ya da ilk satırda 400 ile dönen çağrılardır.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE="${CHW_API_BASE:-https://api.cryptohighway.app}"
# Sim hesabı depoda DURMAZ (#509): CHW_SIM_EMAIL → ~/sk-data/sim-hesap → açık hata.
# Yalnız yerel mint dalında gerekir (CHW_ID_TOKEN verilince çözülmez).
. "$REPO_DIR/scripts/sim-hesap.sh"
if [ "${1:-}" = "--yalniz-coz" ]; then sim_hesap_kuru; exit $?; fi
ADMIN_KEY="$REPO_DIR/secrets/firebase-admin-key.json"
IOS_PLIST="${CHW_IOS_PLIST:-$HOME/Documents/CryptoHighwayIOS/CryptoHighway/GoogleService-Info.plist}"

olcemedim() {
  echo "🔴 ÖLÇÜLEMEDİ — $1"
  echo "   ⚠ Bu 'temiz' DEĞİLDİR. Gate'in canlıda kapalı olduğu KANITLANMADI."
  exit 1
}

echo "== LFA_ONLY_LAUNCH PROD NÖBETİ =="
echo "   hedef: $BASE"

# ── 1) KİMLİK ─────────────────────────────────────────────────────────────
# authenticator `verifyIdToken` çağırır → custom token YETMEZ, ID token şart.
# Sıra: (a) operatörün verdiği ID token, (b) yerel mint + Identity Toolkit
# takası. Web API anahtarı istemci anahtarıdır (iOS bundle'ında zaten var),
# depoya YAZILMAZ; env ya da plist'ten okunur.
ID_TOKEN="${CHW_ID_TOKEN:-}"
KIMLIK_KAYNAGI="CHW_ID_TOKEN (operatör verdi)"

if [ -z "$ID_TOKEN" ]; then
  EMAIL="$(sim_hesap_coz)" || olcemedim "sim hesabı çözülemedi (yukarıdaki 🔴 satırı: nasıl oluşturulur)"
  KIMLIK_KAYNAGI="yerel mint + Identity Toolkit takası · hesap: $(sim_hesap_kaynak)"
  API_KEY="${FIREBASE_API_KEY:-${FIREBASE_WEB_API_KEY:-}}"
  if [ -z "$API_KEY" ] && [ -f "$REPO_DIR/.env" ]; then
    API_KEY="$(sed -n 's/^FIREBASE_API_KEY=//p; s/^FIREBASE_WEB_API_KEY=//p' "$REPO_DIR/.env" | sed -n '1p' | tr -d '"\r ')"
    API_KEY="${API_KEY//\'/}"
  fi
  if [ -z "$API_KEY" ] && [ -f "$IOS_PLIST" ]; then
    # Son çare: aynı Firebase projesinin istemci anahtarı (iOS bundle'ında
    # zaten dağıtılıyor; gizli değil). Yol CHW_IOS_PLIST ile değiştirilebilir.
    API_KEY="$(grep -A1 '<key>API_KEY</key>' "$IOS_PLIST" | sed -n '2s/.*<string>\(.*\)<\/string>.*/\1/p')"
  fi

  [ -f "$ADMIN_KEY" ] || olcemedim "admin anahtarı yok: $ADMIN_KEY (CHW_ID_TOKEN ver ya da anahtarı koy)"
  [ -n "$API_KEY" ] || olcemedim "Firebase web API anahtarı bulunamadı (FIREBASE_API_KEY / .env / $IOS_PLIST)"

  ID_TOKEN="$(cd "$REPO_DIR" && ADMIN_KEY="$ADMIN_KEY" API_KEY="$API_KEY" EMAIL="$EMAIL" node -e '
const admin = require("firebase-admin");
admin.initializeApp({ credential: admin.credential.cert(require(process.env.ADMIN_KEY)) });
(async () => {
  const u = await admin.auth().getUserByEmail(process.env.EMAIL);
  const custom = await admin.auth().createCustomToken(u.uid);
  const r = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=" + process.env.API_KEY,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: custom, returnSecureToken: true }) },
  );
  const j = await r.json();
  if (!j.idToken) throw new Error("takas başarısız: " + (j.error && j.error.message ? j.error.message : r.status));
  process.stdout.write(j.idToken);
})().catch(e => { console.error("MINT/TAKAS HATASI:", e.message); process.exit(1); });
  ' 2>&1)" || olcemedim "ID token üretilemedi → ${ID_TOKEN}"
fi

# Token ŞEKİL kapısı: JWT üç parçadır. Boş/kısa çıktı SESSİZ başarısızlıktır.
BYTES=${#ID_TOKEN}
NOKTA=$(printf '%s' "$ID_TOKEN" | tr -cd '.' | wc -c | tr -d ' ')
if [ "$BYTES" -lt 200 ] || [ "$NOKTA" -ne 2 ]; then
  olcemedim "token şekli geçersiz: $BYTES bayt · $((NOKTA + 1)) JWT parçası (3 olmalı)"
fi
# Kimliğin KAYNAĞINI yaz: varsayılan hesap satırı operatör kendi token'ını
# verdiğinde YANLIŞ olurdu (token başka bir hesabın olabilir) — rapor uydurmaz.
echo "   kimlik: $KIMLIK_KAYNAGI · ID token $BYTES bayt · JWT 3 parça (ekrana BASILMADI)"

kod() { # kod <METOD> <YOL> [GÖVDE]
  local metod="$1" yol="$2" govde="${3:-}"
  if [ -n "$govde" ]; then
    curl -s -o /dev/null -w '%{http_code}' -X "$metod" "$BASE$yol" \
      -H "Authorization: Bearer $ID_TOKEN" -H 'Content-Type: application/json' \
      --data "$govde" --max-time 20
  else
    curl -s -o /dev/null -w '%{http_code}' -X "$metod" "$BASE$yol" \
      -H "Authorization: Bearer $ID_TOKEN" --max-time 20
  fi
}

# ── 2) VAKUM-1 — 404 bu token için ULAŞILABİLİR Mİ? ──────────────────────
UYDURMA="/kapi-lfa-only-boyle-bir-yol-yok-$RANDOM$RANDOM"
V1="$(kod GET "$UYDURMA")"
echo "-- VAKUM-1 uydurma yol ($UYDURMA) → $V1"
[ "$V1" = "404" ] || olcemedim "uydurma yol 404 yerine $V1 döndü — her yola aynı cevabı veren bir katman var, '404 = mount yok' okuması GEÇERSİZ"

# ── 3) VAKUM-2 — kimlik GERÇEKTEN geçiyor mu? ────────────────────────────
V2="$(kod GET /lfa/badge)"
echo "-- VAKUM-2 GET /lfa/badge → $V2"
[ "$V2" = "200" ] || olcemedim "GET /lfa/badge 200 yerine $V2 döndü — token geçersiz/expire ya da LFA'nın kendisi ayakta değil"

# ── 4) ÖLÇÜM — beş gated uç 404 DÖNMELİ ──────────────────────────────────
echo "-- GATED UÇLAR (404 beklenir) --"
ihlal=0
olc() { # olc <AD> <METOD> <YOL> [GÖVDE]
  local ad="$1" c
  c="$(kod "$2" "$3" "${4:-}")"
  if [ "$c" = "404" ]; then
    echo "   ✓ $ad → 404 (mount YOK)"
  else
    echo "   ✕ $ad → $c — CANLIDA CEVAP VERİYOR, gate AÇIK"
    ihlal=$((ihlal + 1))
  fi
}
olc "/offers"       GET  /offers
olc "/trades"       GET  /trades
olc "/v3/prompts"   GET  /v3/prompts/radar
olc "/v3/exchange"  POST /v3/exchange/list '{"priceP1x":-1}'
olc "/photon"       GET  /photon/minerift/kapi-probe

# ── 5) HÜKÜM ─────────────────────────────────────────────────────────────
if [ "$ihlal" -gt 0 ]; then
  echo "🔴 İHLAL — $ihlal uç canlıda AÇIK. LFA_ONLY_LAUNCH prod'da 'false' ya da"
  echo "   process eski kodla koşuyor. Yayın ÖNCESİ kapatılmalı (P2P/ONCHAIN_IN"
  echo "   = App Store ban riski)."
  exit 1
fi

echo "== GATE KAPALI ve ÖLÇÜLDÜ == 5/5 uç 404 · 404 ulaşılabilir (VAKUM-1) · kimlik geçerli (VAKUM-2)"
exit 0
