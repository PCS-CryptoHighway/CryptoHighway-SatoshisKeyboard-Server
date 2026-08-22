#!/usr/bin/env bash
# DEPLOY HÜKÜM NÖBETİ — kapıların kendisi sınanır (2026-08-21, genişletildi 2026-08-22)
#
# "Kapı var" bir iddiadır; iddiasını doğrulamayan kapı yoktur. Bu nöbet
# `scripts/lib/health-verdict.sh`teki ÜÇ hükmü sınar:
#   1. `saglik_hukmu`            — gerçek `/health` gövdeleriyle
#   2. `deploy_artefakt_dogrula` — sahte bir dist ağacıyla
#   3. `pm2_worker_hukmu`        — sahte bir `pm2 jlist` çıktısıyla
#
# ═══ 2026-08-22 — BU NÖBET KENDİ KURULUMUNU ÖLÇÜYORDU ═════════════════════
# Buradaki `vaka "worker dead → rollback" "${TEMIZ/alive/dead}"` satırı
# YEŞİLDİ ve HİÇBİR ŞEY ölçmüyordu: `checkHeartbeat`
# (src/features/health/health.servise.ts) `dead` diye bir durum ÜRETMİYOR.
# Nöbet, kapının aradığı uydurma dizeyi fikstürde kendisi kuruyordu — iki
# taraf da aynı hayali paylaşıyordu, ve gerçek `stale`/`missing` durumları
# kapıdan SESSİZCE geçiyordu.
#
# Bu yüzden worker vakaları artık FİKSTÜRDEN DEĞİL KAYNAKTAN doğar:
# anahtarlar health.controller.ts'in `workers:` bloğundan, durum dizeleri
# `checkHeartbeat`in `as const` literallerinden okunur. Kaynak değişirse
# vaka listesi kendiliğinden değişir; fikstür sessizce bayatlayamaz.
#
# Çıkış kodu: bir vaka bile yanlış hüküm verirse 1.
set -uo pipefail

KOK="$(cd "$(dirname "$0")/.." && pwd)"
. "$KOK/scripts/lib/health-verdict.sh"

CONTROLLER="$KOK/src/features/health/health.controller.ts"
SERVIS="$KOK/src/features/health/health.servise.ts"

# Gerçek prod gövdesiyle biçim doğrulanmıştır (2026-08-22 canlı okuma,
# https://api.cryptohighway.app/health): anahtar adları ve `"alive"` yazımı
# birebir buradan alınmıştır.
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

# Genel exit-kodu vakası (artefakt + pm2 hükümleri için).
bekle_exit() {
  local ad="$1" beklenen="$2"; shift 2
  local cikti gercek
  cikti=$("$@" 2>&1)
  gercek=$?
  if [ "$gercek" -ne "$beklenen" ]; then
    echo "   ✕ $ad — beklenen exit $beklenen, gerçek $gercek"
    echo "     çıktı: ${cikti:-<boş>}"
    hata=$((hata + 1))
  else
    echo "   ✓ $ad (exit $gercek)"
  fi
}

kirmizi() {  # koşulsuz hata kaydı
  echo "   ✕ $1"
  hata=$((hata + 1))
}

echo "== DEPLOY HÜKÜM NÖBETİ =="

# 🔴 VAKUM: temiz gövde GEÇMELİ. Geçmezse aşağıdaki her "yakaladı" anlamsız.
vaka "VAKUM: temiz gövde geçer" "$TEMIZ" 0

echo "-- ALTYAPI: rollback sebepleri --"
vaka "db error → rollback"        "${TEMIZ/\"db\":\"ok\"/\"db\":\"error\"}"                 1
vaka "firebase error → rollback"  "${TEMIZ/\"firebase\":\"ok\"/\"firebase\":\"error\"}"     1
vaka "redis false → rollback"     "${TEMIZ/\"redis\":true/\"redis\":false}"                 1
vaka "boş gövde → rollback"       ""                                                        1

