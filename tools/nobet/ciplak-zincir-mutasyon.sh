#!/usr/bin/env bash
# ÇIPLAK ZİNCİR (BARE CHAIN) NÖBETLERİ — mutasyon koşumu (2026-09-11).
#
# İki nöbet birlikte koşar:
#   tests/icerik/ciplak-zincir-nobet.test.ts        (YASA-1…8  · içerik, 48b44e5)
#   tests/icerik/ciplak-zincir-yuzey-nobet.test.ts  (YASA-9…17 · yüzey + hareket)
# Her mutasyon KENDİ yasasını kırar; iki KONTROL yeşil KALMAK zorundadır.
#
# YEDEK ÖNCE DİSKE ([[bitiş tanımı]]: `finally` öldürülen süreçte KOŞMAZ).
# NO-OP MUTASYON KANIT DEĞİLDİR: her perl'den sonra dosya gerçekten değişti mi
# ölçülür; değişmediyse karne "!!! NO-OP !!!" der.
# DERLENMEYEN MUTASYON KANIT DEĞİLDİR: "Test suite failed to run" görülürse
# karne "!!! DERLENMEDI !!!" der — kırmızı ama yanlış sebepten.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
ICERIK="$KOK/src/content/ciplak-zincir/ciplak-zincir.icerik.ts"
YUZEY="$KOK/src/content/ciplak-zincir/ciplak-zincir.yuzey.ts"
YEDEK_DIZIN="$KOK/tools/nobet/yedek"
YEDEK_I="$YEDEK_DIZIN/ciplak-zincir.icerik.ts.YEDEK"
YEDEK_Y="$YEDEK_DIZIN/ciplak-zincir.yuzey.ts.YEDEK"
KARNE="$KOK/tools/nobet/ciplak-zincir-mutasyon-karnesi.txt"
NOBETLER="tests/icerik/ciplak-zincir-nobet.test.ts tests/icerik/ciplak-zincir-yuzey-nobet.test.ts"

mkdir -p "$YEDEK_DIZIN"
cp "$ICERIK" "$YEDEK_I" || exit 1
cp "$YUZEY" "$YEDEK_Y" || exit 1
: > "$KARNE"
echo "ÇIPLAK ZİNCİR mutasyon karnesi — $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$KARNE"
echo "nöbetler: $NOBETLER" >> "$KARNE"
echo "" >> "$KARNE"

degisti() { # $1=hedef $2=yedek → 0 değiştiyse
  ! cmp -s "$1" "$2"
}

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural $4=hedef(I|Y|-)
  local ham kod cikti
  ham=$(cd "$KOK" && npx jest $NOBETLER 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan
  kirilan=$(echo "$cikti" | grep -oE '● [^›]+ › ' | sed 's/● //; s/ › $//' | sort -u | tr '\n' '|')
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  if echo "$cikti" | grep -q "Test suite failed to run"; then hukum="!!! DERLENMEDI !!!"; fi
  local mut="—"
  case "$4" in
    I) degisti "$ICERIK" "$YEDEK_I" && mut="değişti" || { mut="NO-OP"; hukum="!!! NO-OP !!!"; } ;;
    Y) degisti "$YUZEY" "$YEDEK_Y" && mut="değişti" || { mut="NO-OP"; hukum="!!! NO-OP !!!"; } ;;
  esac
  printf '%-8s %-46s bekle=%-8s sonuc=%-8s %s\n        kural: %s\n        dosya: %s\n        kirilan: %s\n' \
    "$1" "$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)" "$2" "$sonuc" "$hukum" "$3" "$mut" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK_I" "$ICERIK"
  cp "$YEDEK_Y" "$YUZEY"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban" "-"

# ═══ İÇERİK NÖBETİ (YASA-1…8) — 48b44e5'te kanıtsız kalmıştı ═══════════════
perl -0pi -e "s/  skor: 0,/  skor: 1,/" "$ICERIK"
kos "M1" "KIRMIZI" "YASA-3 çarpan yok (skor etkisi 0→1)" "I"

perl -0pi -e "s/if \(!bos\(okuma\.acilis\)\) \{/if (false && !bos(okuma.acilis)) {/" "$ICERIK"
kos "M2" "KIRMIZI" "YASA-4 iki uç okunur (açılış ucu kör edildi)" "I"

perl -0pi -e "s/en: 'You were carrying when the run started\.',/en: '',/" "$ICERIK"
kos "M3" "KIRMIZI" "YASA-5 sessiz kayıp yok (bozulma metni boşaltıldı)" "I"

perl -0pi -e "s/return g\.kusanilanSayisi > 0 \|\| g\.rozetPasifi !== null;/return true;/" "$ICERIK"
kos "M4" "KIRMIZI" "YASA-6 bedava zorluk yok (herkese gösterilir oldu)" "I"

perl -0pi -e "s/(enMetin: 'NOTHING CARRIED IT\.',\s*trMetin: null,\s*kanal: 'LFA_COMBO',\s*token: )'brandGold'/\$1'textSecondary'/" "$ICERIK"
kos "M5" "KIRMIZI" "YASA-2 kazanılan ≠ satın alınan (mantra altını düştü)" "I"

perl -0pi -e "s/enMetin: 'BARE CHAIN',/enMetin: 'THE STANDING',/" "$ICERIK"
kos "M6" "KIRMIZI" "YASA-7 tutulmuş ad alınmaz (THE STANDING)" "I"

