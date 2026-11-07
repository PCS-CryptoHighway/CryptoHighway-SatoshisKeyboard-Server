#!/usr/bin/env bash
#
# İKİNCİ YEREL API — Binance akışı KAPALI, kendi DB'si ve kendi Redis'iyle (X19 · 2026-11-07).
#
# ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
# P01 «besleme kapalı» karesi (OFFLINE · tur bekler · ÇEVRİMDIŞI) için WS'i kapalı
# bir API gerekir. Ana dev API (3000) WS açık koşar; onu kapatmak öteki
# oturumların canlı fiyatını keser. İkinci bir API'nin ana dev DB'sine bağlanması
# YASAK: `initializeJobs` her API sürecinde cron kurar → aynı DB'de çift zamanlayıcı.
# Aynı Redis de olmaz: train canlı fiyatı `market:ticks:*`ten okur, ana API'nin
# WS'i o anahtarları taze tutar → ikinci API OFFLINE göremez. Dev Redis'in 16 db'si
# de dolu (ölçüldü 11-07), bu yüzden betik KENDİ redis-server'ını açar.
#
# ═══ NE YAPAR ════════════════════════════════════════════════════════════════
#   1. `chw-test-offline-<pid>_test` adlı YENİ boş DB (createdb) + `prisma migrate
#      deploy` (reset YOK, onay dizesi YOK — CLAUDE.md 5b; test-izole.sh deseni).
#   2. Tohum: (a) deponun kendi tohumu `src/seed/start.ts` (rol, eşya, katalog… —
#      misafir doğumu USER rolü ister); (b) ana DB'nin `FeatureFlag` satırları (yalnız
#      OKUNUR, pg_dump --data-only) bu kutunun bayraklarının yerine. Başka tablo
#      kopyalanmaz, ana DB'ye yazılmaz. (c) Dev'de `allowUserIds` listeli (oturuma
#      açık) bayrak bu kutuda HERKESE açılır: kutunun kullanıcıları yeni doğar
#      (misafir/mock uid), dev listesinde olamazlar; liste kopyası yine taşınır.
#   3. Kendi redis-server'ı (`REDIS_PORT`, kalıcılık kapalı, dizin ~/sk-data/ikinci-api-<pid>).
#   4. API: `BINANCE_WS_ENABLED=false`, `SK_BONJOUR_ENABLED=false` (TestFlight bu
#      Mac'te ana API'yi bulmaya devam eder), `PORT`, `HOST`. Tek node süreci
#      (`node -r dotenv/config --import tsx`) — PID kaydedilir, çocuk süreç yok.
#   5. `/health` hazır olunca özet basılır; Ctrl-C / SIGTERM / çıkışta: KENDİ API
#      PID'i, KENDİ redis PID'i kapatılır, DB düşürülür (`TUT=1` değilse), dizin silinir.
#
# SIR YOK: ortam dosyası (varsayılan `.env`) yalnız süreç içinde yüklenir; değeri
# basılmaz, kopyalanmaz. dotenv önceden set edilmiş değişkeni EZMEZ — DATABASE_URL,
# REDIS_URL, PORT… süreç ortamından verilir, gerisi dosyadan.
#
# Kullanım (Server kökünden):
#   bash tools/dev/ikinci-api.sh                      # PORT=3011, REDIS_PORT=6391
#   PORT=3012 REDIS_PORT=6392 bash tools/dev/ikinci-api.sh
#   HOST=0.0.0.0 bash tools/dev/ikinci-api.sh         # telefondan erişim gerekiyorsa
#   DOGRULA=1 bash tools/dev/ikinci-api.sh            # kur, doğrula, kapat (nöbet)
#   KIMLIK=mock …                                     # Firebase mock (yalnız başsız doğrulama)
#   ENV_DOSYASI=../Server/.env SECRETS_DIR=../Server/secrets …   # ortam + anahtar başka checkout'ta
#   TUT=1 …                                           # çıkışta DB'yi düşürme (teşhis)
#
# Yasaklar: pkill/killall/desenli kill YOK (CLAUDE.md 5a) — yalnız bu betiğin
# kaydettiği iki PID. Üretim DB'si/Redis'i: URL localhost değilse betik durur.
set -euo pipefail
cd "$(dirname "$0")/../.."
KOK=$(pwd)

PORT="${PORT:-3011}"
REDIS_PORT="${REDIS_PORT:-6391}"
HOST="${HOST:-127.0.0.1}"
ENV_DOSYASI="${ENV_DOSYASI:-.env}"
KIMLIK="${KIMLIK:-gercek}"
DOGRULA="${DOGRULA:-0}"
HAZIR_SN="${HAZIR_SN:-120}"

