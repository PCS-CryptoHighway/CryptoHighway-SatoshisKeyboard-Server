#!/usr/bin/env bash
# DEPLOY HÜKÜMLERİ — `deploy.sh`in kapı mantığı (2026-08-21, genişletildi 2026-08-22)
#
# Dosya adı tarihseldir (`health-verdict`); kapsamı 2026-08-22'de ÜÇ hükme
# genişledi, çünkü üçü de aynı sebeple burada durmak zorunda: SINANABİLİRLİK.
#   1. `saglik_hukmu`            — `/health` gövdesi → rollback kararı
#   2. `deploy_giris_noktalari`  — pm2'nin koştuğu dist artefaktları (türetilmiş)
#   3. `pm2_worker_hukmu`        — pm2 süreç kanıtı (online + çökme döngüsü yok)
#
# ═══ NEDEN AYRI DOSYA ═════════════════════════════════════════════════════
# Bu mantık `deploy.sh` içinde inline yazılsaydı SINANAMAZDI: onu koşmanın
# tek yolu gerçekten deploy etmek olurdu. Kapının kendisi sınanamıyorsa
# "kapı var" demek bir iddiadır. Tek kaynak burada; `deploy.sh` source eder,
# `scripts/health-verdict-selftest.sh` sahte gövdelerle sınar.
#
# ═══ KAPATILAN KUSUR ══════════════════════════════════════════════════════
# Eski kapı `curl -sf … /health` idi. `-f` YALNIZ HTTP kodu >= 400 olunca
# başarısız olur — ama `/health` `degraded` iken **bilerek HTTP 200** döner
# (kalkanın kayıtlı tasarımı: sinyal ver, servisi düşürme). Yani
# `storefront: violations` ya da `db: error` taşıyan bir gövde deploy'u
# SESSİZCE geçiyordu: aracın başarısızlığı başarısıyla aynı şekle sahipti.
#
# ═══ AYRIM — "degraded → rollback" DA YANLIŞ OLURDU ═══════════════════════
#   ALTYAPI (db · firebase · redis · workers) kırmızı → yeni dist suçlanabilir
#     → ROLLBACK. Eski kod bu makinede ayaktaydı; geri koymak anlamlı.
#   VERİ denetimi (storefront · mail) kırmızı → bunlar VERİ durumudur, kodun
#     değil. Rollback DÜZELTMEZ; eski kod da aynı ihlali görürdü.
#     → YÜKSEK SESLE UYAR, deploy'u düşürme.
#   `unknown` = "denetim henüz koşmadı" (soğuk boot) → ne kırmızı ne yeşil.
#     Çağıran taze bir okuma almalı; bunu iyi habere çevirmek yasak.
#
# Kullanım:  saglik_hukmu "<gövde>"   → 0 = altyapı sağlam, 1 = rollback

