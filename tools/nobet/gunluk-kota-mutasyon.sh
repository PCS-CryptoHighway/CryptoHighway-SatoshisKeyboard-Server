#!/usr/bin/env bash
# GÜNLÜK KOTA GÖRÜNÜRLÜĞÜ NÖBETİ — mutasyon koşumu.
#
# NİYE VAR: bu süit bir SESSİZ KAYBI görünür kılıyor — kota dolduğunda emek
# HXP'ye dönmüyor ve eskiden bunun ekranda hiçbir karşılığı yoktu. Sekiz
# adlandırılmış yasa yeşildi ve hiçbiri KIRILABİLDİĞİNİ göstermemişti.
# Envanter (2026-09-14): 24 süitin 11'i hâlâ kanıtsız.
#
# ⚠ HEDEF CANLI EKONOMİ KODU (`season.service.ts`): yedek ÖNCE diske, her
#   mutasyondan sonra KOŞULSUZ geri yükleme, testler İZOLE DB.
#
# ⚠ KURU=1 → testi KOŞMAZ, yalnız mutasyonun dosyaya DEĞDİĞİNİ ölçer.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/features/season/season.service.ts"
YEDEK="$KOK/tools/nobet/season.service.ts.YEDEK"
KARNE="$KOK/tools/nobet/gunluk-kota-mutasyon-karnesi.txt"
NOBET="tests/season/gunluk-kota-gorunurlugu.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"
{
  echo "GÜNLÜK KOTA GÖRÜNÜRLÜĞÜ — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M')"
  echo "hedef : $HEDEF   (CANLI EKONOMİ KODU)"
  echo "nöbet : $NOBET  (izole DB, scripts/test-izole.sh)"
  echo "─────────────────────────────────────────────────────────────────────"
} >> "$KARNE"

KURU="${KURU:-0}"

kos() { # $1=ad $2=beklenen $3=kural
  local ham kod cikti
  if [ "$1" != "M0" ]; then
    if cmp -s "$HEDEF" "$YEDEK"; then
      printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n' \
        "$1" "(mutasyon dosyaya DEGMEDI)" "$2" "UYGULANMADI" "!!! ESLESMEDI — KANIT DEGIL !!!" "$3" >> "$KARNE"
      cp "$YEDEK" "$HEDEF"; return
    fi
  fi
  if [ "$KURU" = "1" ]; then
    printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n' \
      "$1" "(KURU — test kosulmadi)" "$2" "UYGULANDI" "—" "$3" >> "$KARNE"
    cp "$YEDEK" "$HEDEF"; return
  fi
  ham=$(cd "$KOK" && bash scripts/test-izole.sh "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan sayim toplam
  kirilan=$(echo "$cikti" | grep -oE '● YASA-[0-9]+[^›]*' | sort -u | tr '\n' '|')
  sayim=$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  # Körlük kapısı SAYIYLA sorulur (metin kalıbı "60 total"ı da yutar).
  toplam=$(printf '%s' "$sayim" | grep -oE '[0-9]+ total' | grep -oE '^[0-9]+')
  [ "${toplam:-0}" -eq 0 ] && hukum="!!! DERLENMEDI — KANIT DEGIL !!!"
  printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n          kirilan : %s\n' \
    "$1" "$sayim" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — TEK KAYNAK DELİNDİ: bir metrigin cap'i elle degistirildi
perl -0pi -e "s/  LFA_DROP: \{ xp: 30, dailyCap: 30 \},/  LFA_DROP: { xp: 30, dailyCap: 40 },/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-1 kota tablosu XP_CONFIG'ten TURETILIR"

# ── M2 — XP DEGERI KAYDI: ekranin soyledigi ile odenen ayrisir
perl -0pi -e "s/  TRADE_COMPLETE: \{ xp: 40, dailyCap: 25 \},/  TRADE_COMPLETE: { xp: 44, dailyCap: 25 },/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-1b ekonomi degerleri AYNI"

# ── M3 — SAYAC KOR: used daima 0 doner (canli sayac olur)
perl -0pi -e "s/    const used = Math\.min\(ham, cfg\.dailyCap\);/    const used = 0;/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-2 used gercekten BUGUNU sayar"

# ── M4 — KIRPMA SOKULDU: ham sayi cap'i asinca "13/10" gorunur
perl -0pi -e "s/    const used = Math\.min\(ham, cfg\.dailyCap\);/    const used = ham;/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-4 kirpma remaining'i gizlemez (negatif ASLA)"

# ── M5 — KOTA KAPISI SOKULDU: dolu kotada da HXP odenir (sessiz kayip TERSI)
perl -0pi -e "s/    if \(used >= cfg\.dailyCap\) return;/    if (false) return;/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-3 dolu kotada tick 0 HXP oder"

# ── M6 — 2x YALANI: ekran 1x soyler, sunucu 2x oder
perl -0pi -e "s/    return \{ metric, xp: cfg\.xp \* carpan, dailyCap: cfg\.dailyCap, used, remaining: cfg\.dailyCap - used \};/    return { metric, xp: cfg.xp, dailyCap: cfg.dailyCap, used, remaining: cfg.dailyCap - used };/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-5 2x yalani tasinmaz (xp fiilen odeneni soyler)"

# ── M7 — REMAINING NEGATIFE ACILDI (kirpma sonrasi hesap terse doner)
perl -0pi -e "s/remaining: cfg\.dailyCap - used \};/remaining: cfg.dailyCap - ham };/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-4b remaining negatif olamaz"

# ── KONTROL-1 — yorum degisikligi YESIL kalmali
perl -0pi -e "s/\/\/ ── DOUBLE_YIELD güvenli hedefi/\/\/ ── (kontrol) DOUBLE_YIELD güvenli hedefi/" "$HEDEF"
kos "K1" "YESIL" "KONTROL: yorum yasayi kirmaz"

# ── KONTROL-2 — bosluk degisikligi YESIL kalmali
perl -0pi -e "s/  LOGIN: \{ xp: 100, dailyCap: 1 \},/  LOGIN: { xp: 100,  dailyCap: 1 },/" "$HEDEF"
kos "K2" "YESIL" "KONTROL: bosluk yasayi kirmaz"

cp "$YEDEK" "$HEDEF"
echo "─────────────────────────────────────────────────────────────────────" >> "$KARNE"
{
  echo "TUTTU   : $(grep -c 'TUTTU' "$KARNE")"
  echo "KACIRDI : $(grep -c 'KACIRDI' "$KARNE")"
  echo "ESLESMEDI: $(grep -c 'ESLESMEDI' "$KARNE")"
} >> "$KARNE"
cat "$KARNE"
