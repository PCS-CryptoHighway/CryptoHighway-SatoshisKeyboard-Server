#!/usr/bin/env bash
# HEALTH HÜKMÜ — `/health` gövdesini okuyup deploy kararını verir (2026-08-21)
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
  case "$govde" in
    *'"dead"'*|*'"stopped"'*) echo "!! ALTYAPI: bir worker ölü"; kotu=1 ;;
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

  return "$kotu"
}

# Gövde soğuk mu (denetimler henüz koşmamış)? Çağıran taze okuma almalı.
saglik_soguk_mu() {
  case "$1" in
    *'denetim henüz koşmadı'*) return 0 ;;
    *) return 1 ;;
  esac
}
