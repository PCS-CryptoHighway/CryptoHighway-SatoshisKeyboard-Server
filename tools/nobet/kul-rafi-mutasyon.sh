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

source "$KOK/tools/nobet/ortak-kos.sh"   # üçüncü hâl: DERLENMEDI

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural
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
  local ham kod cikti
  # ⚠ Ajan/paralel koşumda test YALNIZ izole betikle (CLAUDE.md güvenlik çiti).
  ham=$(cd "$KOK" && bash scripts/test-izole.sh "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  # 🔴 DERLENMEYEN MUTASYON KANIT DEĞİLDİR: jest çıkış kodu, "yasa kırıldı"
  #    ile "hiç koşmadı"yı AYNI gösterir. Üçüncü hâl onları ayırır.
  [ "$(nobet_hukum "$cikti")" = "DERLENMEDI" ] && sonuc="DERLENMEDI"
  local kirilan
  kirilan=$(echo "$cikti" | grep -oE '● KÜL RAFI NÖBETİ › [^›]+' | sed 's/● KÜL RAFI NÖBETİ › //' | sort -u | tr '\n' '|')
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  [ "$sonuc" = "DERLENMEDI" ] && hukum="!!! DERLENMEDI - KANIT DEGIL !!!"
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
perl -0pi -e "s/    ucretliKaynakHarcar: true,\n    token: 'colorTextMutedDark2',/    ucretliKaynakHarcar: true,\n    token: 'brandGold',/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-2 ucretli kapi altin giyemez"

# ── M8 — YASA-7: muafiyetin tip kaynağı önek modülü olmayan bir dosyaya çevrildi
perl -0pi -e "s#tipKaynagi: 'src/features/lfa/relik-onekleri.ts',#tipKaynagi: 'src/features/lfa/lfa.config.ts',#" "$HEDEF"
kos "M8" "KIRMIZI" "YASA-7 tip kaynagi CANLI (onek modulu)"

# ── M9 — YASA-7: eski ölü alan geri geldi (metadata.line — hiçbir tohum yazmıyor)
perl -0pi -e "s/tipAlani: 'itemCode.onek',/tipAlani: 'metadata.line',/" "$HEDEF"
kos "M9" "KIRMIZI" "YASA-7 tip alani olu bildirim olamaz"

# ── M10 — YASA-7: uygulama sembolü havuz seçicisi DEĞİL (rol sorgusu boşa düşer)
perl -0pi -e "s/uygulamaSembolu: 'kademeliDropHavuzu',/uygulamaSembolu: 'resolveBasicDrop',/" "$HEDEF"
kos "M10" "KIRMIZI" "YASA-7 muafiyet havuzda UYGULANIR (rol)"

# ── KONTROL — zararsız metin değişikliği: nöbet YEŞİL KALMALI
# (yoksa nöbet "her düzenleme kırmızı" makinesidir, kural nöbeti değil)
perl -0pi -e "s/adTR: 'İŞARETLİ',/adTR: 'İŞARETLENDİ',/" "$HEDEF"
kos "KONTROL" "YESIL" "zararsiz TR metin degisikligi kurali kirmaz"

cp "$YEDEK" "$HEDEF"
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: $(cmp -s "$HEDEF" "$YEDEK" && echo TEMIZ || echo BOZUK)"