echo "-- WORKER: vakalar KAYNAKTAN türetilir (fikstür uydurmaz) --"
# ── Fikstür sürüklenme koruması ────────────────────────────────────────────
# Anahtarlar health.controller.ts SEMBOL `workers:` bloğundan okunur.
worker_anahtarlari() {
  awk '
    /^[[:space:]]*workers: \{/ { icinde = 1; next }
    icinde && /^[[:space:]]*\},/ { exit }
    icinde && /^[[:space:]]*[A-Za-z_]+:/ {
      k = $0; sub(/^[[:space:]]+/, "", k); sub(/:.*$/, "", k); print k
    }
  ' "$CONTROLLER"
}
# Durum dizeleri health.servise.ts SEMBOL `checkHeartbeat` gövdesinden okunur.
# (Dosyanın başka yerlerinde de `status: '…' as const` var — season/apple —
#  bu yüzden yalnız fonksiyon gövdesi taranır.)
worker_durumlari() {
  awk '
    /^async function checkHeartbeat/ { icinde = 1 }
    icinde { print }
    icinde && /^\}/ { exit }
  ' "$SERVIS" | grep -oE "status: '[a-z]+' as const" | sed -E "s/.*'([a-z]+)'.*/\1/" | sort -u
}

ANAHTARLAR="$(worker_anahtarlari)"
DURUMLAR="$(worker_durumlari)"
ANAHTAR_SAY=$(printf '%s\n' "$ANAHTARLAR" | grep -c . || true)
DURUM_SAY=$(printf '%s\n' "$DURUMLAR" | grep -c . || true)

# 🔴 VAKUM: kaynaktan okuma BOŞ dönerse döngü sıfır kez koşar ve nöbet
# "0 başarısız" diye YEŞİL biter. Boş küme burada kırmızıdır.
if [ "$ANAHTAR_SAY" -lt 1 ] || [ "$DURUM_SAY" -lt 2 ]; then
  kirmizi "KAYNAK OKUNAMADI — worker anahtarı=$ANAHTAR_SAY, durum=$DURUM_SAY (beklenen ≥1 ve ≥2)"
  kirmizi "  $CONTROLLER / $SERVIS biçimi değişmiş olabilir; vakalar TÜRETİLEMEDİ."
else
  echo "   · kaynaktan: anahtar [$(echo "$ANAHTARLAR" | tr '\n' ' ')] durum [$(echo "$DURUMLAR" | tr '\n' ' ')]"
  if ! echo "$DURUMLAR" | grep -qx "alive"; then
    kirmizi "checkHeartbeat artık 'alive' üretmiyor — beyaz-listenin yeşil değeri kaynakta YOK"
  fi
  for anahtar in $ANAHTARLAR; do
    # Fikstür bu anahtarı gerçekten taşıyor mu? Taşımıyorsa aşağıdaki
    # ikamelerin hepsi NO-OP olur ve vaka hiçbir şey ölçmez.
    case "$TEMIZ" in
      *"\"$anahtar\":\"alive\""*) : ;;
      *) kirmizi "FİKSTÜR BAYAT — TEMIZ gövdesinde \"$anahtar\":\"alive\" YOK" ; continue ;;
    esac
    for durum in $DURUMLAR; do
      govde="${TEMIZ/\"$anahtar\":\"alive\"/\"$anahtar\":\"$durum\"}"
      if [ "$durum" = "alive" ]; then
        vaka "worker $anahtar=$durum → geçer" "$govde" 0
      else
        vaka "worker $anahtar=$durum → rollback" "$govde" 1
      fi
    done
  done
fi

# BEYAZ-LİSTE KANITI: bugün var olmayan, YARIN doğabilecek bir durum dizesi.
# (Kara-liste olsaydı bu vaka yeşil geçerdi — eski `dead`/`stopped` deseni
#  tam olarak böyle çalışıyordu: listede olmayan her şey sessizce geçiyordu.)
vaka "worker HİÇ TANINMAYAN durum → rollback" \
     "${TEMIZ/\"activeMission\":\"alive\"/\"activeMission\":\"yarin-dogacak-bir-durum\"}" 1
vaka "workers bloğu BOŞ → rollback" \
     '{"status":"ok","db":"ok","firebase":"ok","redis":true,"workers":{},"storefront":{"status":"clean"},"mail":{"status":"ok"}}' 1
