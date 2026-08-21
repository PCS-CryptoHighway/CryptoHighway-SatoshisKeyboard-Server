#!/usr/bin/env bash
# HEALTH HÜKMÜ NÖBETİ — kapının kendisi sınanır (2026-08-21)
#
# "Kapı var" bir iddiadır; iddiasını doğrulamayan kapı yoktur. Bu nöbet
# `saglik_hukmu`yu GERÇEK `/health` gövdeleriyle (biri prod'dan alınmış,
# diğerleri elle bozulmuş) koşturur ve hükmü doğrular.
#
# Çıkış kodu: bir vaka bile yanlış hüküm verirse 1.
set -uo pipefail

. "$(dirname "$0")/lib/health-verdict.sh"

TEMIZ='{"status":"ok","db":"ok","firebase":"ok","redis":true,"workers":{"activeMission":"alive","liquidationWatcher":"alive"},"storefront":{"status":"clean","ranAt":"x"},"mail":{"status":"ok","ranAt":"x"},"season":{"status":"planned"},"timestamp":"x"}'

hata=0
vaka() {
  local ad="$1" govde="$2" beklenen="$3"
  local cikti gercek
  cikti=$(saglik_hukmu "$govde" 2>&1)
  gercek=$?
  if [ "$gercek" -ne "$beklenen" ]; then
    echo "   ✕ $ad — beklenen exit $beklenen, gerçek $gercek"
    echo "     çıktı: ${cikti:-<boş>}"
    hata=$((hata + 1))
  else
    echo "   ✓ $ad (exit $gercek)"
  fi
}

# Uyarı basıldı mı? (rollback yok ama SESSİZ de geçmemeli)
uyari_bekle() {
  local ad="$1" govde="$2" desen="$3"
  local cikti
  cikti=$(saglik_hukmu "$govde" 2>&1)
  if echo "$cikti" | grep -q "$desen"; then
    echo "   ✓ $ad — uyarı basıldı"
  else
    echo "   ✕ $ad — UYARI BASILMADI (sessiz geçti). Çıktı: ${cikti:-<boş>}"
    hata=$((hata + 1))
  fi
}

echo "== HEALTH HÜKMÜ NÖBETİ =="

# 🔴 VAKUM: temiz gövde GEÇMELİ. Geçmezse aşağıdaki her "yakaladı" anlamsız.
vaka "VAKUM: temiz gövde geçer" "$TEMIZ" 0

echo "-- ALTYAPI: rollback sebepleri --"
vaka "db error → rollback"        "${TEMIZ/\"db\":\"ok\"/\"db\":\"error\"}"                 1
vaka "firebase error → rollback"  "${TEMIZ/\"firebase\":\"ok\"/\"firebase\":\"error\"}"     1
vaka "redis false → rollback"     "${TEMIZ/\"redis\":true/\"redis\":false}"                 1
vaka "worker dead → rollback"     "${TEMIZ/\"alive\"/\"dead\"}"                             1
vaka "boş gövde → rollback"       ""                                                        1

echo "-- VERİ denetimleri: rollback DEĞİL, ama sessiz de değil --"
BOZUK_VITRIN="${TEMIZ/\"storefront\":\{\"status\":\"clean\"/\"storefront\":\{\"status\":\"violations\"}"
vaka       "storefront violations → rollback YOK" "$BOZUK_VITRIN" 0
uyari_bekle "storefront violations → UYARIR"      "$BOZUK_VITRIN" "STOREFRONT TEMİZ DEĞİL"

BOZUK_MAIL="${TEMIZ/\"mail\":\{\"status\":\"ok\"/\"mail\":\{\"status\":\"fail\"}"
vaka       "mail fail → rollback YOK" "$BOZUK_MAIL" 0
uyari_bekle "mail fail → UYARIR"      "$BOZUK_MAIL" "MAİL DENETİMİ TEMİZ DEĞİL"

echo "-- SOĞUK GÖVDE: 'bilinmiyor' iyi habere çevrilmez --"
SOGUK='{"status":"degraded","db":"ok","firebase":"ok","redis":true,"workers":{"activeMission":"alive","liquidationWatcher":"alive"},"storefront":{"status":"clean","ranAt":"x"},"mail":{"status":"unknown","why":"denetim henüz koşmadı — bir sonraki çağrıda taze olur"},"season":{"status":"unknown","why":"denetim henüz koşmadı — bir sonraki çağrıda taze olur"}}'
if saglik_soguk_mu "$SOGUK"; then
  echo "   ✓ soğuk gövde TANINDI (çağıran taze okuma alır)"
else
  echo "   ✕ soğuk gövde TANINMADI — deploy soğuk okumayı 'temiz' sayar"
  hata=$((hata + 1))
fi
if saglik_soguk_mu "$TEMIZ"; then
  echo "   ✕ temiz gövde 'soğuk' sanıldı — her deploy gereksiz bekler"
  hata=$((hata + 1))
else
  echo "   ✓ temiz gövde soğuk DEĞİL"
fi

echo "-- 🔴 ESKİ KUSUR: HTTP 200'lü degraded gövde artık GEÇMİYOR --"
# Eski kapı (`curl -sf`) bu gövdeyi sessizce geçirirdi: HTTP 200 çünkü.
DEGRADED_DB='{"status":"degraded","db":"error","firebase":"ok","redis":true,"workers":{"activeMission":"alive","liquidationWatcher":"alive"},"storefront":{"status":"clean"},"mail":{"status":"ok"}}'
vaka "degraded + db error (HTTP 200) → rollback" "$DEGRADED_DB" 1

echo
if [ "$hata" -ne 0 ]; then
  echo "🔴 HEALTH HÜKMÜ NÖBETİ KIRMIZI: $hata vaka"
  exit 1
fi
echo "✅ HEALTH HÜKMÜ NÖBETİ TEMİZ — altyapı/veri ayrımı çalışıyor, soğuk gövde iyi habere çevrilmiyor"