saglik_hukmu() {
  local govde="$1"
  local kotu=0

  if [ -z "$govde" ]; then
    echo "!! HEALTH CEVAP VERMEDİ (boş gövde)"
    return 1
  fi

  # ── ALTYAPI: rollback sebepleri
  case "$govde" in
    *'"db":"ok"'*) : ;;
    *) echo "!! ALTYAPI: db OK DEĞİL"; kotu=1 ;;
  esac
  case "$govde" in
    *'"firebase":"ok"'*) : ;;
    *) echo "!! ALTYAPI: firebase OK DEĞİL"; kotu=1 ;;
  esac
  case "$govde" in
    *'"redis":true'*) : ;;
    *) echo "!! ALTYAPI: redis OK DEĞİL"; kotu=1 ;;
  esac
  # ── WORKER BEYAZ-LİSTESİ ─────────────────────────────────────────────────
  # 🔴 2026-08-22'de ÖLÇÜLDÜ VE KAPATILDI — KAPI KENDİ UYDURDUĞU DİZEYİ ARIYORDU.
  #
  # ESKİ SATIR:  *'"dead"'*|*'"stopped"'*) echo "!! ALTYAPI: bir worker ölü"
  #
  # Ama gövdeyi üreten `checkHeartbeat` (src/features/health/health.servise.ts)
  # YALNIZ dört durum doğurur: `alive` · `stale` · `missing` · `error`.
  # `dead` ve `stopped` bu sistemde HİÇ ÜRETİLMEZ — yani o case bloğu gerçek
  # bir gövdede TETİKLENEMEZDİ. Nöbeti (health-verdict-selftest.sh) ise
  # fikstürü `${TEMIZ/alive/dead}` ile UYDURUYORDU: kapı kendi kurulumunu
  # ölçüyordu ve tabii ki yeşildi. İki kör kapı aynı yöne bakıyordu.
  #
  # NEDEN ISIRIRDI: `dist/workers/run-worker.js` eksik/kırıksa activeMission
  # heartbeat'i `missing`/`stale`e düşer — ama health.controller.ts'teki
  # `liquidationOk = activeMissionWorker.ok || liquidationWatcher.ok` OR'u,
  # watcher API sürecinde (src/server.ts) koştuğu için TRUE kalır →
  # HTTP 200 + status "ok" → `== DEPLOY OK ==`. run-worker.ts'in taşıdığı
  # 15+ worker (push · campaign · leaderboard · reward · analytics ·
  # market.deployment · lfa-decay · lfa-fire · lfa-leaderboard-reward ·
  # bot-player · scheduler) SESSİZCE ölürdü.
  #
  # KARA-LİSTE DEĞİL BEYAZ-LİSTE: tek yeşil değer `"alive"`. Yarın yeni bir
  # durum dizesi ya da yeni bir worker anahtarı doğduğunda sessizce geçemez.
  # Gerçek prod gövdesiyle doğrulanmış biçim (2026-08-22, canlı okuma):
  #   "workers":{"activeMission":"alive","liquidationWatcher":"alive"}
  local w_blok w_kalan
  case "$govde" in
    *'"workers":{'*)
      w_blok="${govde#*'"workers":{'}"
      w_blok="${w_blok%%\}*}"
      if [ -z "$w_blok" ]; then
        # `all([])` TUZAĞI: boş küme "hiçbir worker kırmızı değil" DEĞİL,
        # "hiçbir worker RAPORLANMADI"dır. İkisi aynı şekle sahiptir.
        echo "!! ALTYAPI: workers bloğu BOŞ — hiçbir worker raporlanmadı"
        kotu=1
      else
        # Yeşil değerleri SİL; geriye `:` kalıyorsa alive OLMAYAN (ya da hiç
        # tanımadığımız biçimde) en az bir worker var.
        w_kalan="${w_blok//:\"alive\"/}"
        case "$w_kalan" in
          *:*)
            echo "!! ALTYAPI: worker(lar) 'alive' DEĞİL → {$w_blok}"
            kotu=1
            ;;
        esac
      fi
      ;;
    *)
      # "Bakamadım" ile "temiz" AYNI ŞEY DEĞİLDİR (bu depodaki en pahalı ders).
      echo "!! ALTYAPI: /health gövdesinde workers bloğu YOK — worker durumu OKUNAMADI"
      kotu=1
      ;;
  esac

  # ── VERİ DENETİMLERİ: rollback DEĞİL, ama sessiz de geçmez
  case "$govde" in
    *'"storefront":{"status":"clean"'*) : ;;
    *)
      echo "⚠⚠ STOREFRONT TEMİZ DEĞİL — vitrinde satılamayan ürün var."
      echo "⚠⚠ Bu bir VERİ durumu; rollback düzeltmez. /health gövdesini oku."
      ;;
  esac
  case "$govde" in
    *'"mail":{"status":"ok"'*) : ;;
    *) echo "⚠⚠ MAİL DENETİMİ TEMİZ DEĞİL — teslim hattı incelenmeli." ;;
  esac

  # ── METRİKLER: rollback DEĞİL, ama sessiz de geçmez.
  # 🔴 Dönüş değeri BİLEREK `kotu`ya KATILMAZ. Yavaş bir cron ya da eksik bir
  # ölçüm katmanı YENİ DİST'İN suçu olmayabilir ve eski kodu geri koymak
  # düzeltmez — dosyanın kendi VERİ/ALTYAPI ayrımı. Ama görünmez de kalmaz.
  metrik_hukmu "$govde" || true

  return "$kotu"
}