perl -0pi -e "s/(adTR: 'ULTI YOK',\s*durum: )'REDDEDILDI'/\$1'GECTI'/" "$ICERIK"
kos "M7" "KIRMIZI" "YASA-8 red sebepsiz olmaz (NO ULTI geçti sayıldı)" "I"

perl -0pi -e "s/sembol: 'isOmegatsuTriggered',/sembol: 'isOmegatsuFired',/" "$ICERIK"
kos "M8" "KIRMIZI" "YASA-1 kanal canlı olmalı (uydurma sembol)" "I"

# ═══ YÜZEY NÖBETİ (YASA-9…17) ══════════════════════════════════════════════
perl -0pi -e "s/(export const YUZEY: YuzeyBildirimi = \{\s*dosya: )'CryptoHighway\/View\/Main\/Game\/LFAGame\.swift'/\$1'CryptoHighway\/View\/Main\/Game\/LFAPlayView.swift'/" "$YUZEY"
kos "M9" "KIRMIZI" "YASA-9 yüzey LFA'nın önünde (tap zone'a taşındı)" "Y"

perl -0pi -e "s/minHedefPt: 44,/minHedefPt: 40,/" "$YUZEY"
kos "M10" "KIRMIZI" "YASA-10 44pt (40'a indi)" "Y"

perl -0pi -e "s/trait: 'isButton',/trait: 'isStaticText',/" "$YUZEY"
kos "M11" "KIRMIZI" "YASA-10 VoiceOver DÜĞME (statik metin oldu)" "Y"

perl -0pi -e "s/yol: 'RDLMotion\.honest\(RDLMotion\.state, travel: false\)',/yol: 'withAnimation(.easeInOut(duration: 0.3))',/" "$YUZEY"
kos "M12" "KIRMIZI" "YASA-11 hareket RDL kapısından (ham withAnimation)" "Y"

perl -0pi -e "s/bosluk: false,/bosluk: true,/" "$YUZEY"
kos "M13" "KIRMIZI" "YASA-11 Reduce Motion boşluk değil" "Y"

perl -0pi -e "s/karar: 'PARK-OLCUM',(\s*\},\s*canliVarsayilan: 'SNAP',)/karar: 'EKLENDI',\$1/" "$YUZEY"
kos "M14" "KIRMIZI" "YASA-12 ölçülmeden maliyet eklenmez (olculdu:false + EKLENDI)" "Y"

perl -0pi -e "s/canliVarsayilan: 'SNAP',/canliVarsayilan: 'CROSSFADE',/" "$YUZEY"
kos "M15" "KIRMIZI" "YASA-12 canlı varsayılan SNAP (crossfade sızdı)" "Y"

perl -0pi -e "s/en: 'Carrying\. Unequip above and the chain closes bare\.',/en: '',/" "$YUZEY"
kos "M16" "KIRMIZI" "YASA-13 boş durum sessiz değil (TASIYOR metni boşaldı)" "Y"

perl -0pi -e "s/if \(canta\.kusanilabilirSahiplik > 0\) return 'CIPLAK';/if (canta.kusanilabilirSahiplik > 99) return 'CIPLAK';/" "$YUZEY"
kos "M17" "KIRMIZI" "YASA-13 GÜN-0 gerçek (çanta kör edildi)" "Y"

perl -0pi -e "s/\{ oge: 'sicil\.tutuldu', token: 'brandGold',/{ oge: 'sicil.tutuldu', token: 'textSecondary',/" "$YUZEY"
kos "M18" "KIRMIZI" "YASA-14 kazanılan altın giyer (çentik nötrleşti)" "Y"

perl -0pi -e "s/en: 'Not yet closed bare\.',/en: 'Not yet closed bare. Last chance.',/" "$YUZEY"
kos "M19" "KIRMIZI" "YASA-15 sahte aciliyet yok" "Y"

perl -0pi -e "s/jestler: \['tap'\],/jestler: ['tap', 'longPress'],/" "$YUZEY"
kos "M20" "KIRMIZI" "YASA-13 yalnız tap (yeni jest sızdı)" "Y"

perl -0pi -e "s/const KANAL_YUZEY: string = 'LFA_COMBO';/const KANAL_YUZEY: string = 'SEASON';/" "$YUZEY"
kos "M21" "KIRMIZI" "YASA-16 kanalsız içerik yok (karanlık sistem kanal yazıldı)" "Y"

perl -0pi -e "s/    sira: 3,/    sira: 4,/" "$YUZEY"
kos "M22" "KIRMIZI" "YASA-17 reçete sıralı (sıra bozuldu)" "Y"

# ═══ KONTROL — zararsız değişiklik: nöbet YEŞİL KALMALI ═══════════════════
perl -0pi -e "s/Zaten bunun içindir\./Zaten bunun için var./" "$ICERIK"
kos "KONTROL1" "YESIL" "zararsız TR lore değişikliği (içerik) kural kırmaz" "I"

perl -0pi -e "s/tr: 'Yemin notunu açar\.',/tr: 'Yemin notunu gösterir.',/" "$YUZEY"
kos "KONTROL2" "YESIL" "zararsız TR ipucu değişikliği (yüzey) kural kırmaz" "Y"

cp "$YEDEK_I" "$ICERIK"
cp "$YEDEK_Y" "$YUZEY"
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: icerik $(cmp -s "$ICERIK" "$YEDEK_I" && echo TEMIZ || echo BOZUK) · yuzey $(cmp -s "$YUZEY" "$YEDEK_Y" && echo TEMIZ || echo BOZUK)"
