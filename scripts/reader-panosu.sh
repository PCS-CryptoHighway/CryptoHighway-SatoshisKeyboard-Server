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
# 🔴 GÖNDEREN SAĞLAYICI **SORULUR**, VARSAYILMAZ (2026-08-26'da düzeltildi).
#
# Buradaki eski kod sabit bir cümle basıyordu: "mail Gmail SMTP'den gidiyor
# (SMTP_USER)" — ve `SMTP_HOST`a HİÇ SORMUYORDU. Prod'a sorulunca çürüdü:
#   SMTP_HOST : smtpout.secureserver.net    ← Gmail DEĞİL
#   SPF       : v=spf1 include:secureserver.net -all   ← gönderen TAM kapsanıyor
# Yani gönderim çoktan alan-adı SMTP'sine taşınmıştı ve pano hâlâ Gmail
# sanıyordu. Sonuç: Reader'a **olmayan bir iş** 🔴 diye gösteriliyordu.
#
# Ders: bir pano teşhis basıyorsa, teşhisin girdisini ÖLÇMEK zorundadır.
# Sabit varsayım taşıyan pano, ölçüm aracı değil bir HATIRLATMA notudur.
SMTP_HOST_PROD=$(ssh -o BatchMode=yes -o ConnectTimeout=8 \
  -i "$HOME/.ssh/cryptohighway-server.pem" ubuntu@api.cryptohighway.app \
  'grep -m1 "^SMTP_HOST=" /home/ubuntu/CryptoHighwayServer/.env 2>/dev/null | cut -d= -f2-' \
  2>/dev/null | tr -d '"'"'"' \r' || true)

if [ -z "$SMTP_HOST_PROD" ]; then
  echo "   ❓ SMTP_HOST okunamadı (SSH?) — gönderen sağlayıcı ÖLÇÜLEMEDİ"
  OLCULEMEDI+=("§4e · prod SMTP_HOST okunamadı — SPF hizası hükmü VERİLEMEZ, 'sorun yok' DEĞİL")
else
  echo "   ℹ  gönderen: $SMTP_HOST_PROD"
  # SPF, gönderen sağlayıcının kök alanını içeriyor mu?
  SAGLAYICI_KOK=$(echo "$SMTP_HOST_PROD" | awk -F. '{if (NF>=2) print $(NF-1)"."$NF; else print $0}')
  if echo "$SPF" | grep -qi "$SAGLAYICI_KOK"; then
    echo "   ✅ SPF gönderen sağlayıcıyı KAPSIYOR ($SAGLAYICI_KOK) — hiza tam"
  else
    echo "   🔴 SPF gönderen sağlayıcıyı KAPSAMIYOR ($SAGLAYICI_KOK yok)"
    SIMDI+=("§4e · SPF'e gönderen sağlayıcıyı ekle: include:$SAGLAYICI_KOK — hizasız mail DMARC'tan düşer")
  fi
fi

if [ -n "$DKIM" ]; then
  echo "   ✅ DKIM var (seçici: $DKIM)"
else
  # ⚠ DKIM'in AĞIRLIĞI SPF HİZASINA BAĞLIDIR — ve bu ayrım eskiden yoktu.
  # SPF hizalıysa mail bugün DMARC'tan GEÇER; DKIM bir YEDEKTİR (mail
  # yönlendirilince SPF hizası kırılır, DKIM kırılmaz). Yedeği "şimdi
  # yapılacak" diye basmak, gerçek acilleri gürültüye gömer.
  if [ -n "$SMTP_HOST_PROD" ] && echo "$SPF" | grep -qi "$SAGLAYICI_KOK"; then
    echo "   ⏳ DKIM YOK — ama SPF hizası TAM, mail bugün geçiyor (DKIM = dayanıklılık yedeği)"
    BEKLER+=("§4e · DKIM ekle — bugünkü teslimi kurtarmaz, YÖNLENDİRME durumunu kurtarır")
  else
    echo "   🔴 DKIM YOK — ve SPF hizası da yok/ölçülemedi ⇒ mail KARANTİNAYA gider"
    SIMDI+=("§4e · DKIM kaydı ekle — DMARC 'quarantine' iken hizasız mail karantinaya düşer")
  fi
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
# 🔴 BU BLOK ÖNCE "ÖLÇÜLEMEZ" DİYORDU ve bu bir eksikti: SSH anahtarı
# zaten elimizde. "Ölçemem" demek, ölçmemenin gerekçesi değildir.
# Prod dist'te SON DEPLOY'un çivisi aranır — commit tarihi değil, ÇIKTININ
# kendisi. (Yerelde commit var ama prod'da yoksa fark tam da budur.)
PEM="$HOME/.ssh/cryptohighway-server.pem"
if [ -f "$PEM" ]; then
  CIVI=$(ssh -i "$PEM" -o ConnectTimeout=8 -o BatchMode=yes -o StrictHostKeyChecking=no \
    ubuntu@api."$ALAN" \
    "grep -c 'bulkClose.alreadyClosed' /home/ubuntu/CryptoHighwayServer/dist/features/leverage/activeMission/activeMission.service.js 2>/dev/null || echo 0" \
    2>/dev/null | tr -d '[:space:]')
  if [ -z "$CIVI" ]; then
    echo "   ❓ prod dist SORULAMADI (SSH cevap vermedi)"
    OLCULEMEDI+=("prod dist SSH ile okunamadı — deploy durumu BİLİNMİYOR")
  elif [ "$CIVI" -gt 0 ] 2>/dev/null; then
    echo "   ✅ prod dist güncel (çift-ödeme düzeltmeleri yerinde)"
  else
    echo "   🔴 PROD DIST ESKİ — düzeltmeler CANLIDA YOK"
    SIMDI+=("§4h · bash scripts/deploy.sh  (prod dist eski — ölçüldü)")
  fi
