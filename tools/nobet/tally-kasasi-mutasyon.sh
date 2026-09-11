#!/bin/bash
# ÇETELE KASASI — MUTASYON SINAVI
# ============================================================================
# M0 yeşil + her mutasyon KENDİ yasasını kırar + bir KONTROL (yorum) yeşil
# kalır. Derlenmeyen mutasyon kanıt DEĞİLDİR.
#
# 🔴 DİSKE YEDEK ÖNCE. Her mutasyon dosyayı bozar; SHA ile geri yükleme
#    kanıtı karnenin sonunda basılır. Yedek olmadan mutasyon bir kumar olur.
set -u
cd "$(dirname "$0")/../.." || exit 1

TEST=tests/icerik/tally-kasasi-nobet.test.ts
SERVIS=src/features/tally/tally.service.ts
KATALOG=src/features/tally/tally.katalogu.ts
KONTROLCU=src/features/tally/tally.controller.ts
YEDEK=$(mktemp -d)
KARNE=reports/tally-kasasi-mutasyon-$(date -u +%Y%m%dT%H%M%SZ).txt
mkdir -p reports

cp "$SERVIS" "$YEDEK/servis.ts"
cp "$KATALOG" "$YEDEK/katalog.ts"
cp "$KONTROLCU" "$YEDEK/kontrolcu.ts"
S0=$(shasum -a 256 "$SERVIS" | cut -d' ' -f1)
K0=$(shasum -a 256 "$KATALOG" | cut -d' ' -f1)
C0=$(shasum -a 256 "$KONTROLCU" | cut -d' ' -f1)

geri() {
  cp "$YEDEK/servis.ts" "$SERVIS"
  cp "$YEDEK/katalog.ts" "$KATALOG"
  cp "$YEDEK/kontrolcu.ts" "$KONTROLCU"
}
trap geri EXIT

kos() { npm run test:izole -- "$TEST" >/dev/null 2>&1; }

{
  echo "ÇETELE KASASI — MUTASYON KARNESİ"
  echo "tarih: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "yedek: $YEDEK"
  echo "servis SHA öncesi:    $S0"
  echo "katalog SHA öncesi:   $K0"
  echo "kontrolcü SHA öncesi: $C0"
  echo

  if kos; then echo "M0  YEŞİL   (temel — yasalar tutuyor)"; else
    echo "M0  🔴 KIRMIZI — temel bozuk, mutasyon anlamsız"; exit 1; fi

  # 🔴 UYGULANMAYAN MUTASYON KANIT DEĞİLDİR — ve yalancı bir SUÇLAMADIR.
  # 2026-09-11 ölçümü: M3'ün çıpası yanlış girintiyle yazıldı, `perl` hiçbir
  # şey değiştirmedi ve sınav (doğru olarak) yeşil kaldı. Karne bunu "yasa
  # mutasyonu GÖRMÜYOR" diye bastı — araç, DOĞRU çalışan bir yasayı kör ilan
  # etti. Artık her mutasyon önce DEĞİŞTİ Mİ diye ölçülür.
  sina() {
    local ad="$1" dosya="$2" eski="$3" yeni="$4"
    local once sonra
    once=$(shasum -a 256 "$dosya" | cut -d' ' -f1)
    perl -0pi -e "s/\Q$eski\E/$yeni/" "$dosya"
    sonra=$(shasum -a 256 "$dosya" | cut -d' ' -f1)
    if [ "$once" = "$sonra" ]; then
      echo "$ad  ⚠ ÇIPA TUTMADI — dosya DEĞİŞMEDİ, bu bir mutasyon değil"
      geri; return
    fi
    if kos; then echo "$ad  🔴 YEŞİL KALDI — yasa bu mutasyonu GÖRMÜYOR"; else
      echo "$ad  ✅ KIRMIZI (yasa tuttu)"; fi
    geri
  }

  # M1 · AYNA — bir düğüm eşiği kaydırılırsa iOS bildirimiyle ayrışır.
  sina "M1 ayna/eşik" "$KATALOG" "esik: 200, sigilId: 'the-count'" "esik: 201, sigilId: 'the-count'"

  # M2 · AYNA — bir vuruş değeri değişirse ayna kırılır.
  sina "M2 ayna/vuruş" "$KATALOG" "export const RELIC_VURUSU = 10;" "export const RELIC_VURUSU = 11;"

  # M3 · PARA — nişan Gold ödemeye başlarsa yakalanmalı.
  sina "M3 para/gold" "$SERVIS" "idempotencyKey: nisanAnahtari(userId, dugum)," "deltaGold: 25, idempotencyKey: nisanAnahtari(userId, dugum),"

  # M4 · EŞİK — sunucu doğrulaması kalkarsa yakalanmalı.
  sina "M4 eşik/sunucu" "$SERVIS" "if (okuma.strokes < kayit.esik)" "if (false)"

  # M5 · KAZANIM — satın alınan kopya da sayılırsa yakalanmalı.
  sina "M5 kazanım" "$SERVIS" "acquisition.startsWith('EARNED_')" "acquisition.length > 0"

  # M6 · TİP DARALTMA — kontrolcü ham girdiyi denetlemezse yakalanmalı.
  sina "M6 tip daraltma" "$KONTROLCU" "if (!Number.isInteger(dugum))" "if (false)"

  # M7 · TAVAN — son düğüm tavandan kayarsa yakalanmalı.
  sina "M7 tavan" "$KATALOG" "export const TAVAN = 1000;" "export const TAVAN = 900;"

  # KONTROL · yalnız YORUM değişir; hiçbir yasa kırılmamalı.
  perl -0pi -e "s/\QTHE TALLY — ÇETELE SERVİSİ\E/THE TALLY — CETELE SERVISI (kontrol)/" "$SERVIS"
  if kos; then echo "K1 kontrol  ✅ YEŞİL (yorum yasayı kırmaz — doğru)"; else
    echo "K1 kontrol  🔴 KIRMIZI — yasa YORUMA bakıyor, koda değil"; fi
  geri

  echo
  echo "servis SHA sonrası:    $(shasum -a 256 "$SERVIS" | cut -d' ' -f1)"
  echo "katalog SHA sonrası:   $(shasum -a 256 "$KATALOG" | cut -d' ' -f1)"
  echo "kontrolcü SHA sonrası: $(shasum -a 256 "$KONTROLCU" | cut -d' ' -f1)"
  echo "(öncesiyle aynıysa geri yükleme KANITLANDI)"
} | tee "$KARNE"

echo "karne: $KARNE"
