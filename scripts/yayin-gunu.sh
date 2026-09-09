#!/usr/bin/env bash
# YAYIN GÜNÜ — İKİ ADIM, TEK KOMUT (2026-08-26)
#
# ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
# Yayın günü bugün İKİ ayrı elle adım istiyor ve ikisi de unutulabilir:
#
#   1. `APPLE_IAP=sandbox` → `production`
#      Unutulursa GERÇEK satın almalar doğrulanamaz. Sessiz: hata log'u yok,
#      yalnız her ödeme başarısız olur.
#
#   2. Mağaza metninin 6 alanı
#      Unutulursa `Billionaire Simulation` alt başlığı mağazada yayınlanır —
#      ve o metin The Reader'ın 24 yasağından biri, `talepler.json`da BİREBİR
#      reddedilmiş. Ayrıca `name` alanında SIFIR keşif kelimesi var ve
#      App Store organik keşfi bugün TEK trafik kanalımız.
#
# İki adımı iki ayrı ana bırakmak, ikisinden birinin atlanması demektir.
# Bu script onları atomikleştirir — ama YAYIN YAPMAZ.
#
# ═══ ⚠ KENDİ BAŞINA HİÇBİR ŞEY AÇMAZ ════════════════════════════════════════
# Script önce ASC'ye SORAR. Sürüm `READY_FOR_SALE` değilse hiçbir şey yazmaz
# ve sebebini söyler. Yani "yayın gününü" script tespit eder, ilan etmez.
#
# KULLANIM
#   bash scripts/yayin-gunu.sh          # ön kontrol (HİÇBİR ŞEY YAZMAZ)
#   ALLOW_WRITE=1 bash scripts/yayin-gunu.sh
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$KOK"
ASC_ENV="$HOME/Documents/CryptoHighwayIOS/scripts/.asc-auth.env"
YAZ="${ALLOW_WRITE:-0}"

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  YAYIN GÜNÜ — $(date -u +%Y-%m-%d\ %H:%MZ)"
echo "═══════════════════════════════════════════════════════════"
[ "$YAZ" = "1" ] && echo "🔴 YAZMA MODU (ALLOW_WRITE=1)" || echo "ⓘ ÖN KONTROL — hiçbir şey yazılmaz"

# ── 0. AUTH
if [ ! -f "$ASC_ENV" ]; then
  echo "🔴 ÖLÇÜLEMEDİ: ASC auth env yok — $ASC_ENV"
  echo "   'Sorun yok' DEMEK DEĞİL: sürüm durumu sorulamadı."
  exit 1
fi
set -a; . "$ASC_ENV"; set +a

# ── 1. SÜRÜM DURUMU — kapının kendisi
echo ""
echo "▸ 1/6 · SÜRÜM DURUMU"
DURUM=$(npx tsx scripts/asc-app-status.ts 2>/dev/null | grep -oE '(READY_FOR_SALE|WAITING_FOR_REVIEW|IN_REVIEW|PENDING_DEVELOPER_RELEASE|REJECTED|DEVELOPER_REJECTED|PREPARE_FOR_SUBMISSION)' | head -1)
if [ -z "$DURUM" ]; then
  echo "   🔴 ÖLÇÜLEMEDİ: sürüm durumu okunamadı (ASC erişimi?)"
  exit 1
fi
echo "   sürüm durumu: $DURUM"
if [ "$DURUM" != "READY_FOR_SALE" ]; then
  echo ""
  echo "   ⏳ HENÜZ YAYIN GÜNÜ DEĞİL — hiçbir şey yapılmadı."
  echo "      Bu bir hata değil: script yayın gününü TESPİT eder, İLAN ETMEZ."
  echo "      $DURUM → READY_FOR_SALE olduğunda yeniden koş."
  exit 0
fi

