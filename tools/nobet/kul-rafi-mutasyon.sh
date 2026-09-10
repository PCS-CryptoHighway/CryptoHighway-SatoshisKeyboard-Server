#!/usr/bin/env bash
# KÜL RAFI NÖBETİ — mutasyon koşumu.
#
# YEDEK ÖNCE DİSKE ([[bitiş tanımı]]: `finally` öldürülen süreçte KOŞMAZ —
# yedek bellekte tutulursa mutasyon yarıda kesildiğinde depo bozuk kalır).
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/content/kul-rafi/kul-rafi.icerik.ts"
YEDEK="$KOK/tools/nobet/kul-rafi.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/kul-rafi-mutasyon-karnesi.txt"
NOBET="tests/icerik/kul-rafi-nobet.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural
  local ham kod cikti
  ham=$(cd "$KOK" && npx jest "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan
  kirilan=$(echo "$cikti" | grep -oE '● KÜL RAFI NÖBETİ › [^›]+' | sed 's/● KÜL RAFI NÖBETİ › //' | sort -u | tr '\n' '|')
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  printf '%-6s %-46s bekle=%-8s sonuc=%-8s %s\n        kural: %s\n        kirilan: %s\n' \
    "$1" "$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — YASA-3: sink ücretli mala akıyor (brief'in ① kusuru)
perl -0pi -e "s/sarfKodu: null as string \| null,/sarfKodu: 'REFINEMENT_BOOST_SCROLL' as string | null,/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-3 sink ucretli mala akmaz"

# ── M2 — YASA-4: son kopya yakılabilir hâle geldi
perl -0pi -e "s/minYiginBoyutu: 2,/minYiginBoyutu: 1,/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-4 son kopya yakilmaz"

# ── M3 — YASA-7: muafiyet TİP yerine elle yazılmış KOD LİSTESİ
perl -0pi -e "s/yontem: 'TIP' as 'TIP' \| 'KOD_LISTESI',/yontem: 'KOD_LISTESI' as 'TIP' | 'KOD_LISTESI',/" "$HEDEF"
perl -0pi -e "s/kodListesi: null as string\[\] \| null,/kodListesi: ['BUSHIDO_KABUTO', 'TEMPEST_MEN'] as string[] | null,/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-7 muafiyet TIPE yazilir"

# ── M4 — YASA-5: kademe merdiveni artan olmaktan çıktı
perl -0pi -e "s/  Primal: 4,/  Primal: 1,/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-5 kademe merdiveni kesin artan"

# ── M5 — YASA-6: sahte aciliyet dili sızdı
perl -0pi -e "s/enMetin: 'ASH SHELF',/enMetin: 'ASH SHELF — LAST CHANCE',/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-6 sahte aciliyet yok"

# ── M6 — YASA-1: kanal kanıtı uydurma bir sembole bağlandı
perl -0pi -e "s/tanimSembolu: 'resolveTieredDrop',/tanimSembolu: 'resolveAshDrop',/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-1 kanal CANLI olmali (tanim rolu)"

# ── M7 — YASA-2: nakit komşusu kapı (SACRIFICE, Gold harcar) ALTIN giydi
perl -0pi -e "s/    ucretliKaynakHarcar: true,\n    token: 'textSecondary',/    ucretliKaynakHarcar: true,\n    token: 'brandGold',/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-2 ucretli kapi altin giyemez"

# ── KONTROL — zararsız metin değişikliği: nöbet YEŞİL KALMALI
# (yoksa nöbet "her düzenleme kırmızı" makinesidir, kural nöbeti değil)
perl -0pi -e "s/adTR: 'İŞARETLİ',/adTR: 'İŞARETLENDİ',/" "$HEDEF"
kos "KONTROL" "YESIL" "zararsiz TR metin degisikligi kurali kirmaz"

cp "$YEDEK" "$HEDEF"
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: $(cmp -s "$HEDEF" "$YEDEK" && echo TEMIZ || echo BOZUK)"
