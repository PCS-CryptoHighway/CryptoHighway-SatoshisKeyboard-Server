#!/usr/bin/env bash
# TEST KAPISI HÜKÜM NÖBETİ — kapının hükmü (scripts/test-gate-judge.js) SAHTE JSON ile sınanır (2026-09-05, 20.20)
#
# "Kapı var" bir iddiadır. 2026-09-04'te kapı iki kez kırmızı yandı ve NEDEN'i
# kimse okuyamadı — hüküm sebep basmıyordu, log eziliyordu. Bu nöbet hükmün
# altı davranışını sabitler:
#   1. tabana uyan koşu → KAPI AÇIK (exit 0)
#   2. tabanda olmayan kırmızı süit → KAPI KAPALI ve SEBEP basılır
#      (süit-seviyesi message + ilk düşen iddianın failureMessages başı)
#   3. KURULUM şekli (tüm iddialar aynı hatayla düştü = beforeAll) → ortam etiketi
#   4. KOŞAMADI (assertionResults boş; import/derleme) → KAPI KAPALI — tabanda
#      OLSA BİLE (vakum: eski hüküm "kırmızı düştü — iyi haber" deyip geçiyordu)
#   5. kesilen koşu (wasInterrupted) → KAPI KAPALI
#   6. vakum: geçen < enAzGecen → KAPI KAPALI ("0 kırmızı" kanıt değildir)
#
# MUTASYON reçetesi (elle, kanıt için): judge.js'de `ilkSatirlar((ilk.failureMessages…` satırı
# silinirse "SEBEP basılır" kırmızı; `kosamayan.length || runtimeHata > 0` bloğu silinirse
# "taban süiti koşamadı" kırmızı; `kayipTaban` bloğu silinirse "TABAN SÜİTİ KAYBOLDU" kırmızı.
set -uo pipefail
KOK="$(cd "$(dirname "$0")/.." && pwd)"
JUDGE="$KOK/scripts/test-gate-judge.js"
T=$(mktemp -d -t chw-gate-selftest-XXXXXX)
trap 'rm -rf "$T"' EXIT

cat > "$T/taban.json" <<'JSON'
{ "enAzGecen": 100, "kirmiziTest": 2, "kirmiziSuit": ["tests/store/borc.test.ts"] }
JSON

# Ortak süit parçaları
BORC='{"name":"'"$KOK"'/tests/store/borc.test.ts","status":"failed","message":"","assertionResults":[{"status":"failed","title":"a","fullName":"borc a","failureMessages":["Error: belgeli borç A"]},{"status":"failed","title":"b","fullName":"borc b","failureMessages":["Error: belgeli borç B"]}]}'
YESIL='{"name":"'"$KOK"'/tests/x/yesil.test.ts","status":"passed","message":"","assertionResults":[{"status":"passed","title":"ok","fullName":"yesil ok","failureMessages":[]}]}'

# 1) tabana uyan koşu
cat > "$T/temiz.json" <<JSON
{"numPassedTests":150,"numFailedTests":2,"numRuntimeErrorTestSuites":0,"wasInterrupted":false,"testResults":[$BORC,$YESIL]}
JSON
# 2) tabanda olmayan kırmızı süit (iddia düştü — karışık)
YENI='{"name":"'"$KOK"'/tests/reward/yeni.test.ts","status":"failed","message":"","assertionResults":[{"status":"passed","title":"p","fullName":"yeni p","failureMessages":[]},{"status":"failed","title":"q","fullName":"yeni q","failureMessages":["expect(received).toBe(expected)\n\nExpected: 5\nReceived: 3"]}]}'
cat > "$T/yeni.json" <<JSON
{"numPassedTests":150,"numFailedTests":3,"numRuntimeErrorTestSuites":0,"wasInterrupted":false,"testResults":[$BORC,$YESIL,$YENI]}
JSON
# 3) KURULUM şekli — beforeAll düştü: 5 iddia AYNI hatayla kırmızı (dagitim-sahiplenmesi imzası)
KURULUM='{"name":"'"$KOK"'/tests/reward/kurulum.test.ts","status":"failed","message":"","assertionResults":[{"status":"failed","title":"a","fullName":"k a","failureMessages":["Error: Command failed: npm run test:prepare\n    at runFullReset"]},{"status":"failed","title":"b","fullName":"k b","failureMessages":["Error: Command failed: npm run test:prepare\n    at runFullReset"]},{"status":"failed","title":"c","fullName":"k c","failureMessages":["Error: Command failed: npm run test:prepare\n    at runFullReset"]}]}'
cat > "$T/kurulum.json" <<JSON
{"numPassedTests":150,"numFailedTests":5,"numRuntimeErrorTestSuites":0,"wasInterrupted":false,"testResults":[$BORC,$YESIL,$KURULUM]}
JSON
# 4) KOŞAMADI — TABANDAKİ borç süiti derlenemedi: iddiaları yok, numFailedTests 2→0 (eski hüküm GEÇİRİRDİ)
BORC_KOSAMADI='{"name":"'"$KOK"'/tests/store/borc.test.ts","status":"failed","message":"● Test suite failed to run\n\n    TS2322: Type string is not assignable","assertionResults":[]}'
cat > "$T/kosamadi.json" <<JSON
{"numPassedTests":150,"numFailedTests":0,"numRuntimeErrorTestSuites":1,"wasInterrupted":false,"testResults":[$BORC_KOSAMADI,$YESIL]}
JSON
# 5) kesilen koşu
cat > "$T/kesildi.json" <<JSON
{"numPassedTests":150,"numFailedTests":2,"numRuntimeErrorTestSuites":0,"wasInterrupted":true,"testResults":[$BORC,$YESIL]}
JSON
# 6) vakum
cat > "$T/vakum.json" <<JSON
{"numPassedTests":3,"numFailedTests":0,"numRuntimeErrorTestSuites":0,"wasInterrupted":false,"testResults":[$YESIL]}
JSON

