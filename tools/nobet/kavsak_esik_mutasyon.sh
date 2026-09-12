#!/usr/bin/env bash
# KAVŞAK EŞİK ÖLÇEĞİ NÖBETİ — mutasyon koşumu.
#
# YEDEK ÖNCE DİSKE: `finally` öldürülen süreçte KOŞMAZ. Yedek bellekte
# tutulursa mutasyon yarıda kesildiğinde depo BOZUK kalır.
#
# ⚠ YALNIZ KENDİ DOSYAMI MUTASYONA SOKARIM. Kardeş hattın
#   `src/features/season/kavsak.katalog.ts` dosyasına ve nöbetine DOKUNULMAZ
#   (çakışma kuralı) — o dosya bu nöbette yalnız OKUNUR.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/content/kavsak-sinavi/esik-olcegi.ts"
YEDEK="$KOK/tools/nobet/kavsak-esik-olcegi.ts.YEDEK"
KARNE="$KOK/tools/nobet/kavsak-esik-mutasyon-karnesi.txt"
NOBET="tests/icerik/kavsak-esik-olcegi-nobet.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"

source "$KOK/tools/nobet/ortak-kos.sh"   # üçüncü hâl: DERLENMEDI

kos() { # $1=ad  $2=beklenen(KIRMIZI|YESIL)  $3=kural
  # 🔴 NO-OP KAPISI — `perl -0pi -e "s/…/…/"` eşleşme bulamazsa SESSİZCE
  #    hiçbir şey yapmaz ve çıkış kodu 0'dır. O hâlde nöbet MUTASYONSUZ ağaçta
  #    koşar, yeşil döner ve karne yasayı suçlar. Mutasyon uygulanmadıysa
  #    ortada bir HÜKÜM yoktur ([[feedback_vakum_basari]]).
  if [ "$1" != "M0" ] && cmp -s "$HEDEF" "$YEDEK"; then
    printf '%-8s %-46s bekle=%-8s sonuc=%-8s %s\n         kural: %s\n' \
      "$1" "(dosya DEGISMEDI)" "$2" "NO-OP" "!!! NO-OP / CIPA GECERSIZ !!!" "$3" >> "$KARNE"
    echo "[$1] NO-OP — çıpa kaymış, mutasyon uygulanmadı"
    cp "$YEDEK" "$HEDEF"
    return
  fi
  local ham kod cikti sonuc kirilan hukum
  ham=$(cd "$KOK" && npx jest "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  # 🔴 DERLENMEYEN MUTASYON KANIT DEĞİLDİR: jest çıkış kodu, "yasa kırıldı"
  #    ile "hiç koşmadı"yı AYNI gösterir. Üçüncü hâl onları ayırır.
  [ "$(nobet_hukum "$cikti")" = "DERLENMEDI" ] && sonuc="DERLENMEDI"
  kirilan=$(echo "$cikti" | grep -oE '● KAVŞAK EŞİK ÖLÇEĞİ NÖBETİ › [^›]+' \
            | sed 's/● KAVŞAK EŞİK ÖLÇEĞİ NÖBETİ › //' | sort -u | tr '\n' '|')
  hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  [ "$sonuc" = "DERLENMEDI" ] && hukum="!!! DERLENMEDI - KANIT DEGIL !!!"
  printf '%-8s %-44s bekle=%-8s sonuc=%-8s %s\n        kural: %s\n        kirilan: %s\n' \
    "$1" "$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 · YASA-E11 — sahte aciliyet dili sızdı
perl -0pi -e "s/enMetin: 'THE MEASURE',/enMetin: 'THE MEASURE — LAST CHANCE',/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-E11 sahte aciliyet yok"

# ── M2 · YASA-E6 — monotonik sütun sayı kabul eder oldu (kalibrasyon devri)
perl -0pi -e "s/    olcekTuru: 'PARK',\n    sayiKabulEder: false,/    olcekTuru: 'PARK',\n    sayiKabulEder: true,/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-E6 kalibrasyon devredilemez"

# ── M3 · YASA-E2 — satın alınabilir sütun yasak listesinden düştü
perl -0pi -e "s/    sutun: 'signalLevel',/    sutun: 'signalLevelX',/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-E2 satin alinabilir olcu yasak"

# ── M4 · YASA-E9 — kazanım token'ı iOS'ta OLMAYAN bir ada bağlandı
perl -0pi -e "s/export const KAZANIM_TOKENI = 'brandGold';/export const KAZANIM_TOKENI = 'brandGoldish';/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-E9 token CANLI olmali"

# ── M5 · YASA-E9 — satın alınan parça ALTIN giydi
perl -0pi -e "s/    gorselDil: 'SATIN_ALIM',\n    token: SATIN_ALIM_TOKENI,/    gorselDil: 'SATIN_ALIM',\n    token: KAZANIM_TOKENI,/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-E9 kazanilan != satin alinan dili"

# ── M6 · YASA-E5 — APS bandı biyolojik tavanı İÇİNE aldı
perl -0pi -e "s/      return esik < cozum\.apsUst/      return esik <= cozum.apsUst/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-E5 hile kapisinin etrafi odullendirilmez"

# ── M7 · YASA-E4 — sezon penceresi kapısı gevşedi (ulaşılamaz eşik vaat edilir)
perl -0pi -e "s/streakMerdiveni\.filter\(\(g\) => g <= sezonGun\)/streakMerdiveni.filter((g) => g <= 3650)/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-E4 sezona sigmayan esik vaat edilemez"

# ── M8 · YASA-E10 — ölçülmemiş bir ms uyduruldu
perl -0pi -e "s/  kareButcesiMs: null as number \| null,/  kareButcesiMs: 12 as number | null,/" "$HEDEF"
kos "M8" "KIRMIZI" "YASA-E10 olculmemis maliyet yazilmaz"

# ── M9 · YASA-E3 — merdivene canlı kaynakta olmayan bir basamak eklendi
perl -0pi -e "s/    \.\.\.new Set\(DAILY_CHALLENGE_MODIFIERS\.map\(\(m\) => m\.targetScore\)\),/    ...new Set([...DAILY_CHALLENGE_MODIFIERS.map((m) => m.targetScore), 45]),/" "$HEDEF"
kos "M9" "KIRMIZI" "YASA-E3 esik uydurulmaz"

# ── KONTROL — zararsız TR metin değişikliği: nöbet YEŞİL KALMALI
# (yoksa nöbet "her düzenleme kırmızı" makinesidir, kural nöbeti değil)
perl -0pi -e "s/    trMetin: 'ÖLÇÜ',/    trMetin: 'ÖLÇÜT',/" "$HEDEF"
kos "KONTROL" "YESIL" "zararsiz TR metin degisikligi kurali kirmaz"

cp "$YEDEK" "$HEDEF"
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: $(cmp -s "$HEDEF" "$YEDEK" && echo TEMIZ || echo BOZUK)"