dur() { echo "🔴 $*" >&2; exit 1; }

[ -f "$ENV_DOSYASI" ] || dur "ortam dosyası yok: $ENV_DOSYASI (ENV_DOSYASI= ile ver)"
ENV_DOSYASI=$(cd "$(dirname "$ENV_DOSYASI")" && pwd)/$(basename "$ENV_DOSYASI")
[ -d node_modules ] || dur "node_modules yok — betik kurulu bir Server checkout'unda koşar"
case "$KIMLIK" in gercek|mock) ;; *) dur "KIMLIK yalnız gercek|mock" ;; esac
for p in "$PORT" "$REDIS_PORT"; do
  case "$p" in ''|*[!0-9]*) dur "port sayı değil: $p" ;; esac
  if lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; then dur "port $p dolu — PORT=/REDIS_PORT= ile başka port ver"; fi
done
[ "$PORT" != "3000" ] || dur "3000 ana dev API'nindir"
[ "$REDIS_PORT" != "6380" ] && [ "$REDIS_PORT" != "6379" ] || dur "6379/6380 paylaşılan Redis'tir"
# Gerçek kimlik: Firebase Admin anahtarı checkout'a göre aranır (`sir-klasoru.ts`). Yalnız VARLIĞI
# denetlenir, içeriği okunmaz; yoksa açılış sessizce düşerdi (ölçüldü 11-07, secrets'sız worktree).
if [ "$KIMLIK" = "gercek" ] && [ -z "${FIREBASE_ADMIN_KEY_FILE:-}" ]; then
  [ -f "${SECRETS_DIR:-$KOK/secrets}/firebase-admin-key.json" ] \
    || dur "Firebase Admin anahtarı yok (${SECRETS_DIR:-$KOK/secrets}) — anahtarlı checkout'tan koş ya da SECRETS_DIR=<o checkout>/secrets ver"
fi
REDIS_SERVER=$(command -v redis-server || echo /opt/homebrew/bin/redis-server)
[ -x "$REDIS_SERVER" ] || dur "redis-server bulunamadı"

# ── Taban DB URL'si: OKU, adını değiştir, DEĞERİ BASMA (test-izole.sh deseni) ──
TABAN_URL=$(grep -E '^DATABASE_URL=' "$ENV_DOSYASI" | head -1 | sed -E 's/^DATABASE_URL="?([^"]*)"?$/\1/')
[ -n "$TABAN_URL" ] || dur "ortam dosyasında DATABASE_URL yok"
DB_ADI="chw-test-offline-$$_test"
YENI_URL=$(printf '%s' "$TABAN_URL" | sed -E "s#/[A-Za-z0-9_-]+(\?|\$)#/${DB_ADI}\1#")
case "$YENI_URL" in */chw-test-offline-*) ;; *) dur "yeni URL 'chw-test-offline-' öneki taşımıyor" ;; esac
case "$TABAN_URL" in *localhost*|*127.0.0.1*) ;; *) dur "taban DB yerel değil — betik yalnız localhost'a koşar" ;; esac

IS_DIZINI="$HOME/sk-data/ikinci-api-$$"
mkdir -p "$IS_DIZINI"
LOG_API="$IS_DIZINI/api.log"; LOG_REDIS="$IS_DIZINI/redis.log"; LOG_MIG="$IS_DIZINI/migrate.log"; LOG_SEED="$IS_DIZINI/seed.log"
API_PID=""; REDIS_PID=""; DB_KURULDU=0

