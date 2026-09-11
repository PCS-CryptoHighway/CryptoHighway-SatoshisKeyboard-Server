#!/usr/bin/env bash
# THE KEEP (toplama hattı) NÖBETİ — mutasyon koşumu.
#
# Kural: her mutasyon KENDİ yasasını kırar; KONTROL (zararsız düzenleme)
# YEŞİL kalır. Karne her adımdan SONRA diske yazılır — `finally` öldürülen
# süreçte KOŞMAZ; yedek de bellekte değil DİSKTE durur.
#
# ⚠ DERLENMEYEN MUTASYON KANIT DEĞİLDİR: jest çıktısında `Tests:` satırı yoksa
#   süit hiç koşmamıştır (tip hatası) — o adım "DERLENMEDI" damgası alır ve
#   TUTTU sayılmaz.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
KATALOG="$KOK/src/features/keep/keep.katalogu.ts"
HATTI="$KOK/src/features/keep/keep.hatti.ts"
YEDEK_DIR="$KOK/tools/nobet/yedek"
YEDEK_K="$YEDEK_DIR/keep.katalogu.ts.YEDEK"
YEDEK_H="$YEDEK_DIR/keep.hatti.ts.YEDEK"
KARNE="$KOK/tools/nobet/keep-mutasyon-karnesi.txt"
NOBET="tests/keep/keep-nobeti.test.ts"

mkdir -p "$YEDEK_DIR"
cp "$KATALOG" "$YEDEK_K" || exit 1
cp "$HATTI" "$YEDEK_H" || exit 1
{
  echo "THE KEEP — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M:%S')"
  echo "nöbet: $NOBET · hedefler: keep.katalogu.ts + keep.hatti.ts · yedek: tools/nobet/yedek/"
  echo
} > "$KARNE"

geri_yukle() { cp "$YEDEK_K" "$KATALOG"; cp "$YEDEK_H" "$HATTI"; }

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural
  local ham kod cikti testler sonuc kirilan hukum
  ham=$(cd "$KOK" && npx jest "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  testler=$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)
  if [ -z "$testler" ]; then
    sonuc="DERLENMEDI"
    hukum="!!! KANIT DEGIL (suit kosmadi) !!!"
    testler="$(echo "$cikti" | grep -E 'error TS|Test suite failed' | head -2 | tr '\n' ' ')"
  else
    sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
    hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  fi
  kirilan=$(echo "$cikti" | grep -oE '● THE KEEP — toplama hattı nöbeti › [^\n]+' | sed 's/● THE KEEP — toplama hattı nöbeti › //' | cut -c1-70 | sort -u | tr '\n' '|')
  printf '%-7s %-44s bekle=%-8s sonuc=%-10s %s\n        kural: %s\n        kirilan: %s\n' \
    "$1" "$testler" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  geri_yukle
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — K3: geri sayım / son şans dili bir karo satırına sızdı
perl -0pi -e "s/satirEn: 'The last room\. It was open the whole time\.',/satirEn: 'LAST CHANCE — the last room expires tonight.',/" "$KATALOG"
kos "M1" "KIRMIZI" "K3 geri sayim / son sans dili YOK"

# ── M2 — K2: kazanılan karo NÖTR token giydi (kazanılan ≠ satın alınan silindi)
perl -0pi -e "s/kazanilanToken: 'Color\.brandGold',/kazanilanToken: 'Color.brandMuted',/" "$KATALOG"
kos "M2" "KIRMIZI" "K2 kazanilan != satin alinan gorsel dili"

# ── M3 — K13: SET_SEALED'in satın alınamazlık kapısı açıldı (abonelik grant'ı puan yazar)
perl -0pi -e "s/(kazanimKapisi: )'EARNED_ONLY'(,\s+kapiKaniti: 'kazanilmisMi',\s+onSart: '[\s\S]*?',\s+ozneAciklamasi: 'gameSlug)/\$1'KULLANIM_KANITI'\$2/" "$KATALOG"
kos "M3" "KIRMIZI" "K13 SAHIPLIK kaynagi EARNED_ONLY (GRANT_SUB yazamaz)"

# ── M4 — K8: hat sezon boru hattının anahtarını tüketiyor
perl -0pi -e "s/export const KEEP_DEDUPE_ONEKI = 'keep';/export const KEEP_DEDUPE_ONEKI = 'season';/" "$HATTI"
kos "M4" "KIRMIZI" "K8 kendi dedupe anahtari (season/quest tuketilmez)"

# ── M5 — K4: tavan geriye düştü (eşik artan değil, tavan 36 değil)
perl -0pi -e "s/esik: 36,/esik: 20,/" "$KATALOG"
kos "M5" "KIRMIZI" "K4 esik kesin artan, tavan gorunur"

# ── M6 — K5: TEN_CHAINS 1 puana düştü → 2. basamak salt zincirle AÇILMAZ (relik bekler)
perl -0pi -e "s/(ad: 'TEN CHAINS',[\s\S]*?puan: )2,/\${1}1,/" "$KATALOG"
kos "M6" "KIRMIZI" "K5 ilk iki basamak SALT ZINCIRLE"

# ── M7 — K7: bir karo Item satırı oldu (GOLD çifti kendiliğinden açılır)
perl -0pi -e "s/itemSatiri: false,/itemSatiri: true,/" "$KATALOG"
kos "M7" "KIRMIZI" "K7 odul bir Item satiri OLAMAZ"

# ── M8 — K14: bir sayacın dışarıda kalma gerekçesi silindi
perl -0pi -e "s/(id: 'wealth-gold-1k', bag: 'BAGLANMAZ', gerekce: )'[\s\S]*?'( \})/\$1'yok'\$2/" "$KATALOG"
kos "M8" "KIRMIZI" "K14 her sayac ya BAGLI ya YAZILI gerekce"

# ── M9 — K9: ölçülmemiş efekt PARK'tan çıkarılıp sevk edildi
perl -0pi -e "s/durum: 'PARK-OLCUM',/durum: 'URETILDI',/" "$KATALOG"
kos "M9" "KIRMIZI" "K9 olculmeden maliyet EKLENMEZ"

# ── M10 — K13 (davranış, hatti.ts): kapı herkesi geçirir (GRANT_SUB dahil)
perl -0pi -e "s/return kazanilmisMi\(acquisition\);/return true;/" "$HATTI"
kos "M10" "KIRMIZI" "K13 kapi davranisi: kazanilmisMi TEK kaynak"

# ── M11 — K13b: kapı kanıtı uydurma bir sembole bağlandı
perl -0pi -e "s/(ad: 'FIRST RELIC',[\s\S]*?kapiKaniti: )'kazanilmisMi'/\$1'kazanildiMi'/" "$KATALOG"
kos "M11" "KIRMIZI" "K13b kapi sembolu CANLI kodda TANIM+CAGRI"

# ── KONTROL — zararsız lore düzenlemesi: nöbet YEŞİL KALMALI
perl -0pi -e "s/stands after everything outside it has been taken\.'/stands after everything outside it has been taken away.'/" "$KATALOG"
kos "KONTROL" "YESIL" "zararsiz lore duzenlemesi kurali kirmaz"

geri_yukle
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: $(cmp -s "$KATALOG" "$YEDEK_K" && cmp -s "$HATTI" "$YEDEK_H" && echo TEMIZ || echo BOZUK)"