# ═════════════════════════════════════════════════════════════════════════════
# METRİK HÜKMÜ — "GÖZLEM pm2 + ÜÇ DİZE" DEĞİL (2026-08-22)
#
# ═══ NEDEN VAR ════════════════════════════════════════════════════════════
# `/health` gövdesi bugüne kadar ne kaç WS bağlantısı olduğunu ne de bir
# cron'un ne kadar sürdüğünü söylüyordu; deploy kapısı da bu yüzden onları
# SORAMIYORDU. Ölçüm katmanı `metrics` bloğu olarak indi; bu hüküm onu okur.
#
# ═══ 🔴 EN ÖNEMLİ DAL: BLOK YOKSA ═════════════════════════════════════════
# `metrics` bloğu HİÇ yoksa bu "metrikler temiz" DEĞİLDİR — o gövde ölçüm
# katmanını TAŞIMAYAN bir dist'ten gelmiştir (eski sürüm aktif kalmış,
# derleme eksik, ya da uç değişmiş). Yokluğu iyi habere çevirmek bu betiğin
# kendi kuralıyla yasaktır; `deploy_giris_noktalari`nin "boş liste ASLA yeşil
# değildir" dalıyla aynı sözleşme.
#
# ═══ BEYAZ-LİSTE, KARA-LİSTE DEĞİL ════════════════════════════════════════
# Tanınan cron durumları: `ok` · `slow` · `unknown` · `unmeasured`. Yarın yeni
# bir durum dizesi doğarsa SESSİZCE geçemez — "tanınmayan" dalına düşer.
# (`workers` beyaz-listesinin aynı dersi: kapı kendi uydurduğu dizeyi arıyordu
# ve gerçek durumlar sessizce geçiyordu.)
#
# Kullanım:  metrik_hukmu "<gövde>"
#   0 = ÖLÇÜLDÜ ve eşik içinde
#   2 = ÖLÇÜLDÜ ve AŞIM var (cron yavaş)
#   3 = ÖLÇÜM YOK / okunamadı / tanınmayan durum  (bilinmeyen ≠ temiz)
metrik_hukmu() {
  local govde="$1"
  local kod=0

  if [ -z "$govde" ]; then
    echo "⚠⚠ METRİK: gövde BOŞ — okuma yapılamadı."
    return 3
  fi

  case "$govde" in
    *'"metrics":'*) : ;;
    *)
      echo "⚠⚠ METRİK BLOĞU YOK — bu gövde ölçüm katmanı TAŞIMAYAN bir dist'ten geliyor."
      echo "⚠⚠ 'Metrik yok' ile 'metrikler temiz' aynı şey DEĞİLDİR. Aktif sürümü doğrula."
      return 3
      ;;
  esac

  # ── CRON SÜRESİ
  case "$govde" in
    *'"cron":{"status":"ok"'*)
      : ;;
    *'"cron":{"status":"slow"'*)
      echo "⚠⚠ CRON YAVAŞ — en yavaş iş eşiği aştı. Gövdedeki 'slowestJob' alanını oku."
      echo "⚠⚠ Bu bir PERFORMANS durumudur; rollback düzeltmeyebilir ama görmezden gelinmez."
      kod=2
      ;;
    *'"cron":{"status":"unknown"'*)
      # Taze boot: işler kayıtlı ama tik gelmedi. Ne kırmızı ne yeşil.
      echo "⚠  CRON ÖLÇÜMÜ HENÜZ BOŞ — işler kayıtlı, hiçbiri koşmadı (taze boot). Taze okuma al."
      if [ "$kod" -eq 0 ]; then kod=3; fi
      ;;
    *'"cron":{"status":"unmeasured"'*)
      echo "⚠⚠ CRON HİÇ ÖLÇÜLMÜYOR — bu bir KAPI ARIZASIDIR, sağlıklı bir hâl değil."
      echo "⚠⚠ initializeJobs() koşmamış ya da olcumlu() sarmalayıcısı sökülmüş olabilir."
      if [ "$kod" -eq 0 ]; then kod=3; fi
      ;;
    *)
      echo "⚠⚠ CRON DURUMU TANINMIYOR — beyaz-listede olmayan bir değer geldi."
      if [ "$kod" -eq 0 ]; then kod=3; fi
      ;;
  esac

  # ── WS BAĞLANTI SAYISI
  case "$govde" in
    *'"ws":{"status":"ok"'*)
      : ;;
    *'"ws":{"status":"unknown"'*)
      echo "⚠⚠ WS OKUNAMADI — soket sunucusu bu süreçte kurulmamış olabilir (0 bağlantı DEĞİL)."
      if [ "$kod" -eq 0 ]; then kod=3; fi
      ;;
    *)
      echo "⚠⚠ WS DURUMU TANINMIYOR — beyaz-listede olmayan bir değer geldi."
      if [ "$kod" -eq 0 ]; then kod=3; fi
      ;;
  esac

  # ── İSTEK GECİKMESİ (p95)
  # Bu satır BİLEREK `⚠⚠` değil `ⓘ`: bilinen, gövdede ADIYLA duran ve
  # kaynağı yazılı bir boşluktur (`scripts/metrics-rollup.ts` aynı log
  # satırlarından gerçek p95'i hesaplar). Her deploy'da yüksek sesle bağıran
  # kalıcı bir uyarı, operatöre uyarıları yok saymayı öğretir — ve o
  # sağırlaşma gerçek bir aşımı yutar.
  case "$govde" in
    *'"request":{"status":"unmeasured"'*)
      echo "ⓘ  p95 istek gecikmesi süreç içinde ölçülmüyor → 'npx tsx scripts/metrics-rollup.ts'"
      ;;
    *'"request":{"status":"ok"'*) : ;;
    *)
      echo "⚠⚠ İSTEK METRİĞİ DURUMU TANINMIYOR — beyaz-listede olmayan bir değer geldi."
      if [ "$kod" -eq 0 ]; then kod=3; fi
      ;;
  esac

  if [ "$kod" -eq 0 ]; then
    echo "   ✓ metrikler: cron eşik içinde, WS okunabiliyor"
  fi
  return "$kod"
}