# ── PG işleri: bağlantı bilgisi URL'den SÜREÇ İÇİNDE (diske/ekrana çıkmaz) ────
#   createdb / dropdb  → yalnız chw-test-offline- önekli hedef
#   bayrak             → kaynak DB'den FeatureFlag verisi (pg_dump, salt okunur) → hedefe psql
pg_is() {
  KAYNAK_URL="$TABAN_URL" HEDEF_URL="$YENI_URL" node -e '
    const cp = require("child_process");
    const [is] = process.argv.slice(1);
    const coz = (s) => { const u = new URL(s); return { db: decodeURIComponent(u.pathname.replace(/^\//, "")),
      env: { ...process.env, PGHOST: u.hostname, PGPORT: u.port || "5432",
             PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password) } }; };
    const h = coz(process.env.HEDEF_URL);
    if (!h.db.startsWith("chw-test-offline-")) { console.error("   reddedildi:", h.db); process.exit(1); }
    const kos = (k, a, env, input) => cp.execFileSync(k, a, { env, input, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"], maxBuffer: 64 << 20 });
    try {
      if (is === "createdb") kos("createdb", [h.db], h.env);
      else if (is === "dropdb") kos("dropdb", ["--if-exists", h.db], h.env);
      else if (is === "bayrak") {
        const k = coz(process.env.KAYNAK_URL);
        const dok = kos("pg_dump", ["--data-only", "--no-owner", "--no-privileges", "--table", "\"FeatureFlag\"", k.db], k.env);
        kos("psql", ["-v", "ON_ERROR_STOP=1", "-q", "-d", h.db, "-c", "DELETE FROM \"FeatureFlag\""], h.env);
        kos("psql", ["-v", "ON_ERROR_STOP=1", "-q", "-d", h.db], h.env, dok);
        const ac = "UPDATE \"FeatureFlag\" SET enabled = true, \"rolloutPercent\" = 100 WHERE jsonb_typeof(payload->$q$allowUserIds$q$) = $q$array$q$ AND jsonb_array_length(payload->$q$allowUserIds$q$) > 0 AND NOT (enabled AND \"rolloutPercent\" >= 100) RETURNING key";
        const acilan = kos("psql", ["-tA", "-v", "ON_ERROR_STOP=1", "-d", h.db, "-c", ac], h.env).toString().trim().split("\n").filter(Boolean).filter(x => !/^UPDATE /.test(x));
        console.log("   oturuma açık → herkese:", acilan.length ? acilan.sort().join(",") : "-");
        const q = "SELECT count(*)::text || $q$ bayrak · açık: $q$ || coalesce(string_agg(key, $q$,$q$ ORDER BY key) FILTER (WHERE enabled), $q$-$q$) FROM \"FeatureFlag\"";
        const n = kos("psql", ["-tA", "-d", h.db, "-c", q], h.env).toString().trim();
        console.log("   tohum:", n);
      } else { console.error("bilinmeyen iş", is); process.exit(2); }
    } catch (e) {
      console.error("   " + is + " hatası:", String(e.stderr || e.message).trim().split("\n")[0]);
      process.exit(1);
    }
  ' "$1"
}

kapat() {
  local rc=$?
  trap - EXIT INT TERM
  # Ctrl-C (130) / kill <betik pid> (143) olağan kapanıştır.
  case "$rc" in 130|143) echo "== kapanış (sinyal $rc → olağan)"; rc=0 ;; *) echo "== kapanış (rc=$rc)" ;; esac
  if [ -n "$API_PID" ] && kill -0 "$API_PID" 2>/dev/null; then
    kill "$API_PID" 2>/dev/null || true
    for _ in $(seq 1 50); do kill -0 "$API_PID" 2>/dev/null || break; sleep 0.2; done
    kill -0 "$API_PID" 2>/dev/null && { echo "   API $API_PID TERM'e uymadı → KILL"; kill -9 "$API_PID" 2>/dev/null || true; }
    echo "   API kapandı (pid $API_PID)"
  fi
  if [ -n "$REDIS_PID" ] && kill -0 "$REDIS_PID" 2>/dev/null; then
    kill "$REDIS_PID" 2>/dev/null || true
    for _ in $(seq 1 25); do kill -0 "$REDIS_PID" 2>/dev/null || break; sleep 0.2; done
    echo "   redis kapandı (pid $REDIS_PID)"
  fi
  if [ "$DB_KURULDU" = "1" ]; then
    if [ "${TUT:-0}" = "1" ]; then echo "   TUT=1 — db bırakıldı: $DB_ADI"
    elif pg_is dropdb; then echo "   db düşürüldü: $DB_ADI"
    else echo "   ⚠ db düşürülemedi — elle: dropdb \"$DB_ADI\""; fi
  fi
  if [ "${TUT:-0}" = "1" ] || [ "$rc" != "0" ]; then echo "   günlükler: $IS_DIZINI"
  else rm -rf "$IS_DIZINI"; fi
  exit "$rc"
}
trap kapat EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "== İKİNCİ API · pid=$$ · db=$DB_ADI · api=$HOST:$PORT · redis=127.0.0.1:$REDIS_PORT · WS kapalı · kimlik=$KIMLIK (URL basılmadı)"

# ── 1. DB ─────────────────────────────────────────────────────────────────────
pg_is createdb || dur "createdb düştü ($DB_ADI zaten varsa sıfırlanmaz — CLAUDE.md 5b)"
DB_KURULDU=1
DATABASE_URL="$YENI_URL" DOTENV_CONFIG_PATH="$ENV_DOSYASI" \
  node -r dotenv/config ./node_modules/prisma/build/index.js migrate deploy > "$LOG_MIG" 2>&1 \
  || dur "migrate deploy düştü — $LOG_MIG"
echo "   migrate deploy: $(grep -cE '^Applying|migrations? (have been|found)' "$LOG_MIG" || true) satır · $(grep -oE '[0-9]+ migrations? found' "$LOG_MIG" | head -1)"

# ── 2. Redis (tohum da buna bağlanır) ────────────────────────────────────────
# Arka plan alt kabuğu kapanış trap'ini DEVRALMAZ ve `exec` eder: $! = redis'in kendi PID'i.
( trap - EXIT INT TERM; exec "$REDIS_SERVER" --port "$REDIS_PORT" --bind 127.0.0.1 --dir "$IS_DIZINI" \
    --save "" --appendonly no --daemonize no --logfile "$LOG_REDIS" ) &
REDIS_PID=$!
for _ in $(seq 1 50); do redis-cli -p "$REDIS_PORT" ping >/dev/null 2>&1 && break; sleep 0.1; done
redis-cli -p "$REDIS_PORT" ping >/dev/null 2>&1 || dur "redis $REDIS_PORT açılmadı — $LOG_REDIS"
echo "   redis hazır (pid $REDIS_PID)"

# ── 3. Tohum ──────────────────────────────────────────────────────────────────
env DATABASE_URL="$YENI_URL" REDIS_URL="redis://127.0.0.1:$REDIS_PORT" REDIS_HOST= REDIS_PORT= REDIS_PASSWORD= DOTENV_CONFIG_PATH="$ENV_DOSYASI" \
  node -r dotenv/config --import tsx src/seed/start.ts > "$LOG_SEED" 2>&1 \
  || dur "depo tohumu (src/seed/start.ts) düştü — $LOG_SEED"
echo "   depo tohumu: tamam ($(wc -l < "$LOG_SEED" | tr -d ' ') satır günlük)"
pg_is bayrak || dur "bayrak tohumu düştü"

# ── 4. API ────────────────────────────────────────────────────────────────────
MOCK_ENV=()
[ "$KIMLIK" = "mock" ] && MOCK_ENV=(FIREBASE_AUTH_MOCK=true)
( trap - EXIT INT TERM; exec env DATABASE_URL="$YENI_URL" \
    REDIS_URL="redis://127.0.0.1:$REDIS_PORT" REDIS_HOST= REDIS_PORT= REDIS_PASSWORD= \
    PORT="$PORT" HOST="$HOST" \
    BINANCE_WS_ENABLED=false GRID_STREAM_ENABLED=false SK_BONJOUR_ENABLED=false \
    ${MOCK_ENV[@]+"${MOCK_ENV[@]}"} \
    DOTENV_CONFIG_PATH="$ENV_DOSYASI" \
  node -r dotenv/config --import tsx src/server.ts > "$LOG_API" 2>&1 ) &
API_PID=$!
echo "   API başlatıldı (pid $API_PID) · günlük $LOG_API"

SAGLIK=""
for _ in $(seq 1 "$HAZIR_SN"); do
  kill -0 "$API_PID" 2>/dev/null || { tail -20 "$LOG_API" >&2; dur "API açılışta düştü"; }
  SAGLIK=$(curl -s -m 3 "http://127.0.0.1:$PORT/health" || true)
  [ -n "$SAGLIK" ] && break
  sleep 1
done
[ -n "$SAGLIK" ] || dur "/health ${HAZIR_SN} sn'de cevap vermedi — $LOG_API"
OZET=$(printf '%s' "$SAGLIK" | node -e '
  let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
    try { const j = JSON.parse(s); const m = j.metrics || {};
      console.log(`status=${j.status} · db=${j.db ?? "?"} · redis=${j.redis ?? "?"} · price=${m.price?.status ?? "?"}`);
    } catch { console.log("health JSON değil: " + s.slice(0, 120)); } });')
echo "   /health: $OZET"
case "$OZET" in *"price=off"*) ;; *) dur "fiyat yazarı 'off' değil — WS kapalı API beklenen hâlde değil" ;; esac

# ── 5. Doğrulama (DOGRULA=1, KIMLIK=mock): P01 listede, tur 409 MARKET_OFFLINE ──
if [ "$DOGRULA" = "1" ]; then
  [ "$KIMLIK" = "mock" ] || dur "DOGRULA=1 başsız koşar: KIMLIK=mock gerekir"
  BASE="http://127.0.0.1:$PORT" node tools/dev/ikinci-api-dogrula.mjs || dur "doğrulama kırmızı"
  echo "✅ İKİNCİ API DOĞRULANDI"
  exit 0
fi

echo "✅ hazır — http://$HOST:$PORT (WS kapalı). Kapatmak için Ctrl-C (ya da: kill $$)."
wait "$API_PID"
