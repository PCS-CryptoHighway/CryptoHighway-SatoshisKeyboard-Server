#!/usr/bin/env bash
# GARANTİ YOLU NÖBETİ — mutasyon koşumu.
#
# NİYE VAR: bu süit oyunun MÜHÜRLÜ para etiğini koruyor —
# *"Quantum Reforge %100 GARANTİLİ"*. Altı adlandırılmış yasa yeşildi ve
# hiçbiri KIRILABİLDİĞİNİ göstermemişti. Ölçüm (2026-09-14): adlandırılmış
# yasa taşıyan 24 süitin 12'sinde mutasyon koşucusu YOK, 97 yasa kanıtsız.
# Sıra en yüksek bahisliden başladı.
#
# ⚠ HEDEF BİR İÇERİK BİLDİRİMİ DEĞİL, CANLI EKONOMİ KODU. Bu yüzden:
#   · yedek ÖNCE diske (öldürülen süreçte `finally` koşmaz)
#   · her mutasyondan sonra dosya KOŞULSUZ geri yüklenir
#   · testler İZOLE DB ile koşar (scripts/test-izole.sh) — prod'a yol yok
#
# ⚠ KURU=1 → testi KOŞMAZ, yalnız mutasyonun dosyaya DEĞDİĞİNİ ölçer.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/features/refinement/refinement.service.ts"
YEDEK="$KOK/tools/nobet/refinement.service.ts.YEDEK"
KARNE="$KOK/tools/nobet/garanti-yolu-mutasyon-karnesi.txt"
NOBET="tests/refinement/garanti-yolu.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"
{
  echo "GARANTİ YOLU — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M')"
  echo "hedef : $HEDEF   (CANLI EKONOMİ KODU)"
  echo "nöbet : $NOBET  (izole DB, scripts/test-izole.sh)"
  echo "─────────────────────────────────────────────────────────────────────"
} >> "$KARNE"