vaka "workers bloğu YOK → rollback" \
     '{"status":"ok","db":"ok","firebase":"ok","redis":true,"storefront":{"status":"clean"},"mail":{"status":"ok"}}' 1

echo "-- VERİ denetimleri: rollback DEĞİL, ama sessiz de değil --"
BOZUK_VITRIN="${TEMIZ/\"storefront\":\{\"status\":\"clean\"/\"storefront\":\{\"status\":\"violations\"}"
vaka       "storefront violations → rollback YOK" "$BOZUK_VITRIN" 0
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

# ═════════════════════════════════════════════════════════════════════════════
echo "-- ARTEFAKT KAPISI: pm2'nin KOŞTUĞU dosyalar sorulur --"
# Kapı `dist/app.js`e bakıyordu; pm2 `dist/server.js` + `dist/workers/run-worker.js`
# koşuyor. Aşağıdaki vakalar bu türetmeyi ve eksik-dosya hükmünü sınar.

GIRISLER="$(deploy_giris_noktalari "$KOK")"
GIRIS_RC=$?
if [ "$GIRIS_RC" -ne 0 ] || [ -z "$GIRISLER" ]; then
  kirmizi "package.json'dan start:* giriş noktası TÜRETİLEMEDİ (rc=$GIRIS_RC)"