# Gövde soğuk mu (denetimler henüz koşmamış)? Çağıran taze okuma almalı.
saglik_soguk_mu() {
  case "$1" in
    *'denetim henüz koşmadı'*) return 0 ;;
    *) return 1 ;;
  esac
}

# ═════════════════════════════════════════════════════════════════════════════
# ARTEFAKT HÜKMÜ — "KAPI, DENETLEMEDİĞİ ŞEYİ DENETLİYOR SANIYORDU" (2026-08-22)
#
# ÖLÇÜLDÜ: `deploy.sh` build sonrası `test -f dist/app.js`, aktivasyonda ise
# `[ ! -f dist.new/app.js ]` bakıyordu. Ama pm2'nin GERÇEKTEN koştuğu giriş
# noktaları başka (package.json):
#     "start:api":    "node dist/server.js"
#     "start:worker": "node dist/workers/run-worker.js"
# `app.js` yalnız Express uygulamasını export eder; onu `server.js` require
# eder. Yani `dist/workers/run-worker.js` hiç üretilmemiş olsa bile kapı
# YEŞİLDİ — ve `/health`in worker OR mantığı (yukarı bak) sessizliği
# tamamlıyordu: iki bağımsız kapı aynı yöne kör.
#
# 🔴 DOSYA ADLARI BURAYA ELLE YAZILMAZ. Elle yazılsaydı kapı KENDİ KURULUMUNU
# ölçerdi: package.json'daki giriş noktası değişince kapı eski adı doğrular,
# yeşil kalır, prod ölür. Liste `start:*` script'lerinden TÜRETİLİR.
#
# `deploy_giris_noktalari [repo-kökü]` → satır satır `dist/...js` yolları
#   exit 3 = TÜRETİLEMEDİ (VAKUM: boş liste "denetlenecek şey yok" DEĞİL)
deploy_giris_noktalari() {
  local kok="${1:-.}"
  KOK="$kok" node -e '
const fs = require("fs");
let paket;
try { paket = JSON.parse(fs.readFileSync(process.env.KOK + "/package.json", "utf8")); }
catch (e) { process.exit(3); }
const s = paket.scripts || {};
const yollar = Object.keys(s)
  .filter(k => /^start:/.test(k))
  .map(k => (String(s[k]).match(/dist\/[A-Za-z0-9_.\/-]+\.js/) || [])[0])
  .filter(Boolean);
// VAKUM: boş liste "türetme çalıştı, sonuç yok" ile "türetme HİÇ çalışmadı"yı
// aynı şekle sokar. Boş liste ASLA yeşil değildir.
if (yollar.length === 0) process.exit(3);
process.stdout.write(Array.from(new Set(yollar)).join("\n"));
'
}