KURU="${KURU:-0}"

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural
  local ham kod cikti

  if [ "$1" != "M0" ]; then
    if cmp -s "$HEDEF" "$YEDEK"; then
      printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n' \
        "$1" "(mutasyon dosyaya DEGMEDI)" "$2" "UYGULANMADI" "!!! ESLESMEDI — KANIT DEGIL !!!" "$3" >> "$KARNE"
      cp "$YEDEK" "$HEDEF"
      return
    fi
  fi

  if [ "$KURU" = "1" ]; then
    printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n' \
      "$1" "(KURU — test kosulmadi)" "$2" "UYGULANDI" "—" "$3" >> "$KARNE"
    cp "$YEDEK" "$HEDEF"
    return
  fi

  ham=$(cd "$KOK" && bash scripts/test-izole.sh "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan sayim toplam
  kirilan=$(echo "$cikti" | grep -oE '● (YASA-[0-9]+|VAKUM|BAĞ TANIĞI)[^›]*' | sort -u | tr '\n' '|')
  sayim=$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  # Körlük kapısı SAYIYLA sorulur: `*"0 total"*` metin kalıbı "60 total" ile
  # de eşleşir ve doğru hükmü EZER (2026-09-13'te ölçüldü).
  toplam=$(printf '%s' "$sayim" | grep -oE '[0-9]+ total' | grep -oE '^[0-9]+')
  [ "${toplam:-0}" -eq 0 ] && hukum="!!! DERLENMEDI — KANIT DEGIL !!!"
  printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n          kirilan : %s\n' \
    "$1" "$sayim" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — GARANTİ TAVANI DELİNDİ: etkin oran 100'e kirpilmiyor
perl -0pi -e "s/const effectiveChance = Math\.min\(baseChance \+ equalBonus \+ totalBoostChance, 100\);/const effectiveChance = baseChance + equalBonus + totalBoostChance;/" "$HEDEF"
kos "M1" "KIRMIZI" "azami taahhut HER seviyede %100 (kirpma sart)"

# ── M2 — GARANTİ YALANI: %100 olmadan da 'garantili' deniyor
perl -0pi -e "s/    isGuaranteed: effectiveChance >= 100,/    isGuaranteed: effectiveChance >= 99,/" "$HEDEF"
kos "M2" "KIRMIZI" "garanti ancak %100'de soylenir"

# ── M3 — SCROLL TAVANI YÜKSELTİLDİ: dorduncu/besinci otesi garanti uydurur
perl -0pi -e "s/export const MAX_BOOST_SCROLLS = 5;/export const MAX_BOOST_SCROLLS = 9;/" "$HEDEF"
kos "M3" "KIRMIZI" "MAX_BOOST_SCROLLS tavani kirpar"

# ── M4 — TAVAN KIRPMASI ÇAĞRI YERİNDE SÖKÜLDÜ (HTTP dali)
perl -0pi -e "s/    const boostCount = Math\.min\(payload\.boostItemCount \?\? 0, MAX_BOOST_SCROLLS\);/    const boostCount = payload.boostItemCount ?? 0;/" "$HEDEF"
kos "M4" "KIRMIZI" "tavan CAGRI YERINDE de uygulanir"

# ── M5 — ÖNİZLEME TAVANI SÖKÜLDÜ: onizleme ile icra ayrisir
perl -0pi -e "s/  const boostCount = Math\.max\(0, Math\.min\(scenario\.boostCount \?\? 0, MAX_BOOST_SCROLLS\)\);/  const boostCount = Math.max(0, scenario.boostCount ?? 0);/" "$HEDEF"
kos "M5" "KIRMIZI" "onizleme ile icra AYNI tavani okur"

# ── M6 — ZAR ÖLÇEĞİ KAYDIRILDI: %100'de bile dusebilir
#   ⚠ İLK HÂLİ `<=` → `<` İDİ VE KAÇIRDI — ama yasa degil MUTASYON zayifti:
#     `rng()` ∈ [0,1) oldugu icin `rng()*100` hicbir zaman 100'e ULASMAZ,
#     yani iki ifade de ayni davranir. Davranisi gercekten degistiren bir
#     kaydirma gerekiyordu (101 olcegi: 0.999 → 100.9 > 100 ⇒ zar DUSER).
perl -0pi -e "s/  return rng\(\) \* 100 <= effectiveChance;/  return rng() * 101 <= effectiveChance;/" "$HEDEF"
kos "M6" "KIRMIZI" "garanti dali zar tutmak ZORUNDA (%100 dusmez)"

# ── M7 — TABAN ORAN TABANI SÖKÜLDÜ: oran 25'in altina inebilir
perl -0pi -e "s/  return Math\.max\(chance, 25\);/  return chance;/" "$HEDEF"
kos "M7" "KIRMIZI" "taban oran bir DIP tasir (25)"

# ── KONTROL-1 — yorum degisikligi YESIL kalmali
perl -0pi -e "s/\/\/ ─── Helper: consume item stack ─/\/\/ ─── (kontrol) Helper: consume item stack ─/" "$HEDEF"
kos "K1" "YESIL" "KONTROL: yorum yasayi kirmaz"

# ── KONTROL-2 — bosluk degisikligi YESIL kalmali
perl -0pi -e "s/export const MAX_BOOST_SCROLLS = 5;/export const MAX_BOOST_SCROLLS =  5;/" "$HEDEF"
kos "K2" "YESIL" "KONTROL: bosluk yasayi kirmaz"

cp "$YEDEK" "$HEDEF"
echo "─────────────────────────────────────────────────────────────────────" >> "$KARNE"
{
  echo "TUTTU   : $(grep -c 'TUTTU' "$KARNE")"
  echo "KACIRDI : $(grep -c 'KACIRDI' "$KARNE")"
  echo "ESLESMEDI: $(grep -c 'ESLESMEDI' "$KARNE")"
} >> "$KARNE"
cat "$KARNE"