else
  echo "   · türetilen giriş noktaları: $(echo "$GIRISLER" | tr '\n' ' ')"
  for zorunlu in dist/server.js dist/workers/run-worker.js; do
    if echo "$GIRISLER" | grep -qx "$zorunlu"; then
      echo "   ✓ türetmede $zorunlu var"
    else
      kirmizi "türetmede $zorunlu YOK — package.json start:* değişmiş olabilir"
    fi
  done
  # ── ecosystem.config.js ile ÇAPRAZ KONTROL ────────────────────────────────
  # Artefakt kapısı package.json'dan türetiyor; pm2 ise ecosystem'deki
  # `script:` yollarını koşuyor. İkisi ayrışırsa kapı YİNE denetlemediği
  # şeyi denetliyor sanır. Ayrışma bir SİNYALDİR, sessiz geçmez.
  EKO="$KOK/ecosystem.config.js"
  if [ ! -f "$EKO" ]; then
    kirmizi "ecosystem.config.js YOK — pm2 script yolları doğrulanamadı"
  else
    EKO_YOLLAR="$(grep -oE "script: '[^']+'" "$EKO" | sed -E "s/script: '([^']+)'/\1/" | sort -u)"
    if [ -z "$EKO_YOLLAR" ]; then
      kirmizi "ecosystem.config.js'te `script:` yolu okunamadı (biçim değişmiş)"
    else
      for y in $EKO_YOLLAR; do
        if echo "$GIRISLER" | grep -qx "$y"; then
          echo "   ✓ ecosystem '$y' ↔ package.json start:* eşleşiyor"
        else
          kirmizi "ecosystem '$y' package.json start:* içinde YOK — kapı yanlış artefaktı doğrular"
        fi
      done
    fi
  fi
fi

# Sahte bir dist ağacı: gerçek prod'a dokunmadan MUTASYON yapılır.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/repo" "$TMP/dist/workers"
cat > "$TMP/repo/package.json" <<'JSON'
{ "name": "sahte", "scripts": {
  "start:api": "node dist/server.js",
  "start:worker": "node dist/workers/run-worker.js",
  "build": "tsc"
} }
JSON
: > "$TMP/dist/app.js"
: > "$TMP/dist/server.js"
: > "$TMP/dist/workers/run-worker.js"
bekle_exit "artefaktların HEPSİ var → geçer" 0 deploy_artefakt_dogrula "$TMP/dist" "$TMP/repo"

# 🔴 KALEMİN İSTEDİĞİ MUTASYON — prod'a dokunmadan:
# run-worker.js silinir; ESKİ kapı (`test -f dist/app.js`) bunu GÖREMEZDİ.
rm -f "$TMP/dist/workers/run-worker.js"
bekle_exit "run-worker.js SİLİNDİ → kırmızı" 1 deploy_artefakt_dogrula "$TMP/dist" "$TMP/repo"
: > "$TMP/dist/workers/run-worker.js"
rm -f "$TMP/dist/server.js"
bekle_exit "server.js SİLİNDİ → kırmızı" 1 deploy_artefakt_dogrula "$TMP/dist" "$TMP/repo"
: > "$TMP/dist/server.js"

# VAKUM: `start:*` hiç yoksa "denetlenecek dosya yok" diye YEŞİL geçilemez.
mkdir -p "$TMP/bos"
echo '{ "name": "bos", "scripts": { "build": "tsc" } }' > "$TMP/bos/package.json"
bekle_exit "start:* YOK (boş küme) → kırmızı" 1 deploy_artefakt_dogrula "$TMP/dist" "$TMP/bos"
mkdir -p "$TMP/yok"
bekle_exit "package.json YOK → kırmızı" 1 deploy_artefakt_dogrula "$TMP/dist" "$TMP/yok"

# ═════════════════════════════════════════════════════════════════════════════
echo "-- PM2 SÜREÇ KANITI: heartbeat DOLAYLI, süreç tablosu DOĞRUDAN --"
# Fikstür biçimi `pm2 jlist` çıktısındandır: her kayıt `name` + `pm2_env`
# (`pm_exec_path` · `status` · `restart_time`) taşır. Yol eşleşmesi
# package.json'dan TÜRETİLEN göreli yolun sonekiyle yapılır.
WJS='dist/workers/run-worker.js'
JL_ONLINE='[{"name":"cryptohighway","pm2_env":{"pm_exec_path":"/home/ubuntu/CryptoHighwayServer/dist/server.js","status":"online","restart_time":12}},{"name":"cryptohighway-worker","pm2_env":{"pm_exec_path":"/home/ubuntu/CryptoHighwayServer/dist/workers/run-worker.js","status":"online","restart_time":7}}]'

bekle_exit "worker online, taban yok → geçer"        0 pm2_worker_hukmu "$JL_ONLINE" "$WJS"
bekle_exit "worker online, restart_time SABİT → geçer" 0 pm2_worker_hukmu "$JL_ONLINE" "$WJS" 7
bekle_exit "worker pencerede YENİDEN BAŞLADI → kırmızı" 1 pm2_worker_hukmu "$JL_ONLINE" "$WJS" 5
bekle_exit "worker 'errored' → kırmızı" 1 pm2_worker_hukmu "${JL_ONLINE/\"status\":\"online\",\"restart_time\":7/\"status\":\"errored\",\"restart_time\":7}" "$WJS" 7
bekle_exit "worker 'stopped' → kırmızı" 1 pm2_worker_hukmu "${JL_ONLINE/\"status\":\"online\",\"restart_time\":7/\"status\":\"stopped\",\"restart_time\":7}" "$WJS" 7
# API ayakta ama worker süreci hiç YOK — `/health` bunu HTTP 200 ile saklıyordu.
JL_APISIZ='[{"name":"cryptohighway","pm2_env":{"pm_exec_path":"/home/ubuntu/CryptoHighwayServer/dist/server.js","status":"online","restart_time":12}}]'
bekle_exit "worker süreci pm2'de YOK → kırmızı" 1 pm2_worker_hukmu "$JL_APISIZ" "$WJS"
# 🔴 VAKUM: boş liste "hiçbir süreç kırmızı değil" DEĞİL.
bekle_exit "pm2 listesi BOŞ → kırmızı"        1 pm2_worker_hukmu '[]' "$WJS"
bekle_exit "pm2 çıktısı OKUNAMADI → kırmızı"  1 pm2_worker_hukmu 'pm2: command not found' "$WJS"

echo
if [ "$hata" -ne 0 ]; then
  echo "🔴 DEPLOY HÜKÜM NÖBETİ KIRMIZI: $hata vaka"
  exit 1
fi
echo "✅ DEPLOY HÜKÜM NÖBETİ TEMİZ — worker beyaz-listesi kaynaktan türetildi, artefakt kapısı pm2'nin koştuğu dosyaları soruyor, pm2 kanıtı boş listeyi yeşil saymıyor"