# `deploy_giris_noktasi <script-anahtarı> [repo-kökü]` → tek `dist/...js` yolu
#   exit 3 = anahtar yok / okunamadı · exit 4 = anahtarda dist yolu yok
deploy_giris_noktasi() {
  local anahtar="$1" kok="${2:-.}"
  ANAHTAR="$anahtar" KOK="$kok" node -e '
const fs = require("fs");
let paket;
try { paket = JSON.parse(fs.readFileSync(process.env.KOK + "/package.json", "utf8")); }
catch (e) { process.exit(3); }
const v = (paket.scripts || {})[process.env.ANAHTAR];
if (!v) process.exit(3);
const m = String(v).match(/dist\/[A-Za-z0-9_.\/-]+\.js/);
if (!m) process.exit(4);
process.stdout.write(m[0]);
'
}

# `deploy_artefakt_dogrula <dizin> [repo-kökü]` → 0 hepsi var, 1 eksik/türetilemedi
# <dizin> hem `dist` (Mac build sonrası) hem `dist.new` (sunucu aktivasyonu)
# olabilir: türetilen yollardaki `dist/` öneki bu dizinle değiştirilir.
deploy_artefakt_dogrula() {
  local dizin="$1" repo="${2:-.}"
  local giris="" rc=0 eksik=0 yol hedef
  giris="$(deploy_giris_noktalari "$repo")" || rc=$?
  if [ "$rc" -ne 0 ] || [ -z "$giris" ]; then
    echo "!! ARTEFAKT KAPISI: package.json'dan start:* giriş noktası TÜRETİLEMEDİ (rc=$rc)"
    echo "!! Boş liste 'denetlenecek dosya yok' DEĞİLDİR — kapı kırmızıya düşer."
    return 1
  fi
  while IFS= read -r yol; do
    [ -n "$yol" ] || continue
    hedef="$dizin/${yol#dist/}"
    if [ -f "$hedef" ]; then
      echo "   ✓ artefakt: $hedef"
    else
      echo "!! ARTEFAKT EKSİK: $hedef — package.json bu dosyayı \"$yol\" olarak koşuyor"
      eksik=1
    fi
  done <<< "$giris"
  return "$eksik"
}