hata=0
vaka() {  # ad · json · beklenen exit · beklenen metin (grep -F, boş = aranmaz)
  local ad="$1" json="$2" beklenen="$3" metin="${4:-}"
  local cikti gercek
  cikti=$(cd "$KOK" && node "$JUDGE" "$json" "$T/taban.json" 2>&1)
  gercek=$?
  if [ "$gercek" -ne "$beklenen" ]; then
    echo "   ✕ $ad — beklenen exit $beklenen, gerçek $gercek"; echo "$cikti" | sed 's/^/     /'; hata=$((hata+1)); return
  fi
  if [ -n "$metin" ] && ! printf '%s' "$cikti" | grep -qF -- "$metin"; then
    echo "   ✕ $ad — çıktıda beklenen metin YOK: $metin"; echo "$cikti" | sed 's/^/     /'; hata=$((hata+1)); return
  fi
  echo "   ✓ $ad (exit $gercek)"
}

echo "== TEST KAPISI HÜKÜM NÖBETİ =="
vaka "tabana uyan koşu → açık"                         "$T/temiz.json"   0 "KAPI AÇIK"
vaka "yeni kırmızı süit → kapalı"                       "$T/yeni.json"    1 "TABANDA OLMAYAN KIRMIZI SÜİT"
vaka "yeni kırmızı süit → SEBEP basılır"                "$T/yeni.json"    1 "Expected: 5"
vaka "yeni kırmızı süit → iddia düştü etiketi"          "$T/yeni.json"    1 "İDDİA DÜŞTÜ"
vaka "kurulum (beforeAll) → kapalı + ortam etiketi"     "$T/kurulum.json" 1 "KURULUM DÜŞTÜ"
vaka "kurulum → sebep (Command failed) basılır"         "$T/kurulum.json" 1 "Command failed: npm run test:prepare"
vaka "taban süiti KOŞAMADI → kapalı (vakum kapandı)"    "$T/kosamadi.json" 1 "SÜİT BAŞINDA ÇÖKME"
vaka "taban süiti KOŞAMADI → TABAN SÜİTİ KAYBOLDU"      "$T/kosamadi.json" 1 "TABAN SÜİTİ KAYBOLDU"
vaka "taban süiti KOŞAMADI → sebep (TS2322) basılır"    "$T/kosamadi.json" 1 "TS2322"
vaka "kesilen koşu → kapalı"                            "$T/kesildi.json" 1 "KESİLDİ"
vaka "vakum: geçen < taban → kapalı"                    "$T/vakum.json"   1 "SÜİT EKSİK KOŞTU"

# ═══ SARMALAYICI UÇTAN UCA (2026-09-05) ═══
# Hüküm doğru olsa da kapının bash sarmalayıcısı yanlış exit verebilir — 09-05'te
# verdi: `node judge | tee || true; DURUM=${PIPESTATUS[0]}` KIRMIZI hükümde 0 döndü
# (`|| true` koşunca PIPESTATUS `true`nun oldu). Bu iki vaka test-gate.sh'ı
# sahte JSON ile gerçekten koşturur (jest koşmaz; TEST_GATE_FAKE_JSON kancası).
sarmal() {  # ad · json · beklenen exit
  local ad="$1" json="$2" beklenen="$3" cikti gercek
  cikti=$(cd "$KOK" && TEST_GATE_FAKE_JSON="$json" TEST_GATE_TABAN="$T/taban.json" ALLOW_DIRTY_ENV=1 ALLOW_LOAD=1 bash scripts/test-gate.sh 2>&1)
  gercek=$?
  if [ "$gercek" -ne "$beklenen" ]; then
    echo "   ✕ $ad — beklenen exit $beklenen, gerçek $gercek"; echo "$cikti" | tail -8 | sed 's/^/     /'; hata=$((hata+1)); return
  fi
  echo "   ✓ $ad (exit $gercek)"
}
sarmal "SARMALAYICI: taban süiti KOŞAMADI → test-gate.sh exit 1"  "$T/kosamadi.json" 1
sarmal "SARMALAYICI: tabana uyan koşu → test-gate.sh exit 0"       "$T/temiz.json"    0
sarmal "SARMALAYICI: yeni kırmızı süit → test-gate.sh exit 1"      "$T/yeni.json"     1

if [ "$hata" -ne 0 ]; then echo "🔴 HÜKÜM NÖBETİ: $hata vaka yanlış"; exit 1; fi
echo "✅ HÜKÜM NÖBETİ TEMİZ (14 vaka)"