else
  echo "   ❓ PEM anahtarı yok — prod dist sorulamadı"
  OLCULEMEDI+=("SSH anahtarı ($PEM) bulunamadı")
fi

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
      # ⚠ SORU ÖLÇÜMLE BİRLİKTE SORULUR — "yeni build var" tek başına bir
      # gerekçe değildir. Takas kuyruk sırasını SIFIRLAR; o bedeli hak eden
      # şey, aradaki kusurların oyuncuya ULAŞAN etkisidir.
      # 2026-08-26 ölçümü (253 → 257) runbook §16'da; özeti:
      #   GEREK-0245 abone kartı → 0 oyuncu (0 otomatik yenilenen abonelik)
      #   Rewards 403           → 17 katılımcı, ama Profile'dan 2 dokunuş derinde
      #   GEREK-0065 metin      → Profile'a girenler, bir cümle
      CEVAP+=("İncelemeye build $SON_B alınsın mı? ⚠ takas KUYRUĞU SIFIRLAR — etki ölçümü: runbook §16")
    fi
  else
    OLCULEMEDI+=("ASC sorgusu koşmadı")
  fi
else
  echo "   ⏭  ASC auth dosyası yok — atlandı"
  OLCULEMEDI+=("ASC auth ($ASC_ENV) bulunamadı")
fi

# ── 4. CEVAP BEKLEYEN KARARLAR — RUNBOOK'TAN TÜRETİLİR
#
# 🔴 BU BLOK DA ELLE YAZILIYDI ve bir tur içinde bayatladı: Reader §4i'yi,
# K1'i ve Daily Challenge'ı cevapladı, pano hâlâ soruyordu. Panonun kendisi
# bayat bir liste taşıyorsa, bayat listeyi çözmek için yazılmış olması onu
# kurtarmaz.
#
# Artık kaynak RUNBOOK: başlığında "✅" taşıyan bölüm KAPANMIŞTIR, sorulmaz.
# Yeni bir karar kalemi runbook'a eklendiği an panoda kendiliğinden belirir.
if [ -f READER_RUNBOOK.md ]; then
  # ⚠ YALNIZ ⚖ İŞARETLİLER KARAR SAYILIR. İlk hâli 🔴'yı da alıyordu ve
  # iş kalemlerini (deploy · DNS) "senin cevabın" kutusuna düşürüyordu —
  # onlar zaten ŞİMDİ YAPILACAK kutusunda ve çift sayım listeyi kirletir.
  ACIK_KARAR=$(grep -E '^## [0-9]+[a-z]? · ' READER_RUNBOOK.md | grep -v '✅' | grep '⚖' || true)
  if [ -n "$ACIK_KARAR" ]; then
    while IFS= read -r satir; do
      [ -z "$satir" ] && continue
      # "## 4i · ⚖ **KARAR: …**" → "§4i · KARAR: …"
      temiz=$(echo "$satir" | sed -E 's/^## /§/; s/\*\*//g; s/ \(2026-[0-9-]+\)//' | cut -c1-104)
      CEVAP+=("$temiz")
    done <<< "$ACIK_KARAR"
  fi
else
  OLCULEMEDI+=("READER_RUNBOOK.md bulunamadı — açık kararlar sayılamadı")
fi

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