# ═════════════════════════════════════════════════════════════════════════════
# PM2 SÜREÇ KANITI — HEARTBEAT TEK BAŞINA YETMEZ (2026-08-22)
#
# `/health` worker sorusunu `activeMissionWorker.ok || liquidationWatcher.ok`
# ile cevaplıyor ve watcher API sürecinde koşuyor. Yani worker süreci hiç
# ayağa kalkmasa bile o OR true kalabilir. Heartbeat DOLAYLI bir kanıttır;
# süreç tablosu DOĞRUDAN kanıttır. İkisi birlikte sorulur.
#
# 🔴 SÜREÇ ADI BURAYA YAZILMAZ. pm2'nin kendi listesinde, package.json'dan
# TÜRETİLEN script yoluyla eşleştirilir — aksi hâlde kapı yine kendi
# kurulumunu ölçerdi (sabit "cryptohighway-worker" adı değişse kapı susardı).
#
# `pm2_surec_ozeti "<jlist JSON>" "<dist/…js>"` → "<ad> <status> <restart_time>"
#   exit 3 = liste okunamadı ya da BOŞ · exit 4 = o yolu koşan süreç YOK
pm2_surec_ozeti() {
  local jlist="$1" hedef="$2"
  JLIST="$jlist" HEDEF="$hedef" node -e '
const ham = process.env.JLIST || "";
const bas = ham.indexOf("[");
if (bas < 0) process.exit(3);
let liste;
try { liste = JSON.parse(ham.slice(bas)); } catch (e) { process.exit(3); }
// VAKUM: boş süreç listesi "hiçbir süreç kırmızı değil" DEĞİL, "pm2 hiçbir
// şey bilmiyor"dur — `all([])` bu depoda bir oturumda dört kez yalan söyledi.
if (!Array.isArray(liste) || liste.length === 0) process.exit(3);
const hedef = process.env.HEDEF;
const p = liste.find(s => {
  const env = s.pm2_env || {};
  const yol = String(env.pm_exec_path || s.pm_exec_path || "");
  return yol === hedef || yol.endsWith("/" + hedef);
});
if (!p) process.exit(4);
const env = p.pm2_env || {};
const rt = env.restart_time === undefined ? -1 : Number(env.restart_time);
process.stdout.write([p.name || env.name || "?", env.status || "?", rt].join(" "));
'
}

# `pm2_worker_hukmu "<jlist>" "<dist/…js>" [taban_restart_time]`
#   0 = süreç online (ve verilen tabana göre yeniden başlamamış)
#   1 = kırmızı (yok · online değil · pencerede çökme döngüsü)
# Taban verilmezse yalnız `online` sorulur.
pm2_worker_hukmu() {
  local jlist="$1" hedef="$2" taban="${3:-}"
  local ozet="" rc=0 ad="" durum="" restart="" kotu=0
  ozet="$(pm2_surec_ozeti "$jlist" "$hedef")" || rc=$?
  if [ "$rc" -eq 3 ]; then
    echo "!! PM2: süreç listesi OKUNAMADI ya da BOŞ — worker kanıtı YOK"
    return 1
  fi
  if [ "$rc" -eq 4 ]; then
    echo "!! PM2: '$hedef' koşan süreç YOK — worker hiç ayağa kalkmamış"
    return 1
  fi
  if [ "$rc" -ne 0 ]; then
    echo "!! PM2: süreç özeti alınamadı (rc=$rc)"
    return 1
  fi
  read -r ad durum restart <<< "$ozet" || true
  if [ -z "${durum:-}" ]; then
    echo "!! PM2: süreç özeti BOŞ döndü — kanıt yok"
    return 1
  fi
  if [ "$durum" != "online" ]; then
    echo "!! PM2: $ad durumu '$durum' (online DEĞİL) — $hedef koşmuyor"
    kotu=1
  fi
  if [ -n "$taban" ] && [ "$taban" != "-" ]; then
    if [ "$restart" -gt "$taban" ]; then
      # Çökme döngüsü: süreç AYAĞA KALKTI ama pencerede tekrar öldü.
      # ecosystem.config.js `min_uptime`/`restart_delay` ile bu 5-15sn'de görünür.
      echo "!! PM2: $ad pencerede $((restart - taban)) kez YENİDEN BAŞLADI (taban $taban → $restart) — çökme döngüsü"
      kotu=1
    fi
  fi
  if [ "$kotu" -eq 0 ]; then
    echo "   ✓ pm2 $ad: online, restart_time $restart"
  fi
  return "$kotu"
}
