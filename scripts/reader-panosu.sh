#!/usr/bin/env bash
#
# READER PANOSU — "bende ne bekliyor" sorusunu ÖLÇEREK cevaplar.
#
# ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
# `READER_RUNBOOK.md`in "ÖZET — bir bakışta" tablosu bir DURUM CÜMLESİYDİ ve
# bayatladı: 17 Ağustos'ta yazıldı, sonraki dört kalem (4f/4g/4h/4i) hiç
# girmedi, ve "en acil" satırı da eskidi. Aynı hata `LAUNCH_FLAGS_RUNBOOK`ta
# da vardı ve orada da ölçümle değiştirildi.
#
# Bir belge, durumu YAZDIĞI anda bayatlamaya başlar. Bu betik yazmaz — SORAR:
# DNS'e, prod `/health`e, App Store Connect'e, git'e. Cevaplanamayan kalemi
# "senin kararın" diye işaretler; uydurmaz.
#
# ⚠ SALT-OKUR. Hiçbir şeyi değiştirmez, hiçbir yere yazmaz.
#
# KULLANIM:
#   bash scripts/reader-panosu.sh
#
set -uo pipefail
cd "$(dirname "$0")/.."

ALAN="cryptohighway.app"
API="https://api.$ALAN"
ASC_ENV="$HOME/Documents/CryptoHighwayIOS/scripts/.asc-auth.env"

SIMDI=(); BEKLER=(); CEVAP=(); OLCULEMEDI=()

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  READER PANOSU — $(date -u +%Y-%m-%d\ %H:%MZ)"
echo "═══════════════════════════════════════════════════════════"

# ── 1. E-POSTA OMURGASI (§4e) — dig ile ölçülür
MX=$(dig +short MX "$ALAN" 2>/dev/null | head -1)
SPF=$(dig +short TXT "$ALAN" 2>/dev/null | grep -i "v=spf1" | head -1)
DMARC=$(dig +short TXT "_dmarc.$ALAN" 2>/dev/null | head -1)
DKIM=""
for s in google default selector1 selector2 k1 s1 mail; do
  r=$(dig +short TXT "$s._domainkey.$ALAN" 2>/dev/null | head -1)
  [ -n "$r" ] && DKIM="$s"
done

echo ""
echo "▸ E-POSTA OMURGASI (§4e)"
[ -n "$MX" ] && echo "   ✅ MX var" || { echo "   🔴 MX YOK"; SIMDI+=("§4e · GoDaddy DNS → MX kaydı ekle (support@ mail ALAMIYOR)"); }
[ -n "$SPF" ] && echo "   ✅ SPF var: ${SPF:0:60}" || { echo "   🔴 SPF YOK"; SIMDI+=("§4e · GoDaddy DNS → SPF (TXT) ekle"); }
if [ -n "$DKIM" ]; then
  echo "   ✅ DKIM var (seçici: $DKIM)"
else
  echo "   🔴 DKIM YOK"
  SIMDI+=("§4e · DKIM kaydı ekle — DMARC 'quarantine' iken DKIM'siz mail KARANTİNAYA gider")
fi
if [ -n "$SPF" ] && ! echo "$SPF" | grep -qi "google\|_spf.google"; then
  echo "   ⚠  SPF Gmail'i KAPSAMIYOR — mail Gmail SMTP'den gidiyor (SMTP_USER)."
  echo "      'SPF var' ≠ 'SPF doğru': gönderen sunucu yetkili değilse hizalama düşer."
  SIMDI+=("§4e · SPF'e Gmail'i ekle (include:_spf.google.com) YA DA gönderimi alan-adı SMTP'sine taşı")
fi
echo "   ℹ  DMARC: ${DMARC:0:70}"

# ── 2. PROD SAĞLIK (§4g · §4h)
echo ""
echo "▸ PROD (§4g · §4h)"
HEALTH=$(curl -s --max-time 10 "$API/health" 2>/dev/null || true)
if [ -z "$HEALTH" ]; then
  echo "   🔴 ÖLÇÜLEMEDİ: /health cevap vermedi"
  OLCULEMEDI+=("prod /health erişilemedi — sunucu ayakta mı?")
