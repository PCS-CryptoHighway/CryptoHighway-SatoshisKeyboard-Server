#!/bin/bash
# X207 · worker süreci SIGTERM ölçümü — GERÇEK süreç, YALNIZ test ortamında.
#
# Kutu: yeni boş izole DB (`chw-test-x207-<pid>_test`, migrate deploy; reset YOK)
# + kendi kalıcılıksız Redis'i (port $2, `--save ''`). Canlı 3000'in Redis'ine ve
# kuyruğuna BAĞLANMAZ. Yalnız kendi başlattığı PID'leri kapatır (pkill yok).
#
# Akış: worker'ı başlat → «crons live» satırını bekle (≤ 120 sn) → 5 sn çalıştır →
# SIGTERM → çıkışı bekle (≤ 90 sn) → süre + çıkış kodu. 90 sn'de çıkmazsa
# «ÇIKMADI» yazılır ve kendi PID'i SIGKILL ile kapatılır.
#
# Kullanım: bash tools/nobet/x207-surec-olcum.sh <Server ağacı> <redis portu> <çıktı dizini> [api <http portu>]
#   4. argüman `api` → worker yerine API süreci (src/server.ts) ölçülür (X207 (f): yalnız ölç).
set -u
AGAC=$1; PORT=$2; OUT=$3; TUR=${4:-worker}; HTTP=${5:-3207}
GIRIS=src/workers/run-worker.ts; HAZIR_SATIR='LFA reward crons live'
[ "$TUR" = api ] && { GIRIS=src/server.ts; HAZIR_SATIR='Server is running on'; }
mkdir -p "$OUT/redis"
cd "$AGAC" || exit 2
[ -f .env.test ] || { echo "🔴 .env.test yok"; exit 2; }

TABAN_URL=$(grep -E '^DATABASE_URL=' .env.test | head -1 | sed -E 's/^DATABASE_URL="?([^"]*)"?$/\1/')
DB_ADI="chw-test-x207-$$_test"
IZOLE_URL=$(printf '%s' "$TABAN_URL" | sed -E "s#/[A-Za-z0-9_-]+(\?|\$)#/${DB_ADI}\1#")
case "$IZOLE_URL" in */chw-test-*) ;; *) echo "🔴 önek yok"; exit 2 ;; esac
case "$IZOLE_URL" in *localhost*|*127.0.0.1*) ;; *) echo "🔴 yerel değil"; exit 2 ;; esac

pg_kutu() {
  DATABASE_URL="$IZOLE_URL" node -e '
    const [komut] = process.argv.slice(1);
    const u = new URL(process.env.DATABASE_URL);
    const db = u.pathname.replace(/^\//, "");
    if (!db.startsWith("chw-test-")) process.exit(1);
    const env = { ...process.env, PGHOST: u.hostname, PGPORT: u.port || "5432",
                  PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password) };
    require("child_process").execFileSync(komut, komut === "dropdb" ? ["--if-exists", db] : [db], { env, stdio: ["ignore", "ignore", "pipe"] });
  ' "$1"
}

pg_kutu createdb || { echo "🔴 createdb"; exit 2; }
DATABASE_URL="$IZOLE_URL" npx dotenv -e .env.test -- npx prisma migrate deploy > "$OUT/migrate.log" 2>&1 \
  || { echo "🔴 migrate deploy"; pg_kutu dropdb; exit 2; }

/opt/homebrew/bin/redis-server --port "$PORT" --save '' --appendonly no --dir "$OUT/redis" \
  --daemonize yes --pidfile "$OUT/redis/r.pid" --logfile "$OUT/redis/r.log"
sleep 1

DATABASE_URL="$IZOLE_URL" REDIS_URL="redis://127.0.0.1:$PORT" PORT="$HTTP" HOST=127.0.0.1 \
  npx dotenv -e .env.test -- node -r ts-node/register/transpile-only "$GIRIS" > "$OUT/worker.log" 2>&1 &
WPID=$!
echo "worker pid $WPID (kendi)"

HAZIR=
for i in $(seq 1 240); do
  grep -q "$HAZIR_SATIR" "$OUT/worker.log" && { HAZIR=1; break; }
  kill -0 "$WPID" 2>/dev/null || break
  sleep 0.5
done
if [ -z "$HAZIR" ]; then
  echo "🔴 worker hazır olmadı"; tail -20 "$OUT/worker.log"
  kill -9 "$WPID" 2>/dev/null; kill "$(cat "$OUT/redis/r.pid")"; pg_kutu dropdb; exit 2
fi
sleep 5
# Gerçek süreç node'dur (npx/dotenv sarmalayıcıları sinyali iletir mi diye değil, node'u ölçeriz).
# Kendi süreç ağacımızda en alttaki çocuğu bul (npx → dotenv → node); desenle değil, ebeveyn zinciriyle.
NPID=$WPID
while C=$(pgrep -P "$NPID" | head -1) && [ -n "$C" ]; do NPID=$C; done
ps -o pid=,command= -p "$NPID" | cut -c1-120
echo "node pid ${NPID:-?}"
HEDEF=${NPID:-$WPID}
BAS=$(perl -MTime::HiRes=time -e 'printf "%.3f", time')
kill -TERM "$HEDEF"
CIKTI=
for i in $(seq 1 900); do
  kill -0 "$HEDEF" 2>/dev/null || { CIKTI=1; break; }
  sleep 0.1
done
BIT=$(perl -MTime::HiRes=time -e 'printf "%.3f", time')
SURE=$(perl -e "printf '%.2f', $BIT - $BAS")
if [ -n "$CIKTI" ]; then
  wait "$WPID" 2>/dev/null; KOD=$?
  echo "SONUÇ: çıktı · ${SURE} sn · sarmalayıcı çıkış kodu $KOD"
else
  echo "SONUÇ: ÇIKMADI · ${SURE} sn sonra kendi PID'i SIGKILL"
  kill -9 "$HEDEF" "$WPID" 2>/dev/null
fi
grep -E "\[Kapanis\]|stopping|stopped" "$OUT/worker.log" | sed -E 's/^.*(\[Kapanis\].*|\[[A-Za-z]+Worker\] stop.*)$/\1/' | head -20
kill "$(cat "$OUT/redis/r.pid")" 2>/dev/null
pg_kutu dropdb && echo "db düşürüldü: $DB_ADI"