# ── 2. ÜRÜN RAFI — APPLE TARAFI (PK-ekonomi-13)
#
# 🔴 KUSUR NEYDİ: bu koşucu yayın gününü DÖRT soruyla kapatıyordu — sürüm
# durumu · APPLE_IAP · mağaza metni · /health. Dördü de SUNUCU tarafına
# bakar. Apple'ın rafında ürünlerin GERÇEKTEN satılabilir olup olmadığını
# HİÇBİRİ sormuyordu. Yani sürüm READY_FOR_SALE, metin 0 sapma ve
# `apple.env=production` olabilir — ve raf BOŞ olabilir. Gelir 0 çıkar,
# her kapı yeşil yanar. Bu, ağırlık merdiveninin 1. basamağıdır: para
# SÖYLENMEDEN kaybedilir.
#
# ⚠ BU BOŞLUĞU MUTABAKAT SCRIPT'İNİN KENDİ BAŞLIĞI ADLANDIRMIŞ:
#   *"Canlı durum `storefront-guard` + `/health` işidir; bu script onun
#     GÖREMEDİĞİ tarafı (Apple) görür. İkisi birlikte tam resmi verir."*
#   Koşucu ikinci yarıyı koşuyordu, birincisini değil — resmin YARISIYLA
#   yayına çıkıyorduk.
#
# NİYE BURADA: her YAZMADAN ÖNCE. `APPLE_IAP=production` yazmak, satılamaz
# bir rafın önünde kapıyı açmaktır. Sıra bir üslup tercihi değil bir kural.
#
# NİYE `npm run kapi:asc`: script'i doğrudan çağırmak kimlik dosyasını
# değiştirir — `kapi:asc` kendi env'ini (`secrets/asc-auth.env`) source
# eder ve bugün ölçülerek çalıştığı görüldü. Dosya yoksa script yine koşar
# ve "ASC_KEY_ID yok" deyip exit 1 verir: BAKAMADIM ≠ TEMİZ.
echo ""
echo "▸ 2/6 · ÜRÜN RAFI (Apple)"
RAF_CIKTI=$(npm run --silent kapi:asc 2>&1)
RAF_KOD=$?
echo "$RAF_CIKTI" | grep -E "MUTABAKAT|🔴|ÖLÇÜLEMEDİ|SATILAMAZ|HAYALET" | head -12
if [ "$RAF_KOD" != "0" ]; then
  echo ""
  echo "   🔴 RAF KAPALI — yayın günü BURADA durur (mutabakat çıkışı $RAF_KOD)."
  echo "      Satılamaz bir rafın önünde APPLE_IAP=production yazılmaz."
  exit 1
fi
echo "   ✅ raf açık — her ürün üç tarafta da var ve Apple satabilir durumda"

# ── 3. ÇIKIŞ PENCERESİ — ÖN-SİPARİŞ KARARI (indeks:11.6 · kaynak §1.7)
#
# Kaynak plan ön-siparişi *"L0 yığılmasının BEDAVA kaynağı"* diye
# adlandırıyor: onaydan sonra çıkış 2-180 gün ileri konabilir, mağaza sayfası
# o gün CANLI olur (ASO indekslenmeye başlar, paylaşılabilir bir App Store
# linki doğar) ve pencere boyunca biriken TÜM ön-siparişler çıkış gününe
# düşer. Maliyeti $0.
#
# ⚠ BU SATIR BLOKLAMAZ — ve bu bilinçli. "Hemen yayınla" (MANUAL) meşru bir
# karardır; onu kapıyla yasaklamak, iş kararını kapının vermesi olurdu. Ama
# karar SESSİZCE alınmamalı: yayın günü telaşında hatırlanmayan bir kaldıraç,
# var olmayan bir kaldıraçtır ([[feedback_hatirlamak_mekanizma_degil]]).
echo ""
echo "▸ 3/6 · ÇIKIŞ PENCERESİ (ön-sipariş)"
CIKIS=$(npm run --silent kapi:dagitim 2>&1 | grep -oE "çıkış: [A-Z_]+" | head -1 | cut -d" " -f2)
echo "   sürümün çıkış tipi: ${CIKIS:-ÖLÇÜLEMEDİ}"
if [ "$CIKIS" = "MANUAL" ]; then
  echo "   ⚠ MANUAL — ön-sipariş penceresi AÇILMAYACAK."
  echo "     Kaynak plan §1.7: pencere \$0 maliyetle mağaza sayfasını bugün"
  echo "     canlı yapar ve biriken talebi çıkış gününe yığar. SCHEDULED"
  echo "     istiyorsan App Store Connect'te çıkış tarihini ileri al."
  echo "     (Bu bir hata değil bir KARAR uyarısıdır; kapı durmuyor.)"
elif [ -z "$CIKIS" ]; then
  echo "   🔴 ÖLÇÜLEMEDİ — 'MANUAL değil' DEMEK DEĞİLDİR; kimlik/uç bakılır."