else
  ST=$(echo "$HEALTH" | python3 -c "import json,sys;print(json.load(sys.stdin).get('status','?'))" 2>/dev/null || echo "?")
  APPLE=$(echo "$HEALTH" | python3 -c "import json,sys;print(json.load(sys.stdin).get('apple',{}).get('env','?'))" 2>/dev/null || echo "?")
  STORE=$(echo "$HEALTH" | python3 -c "import json,sys;print(json.load(sys.stdin).get('storefront',{}).get('status','?'))" 2>/dev/null || echo "?")
  echo "   ℹ  status=$ST · storefront=$STORE · apple.env=$APPLE"
  [ "$ST" = "ok" ] && echo "   ✅ sağlık ok" || { echo "   🔴 sağlık '$ST'"; SIMDI+=("prod /health '$ST' — bana söyle"); }
  if [ "$APPLE" = "sandbox" ]; then
    echo "   ⏳ APPLE_IAP=sandbox — BUGÜN DOĞRU (TestFlight sandbox'tır)"
    BEKLER+=("§4g · App Store YAYIN GÜNÜ: APPLE_IAP=production yap. Şimdi değil.")
  fi
fi

# Deploy farkı: son sunucu commit'i ne zaman
SON=$(git log -1 --pretty="%h %cr — %s" 2>/dev/null | cut -c1-72)
echo "   ℹ  son sunucu commit'i: $SON"
if [ -f dist/features/leverage/activeMission/activeMission.service.js ]; then
  grep -q "bulkClose.alreadyClosed" dist/features/leverage/activeMission/activeMission.service.js 2>/dev/null \
    && echo "   ✅ yerel dist güncel" || echo "   ℹ  yerel dist eski (deploy build'i üretir)"
fi
echo "   🔴 PROD'DA DÜZELTMELERİN OLUP OLMADIĞI BURADAN ÖLÇÜLEMEZ (SSH ister)"
SIMDI+=("§4h · bash deploy.sh  → sonra doğrulama komutu §4h'de yazılı")

# ── 3. APP STORE (build · inceleme)
echo ""
echo "▸ APP STORE"
if [ -f "$ASC_ENV" ]; then
  # shellcheck disable=SC1090
  set -a; . "$ASC_ENV"; set +a
  ASC=$(npx tsx scripts/asc-app-status.ts 2>/dev/null || true)
  if [ -n "$ASC" ]; then
    echo "$ASC" | grep -E "SÜRÜMLER|^  1\.|İNCELEMEDEKİ|build 2" | head -5 | sed 's/^/   /'
    INC=$(echo "$ASC" | grep "İNCELEMEDEKİ BUILD" | grep -oE "[0-9]+" | head -1)
    SON_B=$(echo "$ASC" | grep -oE "build [0-9]+" | head -1 | grep -oE "[0-9]+")
    if [ -n "$INC" ] && [ -n "$SON_B" ] && [ "$INC" != "$SON_B" ]; then
      echo "   ⚠  İncelemede $INC, TestFlight'ta $SON_B — yeni build incelemeye OTOMATİK girmez"
      CEVAP+=("İncelemeye build $SON_B alınsın mı? (ASC → App Store → Build seç)")
    fi
  else
    OLCULEMEDI+=("ASC sorgusu koşmadı")
  fi
else
  echo "   ⏭  ASC auth dosyası yok — atlandı"
  OLCULEMEDI+=("ASC auth ($ASC_ENV) bulunamadı")
fi

# ── 4. CEVAP BEKLEYEN KARARLAR (ölçülemez — senin sözün)
CEVAP+=("§4i · ULTIMATE_MASTER'ın 'P1X Multiplier' statı: (A) işlensin (B) gösterimden kalksın")
CEVAP+=("§3 K1 · Ultimate \$44.99 yapısı: (a) satıştan kalk (b) Gold düşür (c) destekçi (d) dokunma")
CEVAP+=("Daily Challenge hedefleri (50-100) zorlaştı — kalibrasyon istiyor musun? (veto hakkın)")

# ── ÇIKTI
echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  🔴 ŞİMDİ YAPILACAK (${#SIMDI[@]})"
for x in "${SIMDI[@]:-}"; do [ -n "$x" ] && echo "     • $x"; done
echo ""
echo "  ⏳ SIRASI GELİNCE (${#BEKLER[@]})"
for x in "${BEKLER[@]:-}"; do [ -n "$x" ] && echo "     • $x"; done
echo ""
echo "  ⚖ SENİN CEVABIN (${#CEVAP[@]}) — tek cümle yeter"
for x in "${CEVAP[@]:-}"; do [ -n "$x" ] && echo "     • $x"; done
if [ "${#OLCULEMEDI[@]}" -gt 0 ]; then
  echo ""
  echo "  ❓ ÖLÇÜLEMEDİ (${#OLCULEMEDI[@]}) — 'sorun yok' DEMEK DEĞİL"
  for x in "${OLCULEMEDI[@]:-}"; do [ -n "$x" ] && echo "     • $x"; done
fi
echo "═══════════════════════════════════════════════════════════"
echo ""
