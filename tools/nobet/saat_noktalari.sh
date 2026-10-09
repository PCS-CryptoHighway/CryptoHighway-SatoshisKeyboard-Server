#!/usr/bin/env bash
# Blok 136: tam süit gerçek saatte ve 5 kaydırılmış anda (tests/setup/saat.ts, SK_TEST_NOW).
# Kendi test DB'si + kendi Redis'i ortamda (DATABASE_URL=…_test, REDIS_URL); .env.test geri kalanı yükler.
# Koşum (repo kökünden):
#   bash tools/nobet/saat_noktalari.sh > tools/nobet/saat-noktalari-karnesi.txt
# Tek an: SAAT_ANLARI="2026-10-09T23:59:30Z" bash tools/nobet/saat_noktalari.sh
# Ek jest argümanı (alt küme ölçümü): bash tools/nobet/saat_noktalari.sh tests/sk/sk-kesim.test.ts
set -uo pipefail
cd "$(dirname "$0")/../.."
case "${DATABASE_URL:-}" in
  *_test|*_test\?*) ;;
  *) echo "ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil"; exit 2 ;;
esac
ANLAR=${SAAT_ANLARI:-"gercek 2026-10-09T23:59:30Z 2026-10-10T00:00:30Z 2026-10-31T23:59:30Z 2026-12-31T23:59:30Z 2026-10-19T12:00:00Z"}
OUT=$(mktemp -d)
for P in $ANLAR; do
  if [ "$P" = gercek ]; then E=; else E=$P; fi
  bas=$(date +%s)
  SK_TEST_NOW=$E npx dotenv -e .env.test -- node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js \
    --verbose=false --json --outputFile="$OUT/$P.json" "$@" < /dev/null > "$OUT/$P.log" 2>&1
  node -e '
    const d = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
    const fail = d.testResults.flatMap((r) => [
      ...r.assertionResults.filter((a) => a.status === "failed").map((a) => `${r.name.replace(process.cwd() + "/", "")} › ${a.fullName}`),
      ...(r.status === "failed" && r.assertionResults.length === 0 ? [`${r.name.replace(process.cwd() + "/", "")} › (süit yüklenmedi)`] : []),
    ])
    console.log(`${process.argv[2].padEnd(22)} süit ${d.numTotalTestSuites} · ✕ ${d.numFailedTestSuites} · test geçti ${d.numPassedTests} · atlandı ${d.numPendingTests} · ✕ ${d.numFailedTests} / ${d.numTotalTests} · ${process.argv[3]} sn`)
    for (const f of fail) console.log(`    ✕ ${f}`)
  ' "$OUT/$P.json" "$P" "$(( $(date +%s) - bas ))" || echo "$P: json yok (koşu düştü) — $OUT/$P.log"
done
