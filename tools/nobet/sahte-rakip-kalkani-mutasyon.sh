#!/usr/bin/env bash
# SAHTE RAKİP KALKANI — mutasyon koşumu.
#
# NİYE VAR: `leaderboard.service.ts` MUTLAK bir yasak yazıyor ("üstündeki kişi
# bir bot olamaz") ama kalkan (`getBotUserIds`) `null` döndüğünde eski kod onu
# sessizce BOŞ KÜMEYE çeviriyordu ⇒ filtre hiç uygulanmıyordu. Düzeltildi;
# bu koşum düzeltmenin KIRILABİLİR olduğunu kanıtlar.
#
# ⚠ HEDEF METİN YASASIDIR: süit servisi IMPORT ETMEZ, dosyayı OKUR. Yani bir
#   mutasyon TS'i bozsa bile bu süit onu görür — ama o mutasyon "gerçek bir
#   regresyon" değil "derlenmeyen kod"tur. Bu yüzden M3/M4/M5 KASITLI olarak
#   TİP-GEÇERLİ yazıldı (`?? new Set()` / `?? []`): iyi niyetli bir
#   geliştiricinin GERÇEKTEN yazacağı fail-open hâli. Derleme ayrı kapıdır.
#
# ⚠ 21.108 dersi: `cmp -s` kapısı "DEĞDİ" der, "DOĞRU YERE DEĞDİ" DEMEZ.
#   Kaçan mutasyon önce SINIFLANDIRILIR (yasa mı kör, nişan mı kötü).
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/features/leaderboard/leaderboard.service.ts"
YEDEK="$KOK/tools/nobet/leaderboard.service.ts.YEDEK"
KARNE="$KOK/tools/nobet/sahte-rakip-kalkani-mutasyon-karnesi.txt"
NOBET="tests/leaderboard/sahte-rakip-kalkani.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"
{
  echo "SAHTE RAKİP KALKANI — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M')"
  echo "hedef : $HEDEF"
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
  kirilan=$(echo "$cikti" | grep -oE '● YASA-[0-9][^›]*' | sed 's/[[:space:]]*$//' | sort -u | tr '\n' '|')
  sayim=$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  # ⚠ SAYISAL karşılaştırma: `*"0 total"*` kalıbı "60 total"a da uyuyordu.
  toplam=$(printf '%s' "$sayim" | grep -oE '[0-9]+ total' | grep -oE '^[0-9]+')
  [ "${toplam:-0}" -eq 0 ] && hukum="!!! DERLENMEDI — KANIT DEGIL !!!"
  printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n          kirilan : %s\n' \
    "$1" "$sayim" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — ESKİ KUSUR GERİ GELDİ: kalkan null iken BOŞ KÜMEYE düşürülüyor
perl -0pi -e "s/  const disari = \[userId, \.\.\.kalkan\];/  const disari = [userId, ...(kalkan ? [...kalkan] : [])];/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-1 getBotUserIds sonucu bos diziye dusurulemez"

# ── M2 — streakSiram'da aynı kusur: `excluded` bos kumeye dusuruluyor
perl -0pi -e "s/  const disari = Array\.from\(excluded\);/  const disari = excluded ? Array.from(excluded) : [];/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-1b getExcludedRewardUserIds sonucu bos diziye dusurulemez"

# ── M3 — ① ÜSTTEKİ SATIR: kapali dal ACILDI (TIP-GECERLI fail-open)
#   İyi niyetli regresyonun gercek hali: "tahtayi bozmayalim, uyari birakalim".
perl -0pi -e "s/    logger\.warn\('leaderboard\.ustundeki\.kalkanYok', \{ userId, periodType \}\);\n    return null;\n  \}\n\n  const ustumdekiler = ustumdekilerWhere\(userId, ben, periodType, periodStart, kalkan\);/    logger.warn('leaderboard.ustundeki.kalkanYok', { userId, periodType });\n  }\n\n  const ustumdekiler = ustumdekilerWhere(userId, ben, periodType, periodStart, kalkan ?? new Set());/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-2/① ustundekiInsan kalkan yoksa SATIR basmaz"

# ── M4 — ② LFA SIRASI: kapali dal sokuldu
perl -0pi -e "s/    logger\.warn\('leaderboard\.lfaSira\.kalkanYok', \{ userId, periodType \}\);\n    return null;\n  \}\n\n  const ustSayisi = await prisma\.lfaLeaderboard\.count\(\{\n    where: ustumdekilerWhere\(userId, ben, periodType, periodStart, kalkan\),/    logger.warn('leaderboard.lfaSira.kalkanYok', { userId, periodType });\n  }\n\n  const ustSayisi = await prisma.lfaLeaderboard.count({\n    where: ustumdekilerWhere(userId, ben, periodType, periodStart, kalkan ?? new Set()),/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-2/② lfaSira kalkan yoksa SAYI basmaz"

# ── M5 — ③ STREAK SIRASI: kapali dal sokuldu
perl -0pi -e "s/  if \(excluded === null\) return null;\n  const disari = Array\.from\(excluded\);/  const disari = Array.from(excluded ?? []);/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-2/③ streakSiram kalkan yoksa SAYI basmaz"

# ── M6 — KALKAN YİNE YAN ETKİ: `ustumdekilerWhere` iceride okuyor
perl -0pi -e "s/  kalkan: ReadonlySet<string>,\n\): Prisma\.LfaLeaderboardWhereInput \{\n  const disari = \[userId, \.\.\.kalkan\];/): Prisma.LfaLeaderboardWhereInput {\n  const kalkan = getBotUserIds();\n  const disari = [userId];/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-3 kalkan ARGUMANDIR, yan etki degil"

# ── M7 — PARAMETRE TİPİ GEVŞETİLDİ: `null` yine iceri sizabilir
perl -0pi -e "s/  kalkan: ReadonlySet<string>,/  kalkan: ReadonlySet<string> | null,/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-3 tip imzasi null'i DISARIDA tutar"

# ── M8 — VAKUM SINAVI: fonksiyon ADI degisti (yasa SUSMAMALI)
#   Bir yasa, capasi kayboldugunda YESIL kalirsa hicbir sey olcmuyordur.
perl -0pi -e "s/export async function lfaSira\(/export async function lfaSiram(/" "$HEDEF"
kos "M8" "KIRMIZI" "VAKUM: capa kaybolursa yasa SUSMAZ (govde cikarici)"

# ── M9 — VAKUM SINAVI: doktrin yorumu silindi
#   Yorum-ayiklama vakumu CANLI mi, yoksa sus mu?
perl -0pi -e "s/ \* ⚠ SAHTE RAKİP MUTLAK YASAK \(25\.8\)/ * ⚠ (silindi) (25.8)/" "$HEDEF"
kos "M9" "KIRMIZI" "VAKUM: yorum-ayiklama sinavi canli"

# ── KONTROL-1 — yorum degisikligi YESIL kalmali
perl -0pi -e "s/  \/\/   Bilmediğini söylememek, yanlış söylemekten iyidir\./  \/\/   (kontrol) Bilmediğini söylememek, yanlış söylemekten iyidir./" "$HEDEF"
kos "K1" "YESIL" "KONTROL: yorum yasayi kirmaz"

# ── KONTROL-2 — bosluk degisikligi YESIL kalmali
perl -0pi -e "s/  const disari = \[userId, \.\.\.kalkan\];/  const disari  = [userId, ...kalkan];/" "$HEDEF"
kos "K2" "YESIL" "KONTROL: bosluk yasayi kirmaz"

cp "$YEDEK" "$HEDEF"
echo "─────────────────────────────────────────────────────────────────────" >> "$KARNE"
{
  echo "TUTTU    : $(grep -c 'TUTTU' "$KARNE")"
  echo "KACIRDI  : $(grep -c 'KACIRDI' "$KARNE")"
  echo "ESLESMEDI: $(grep -c 'ESLESMEDI' "$KARNE")"
} >> "$KARNE"
cat "$KARNE"