fi

# ── 4. APPLE_IAP → production
echo ""
echo "▸ 4/6 · APPLE_IAP (prod .env)"
MEVCUT=$(ssh -o BatchMode=yes -o ConnectTimeout=10 -i "$HOME/.ssh/cryptohighway-server.pem" \
  ubuntu@api.cryptohighway.app \
  'grep -m1 "^APPLE_IAP=" /home/ubuntu/CryptoHighwayServer/.env | cut -d= -f2-' 2>/dev/null | tr -d '\r')
echo "   şu an: ${MEVCUT:-?}"
if [ "$MEVCUT" = "production" ]; then
  echo "   ✅ zaten production"
elif [ "$YAZ" != "1" ]; then
  echo "   ⏳ sandbox → production YAZILACAK (ALLOW_WRITE=1 ile)"
else
  # ⚠ Yedek alınır: env dosyası tek satırla bozulursa sunucu ayağa kalkmaz.
  ssh -i "$HOME/.ssh/cryptohighway-server.pem" ubuntu@api.cryptohighway.app \
    'cd /home/ubuntu/CryptoHighwayServer && cp .env ".env.yedek-$(date +%Y%m%d-%H%M)" && sed -i "s/^APPLE_IAP=.*/APPLE_IAP=production/" .env && grep -m1 "^APPLE_IAP=" .env && pm2 restart cryptohighway --update-env >/dev/null 2>&1 && echo "   pm2 restart OK"'
  echo "   ✅ APPLE_IAP=production yazıldı ve süreç yeniden başlatıldı"
fi

# ── 5. MAĞAZA METNİ — 6 alan
echo ""
echo "▸ 5/6 · MAĞAZA METNİ"
if [ "$YAZ" != "1" ]; then
  # ⚠ `2>&1`: drift nöbeti bulguyu STDERR'e yazıyor; `2>/dev/null` onu YUTUYORDU
  # ve ölçüm sessizce "?" basıyordu (aracın körlüğü, arızanın yokluğu değil).
  npx tsx scripts/asc-metadata-drift.ts 2>&1 | grep -E "SAPMA|spec :|canlı:" | head -20
  echo "   ⏳ ALLOW_WRITE=1 ile yazılacak"
else
  ALLOW_WRITE=1 npx tsx scripts/asc-apply-metadata.ts 2>&1 | tail -12
fi

# ── 6. DOĞRULAMA — iddiayı kendi kapısıyla sına
echo ""
echo "▸ 6/6 · DOĞRULAMA"
SAPMA=$(npx tsx scripts/asc-metadata-drift.ts 2>&1 | grep -oE 'SAPMA: [0-9]+' | grep -oE '[0-9]+' | head -1)
if [ -z "$SAPMA" ]; then
  # "Ölçemedim" ile "sapma yok" AYNI ŞEY DEĞİL — ayrı basılır.
  echo "   🔴 metadata sapma ÖLÇÜLEMEDİ (drift nöbeti cevap vermedi)"
else
  echo "   metadata sapma: $SAPMA alan"
fi
APPLE_ENV=$(curl -s --max-time 10 https://api.cryptohighway.app/health 2>/dev/null \
  | python3 -c "import json,sys;print(json.load(sys.stdin).get('apple',{}).get('env','?'))" 2>/dev/null || echo "?")
echo "   prod /health apple.env: $APPLE_ENV"

echo ""
if [ "$YAZ" = "1" ] && [ "${SAPMA:-1}" = "0" ] && [ "$APPLE_ENV" = "production" ]; then
  echo "✅ YAYIN GÜNÜ TAMAM — 0 sapma · apple.env=production"
  exit 0
elif [ "$YAZ" != "1" ]; then
  echo "ⓘ ÖN KONTROL BİTTİ — yazmak için: ALLOW_WRITE=1 bash scripts/yayin-gunu.sh"
  exit 0
else
  echo "🔴 EKSİK KALDI — sapma=${SAPMA:-?} · apple.env=$APPLE_ENV"
  echo "   ⚠ 'Koştu' ile 'tamamlandı' AYNI ŞEY DEĞİL; yukarıdaki iki sayı 0 ve"
  echo "     production olmadan yayın günü kapanmaz."
  exit 1
fi
