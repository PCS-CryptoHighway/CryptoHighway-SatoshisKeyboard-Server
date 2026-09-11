#!/usr/bin/env bash
# ENVANTER HARİTASI (THE MAP) NÖBETİ — mutasyon koşumu (2026-09-11).
#
# Nöbet: tests/icerik/envanter-haritasi-nobet.test.ts (YASA-12…23 · içerik + yüzey + hareket)
# Mekanizma yasaları (YASA-1…11) tests/item/envanter-kanal-nobeti.test.ts'te — o süit
# burada KOŞMAZ; bu betik yalnız İÇERİK bildirimlerini yaralar.
# Her mutasyon KENDİ yasasını kırar; iki KONTROL yeşil KALMAK zorundadır.
#
# KOŞUM YOLU: `npm run test:izole -- <nöbet>` — ajan/paralel koşumda tek izinli yol
# (kendi geçici kutusu, localhost, .env kopyası YOK). Nöbet saf (DB'ye dokunmaz) ama
# yol yine aynı: kural "saf test hariç" demez.
#
# YEDEK ÖNCE DİSKE ([[bitiş tanımı]]: `finally` öldürülen süreçte KOŞMAZ).
# NO-OP MUTASYON KANIT DEĞİLDİR: her perl'den sonra dosya gerçekten değişti mi
# ölçülür; değişmediyse karne "!!! NO-OP !!!" der.
# DERLENMEYEN MUTASYON KANIT DEĞİLDİR: "Test suite failed to run" görülürse
# karne "!!! DERLENMEDI !!!" der — kırmızı ama yanlış sebepten.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
ICERIK="$KOK/src/content/envanter-haritasi/envanter-haritasi.icerik.ts"
YUZEY="$KOK/src/content/envanter-haritasi/envanter-haritasi.yuzey.ts"
YEDEK_DIZIN="$KOK/tools/nobet/yedek"
YEDEK_I="$YEDEK_DIZIN/envanter-haritasi.icerik.ts.YEDEK"
YEDEK_Y="$YEDEK_DIZIN/envanter-haritasi.yuzey.ts.YEDEK"
KARNE="$KOK/tools/nobet/envanter-haritasi-mutasyon-karnesi.txt"
NOBET="tests/icerik/envanter-haritasi-nobet.test.ts"

mkdir -p "$YEDEK_DIZIN"
cp "$ICERIK" "$YEDEK_I" || exit 1
cp "$YUZEY" "$YEDEK_Y" || exit 1
: > "$KARNE"
echo "ENVANTER HARİTASI (THE MAP) mutasyon karnesi — $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$KARNE"
echo "nöbet: $NOBET · koşum: npm run test:izole (süreç başına ayrı kutu)" >> "$KARNE"
echo "yedek: $YEDEK_I · $YEDEK_Y" >> "$KARNE"
echo "" >> "$KARNE"

degisti() { # $1=hedef $2=yedek → 0 değiştiyse
  ! cmp -s "$1" "$2"
}

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural $4=hedef(I|Y|-)
  local ham kod cikti
  ham=$(cd "$KOK" && npm run test:izole -- "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan
  kirilan=$(echo "$cikti" | grep -oE '● [^›]+ › ' | sed 's/● //; s/ › $//' | sort -u | tr '\n' '|')
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  # "failed to run" iki şey olabilir: TS tanısı (DERLENMEDI — kanıt değil) ya da
  # süit toplanırken atılan çalışma zamanı hatası (KOSMADI — sebep karnede yok).
  # İkisi de ayrı damgalanır; hiçbiri TUTTU sayılmaz.
  if echo "$cikti" | grep -q "Test suite failed to run"; then
    if echo "$cikti" | grep -qE "TS[0-9]{4}:"; then hukum="!!! DERLENMEDI !!!"; else hukum="!!! KOSMADI (calisma zamani) !!!"; fi
  fi
  if echo "$cikti" | grep -q "migrate reset düştü"; then hukum="!!! KUTU KURULAMADI !!!"; fi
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

# ═══ YASA-12 · KANALSIZ İÇERİK YOK ═══════════════════════════════════════════
perl -0pi -e "s/cagriSembolu: 'resolveDrop\(userId, dropTier\)',/cagriSembolu: 'resolveDrop(userId, dropTierX)',/" "$ICERIK"
kos "M1" "KIRMIZI" "YASA-12 kanal çağrısı CANLI olmalı (uydurma sembol)" "I"

perl -0pi -e "s/const KANAL_YUZEY: string = 'LFA_DROP';/const KANAL_YUZEY: string = 'SEASON_TIER';/" "$YUZEY"
kos "M2" "KIRMIZI" "YASA-12 kapalı küme (karanlık kanal yüzey kanalı yazıldı)" "Y"

# ═══ YASA-13 · AYNA ══════════════════════════════════════════════════════════
perl -0pi -e "s/iskelet\('harita\.card\.unheld', 'KART', 'NOT HELD', 'ELDE DEĞİL'\),/iskelet('harita.card.unheld', 'KART', 'NOT OWNED', 'ELDE DEĞİL'),/" "$ICERIK"
kos "M3" "KIRMIZI" "YASA-13 iOS ≡ sunucu (EN değeri iOS tablosundan ayrıştı)" "I"

# ═══ YASA-14 · KAZANILAN ≠ SATIN ALINAN ══════════════════════════════════════
perl -0pi -e "s/export const ODEME_TOKENLARI: readonly string\[\] = \['colorTextDark'\] as const;/export const ODEME_TOKENLARI: readonly string[] = ['brandGold'] as const;/" "$ICERIK"
kos "M4" "KIRMIZI" "YASA-14 ödeme altın giydi" "I"

perl -0pi -e "s/const kanallar = kanallariCoz\(kalem, GUN0_BAGLAMI\);/const kanallar = [...kanallariCoz(kalem, GUN0_BAGLAMI)].reverse();/" "$ICERIK"
kos "M5" "KIRMIZI" "YASA-14 ödeme SONDA (tablo satırı ters çevrildi — ikinci karar)" "I"

# ═══ YASA-15 · TABLO TÜRETİLİR ═══════════════════════════════════════════════
# ⚠ İLK KOŞUM DERSİ (2026-09-11): `const masterItems = ` deseni dosyanın BAŞLIK
# YORUMUNDA da geçiyor; ilk eşleşme yorumdu, kod değişmedi, nöbet yeşil kaldı
# (yorum kodu taklit eder). Desen KOD satırına çapalandı: `const blok = /…`.
perl -0pi -e "s#const blok = /const masterItems = #const blok = /const masterItemsX = #" "$ICERIK"
kos "M6" "KIRMIZI" "YASA-15 derivasyon kör olunca SESSİZ kalmaz (master bloğu bulunamaz)" "I"

# ═══ YASA-16 · KARANLIK KANAL YAZILMAZ ═══════════════════════════════════════
perl -0pi -e "s/bayraklar: \{ QUESTS_ENABLED: false, SEASON_ENABLED: false, EVENTS_ENABLED: false \},/bayraklar: { QUESTS_ENABLED: false, SEASON_ENABLED: true, EVENTS_ENABLED: false },/" "$ICERIK"
kos "M7" "KIRMIZI" "YASA-16 gün-0 bağlamında bayrak açıldı" "I"

# ═══ YASA-17 · HAREKET RDL KAPISINDAN ════════════════════════════════════════
perl -0pi -e "s/yol: 'RDLMotion\.akici\(RDLMotion\.reveal\) \{ acik\.toggle\(\) \}',/yol: 'withAnimation(.easeInOut(duration: 0.3)) { acik.toggle() }',/" "$YUZEY"
kos "M8" "KIRMIZI" "YASA-17 ham withAnimation (Reduce Motion kapısını atlar)" "Y"

perl -0pi -e "s/  reveal: 0\.22,/  reveal: 0.3,/" "$YUZEY"
kos "M9" "KIRMIZI" "YASA-17 token süresi RDLMotion.swift'ten ayrıştı" "Y"

# ═══ YASA-18 · ÖLÇÜLMEDEN MALİYET EKLENMEZ ═══════════════════════════════════
perl -0pi -e "s/^  kareButcesi: \{ olculdu: false, ms: null, dayanak: DAYANAK, karar: 'PARK-OLCUM' \},/  kareButcesi: { olculdu: false, ms: null, dayanak: DAYANAK, karar: 'EKLENDI' },/m" "$YUZEY"
kos "M10" "KIRMIZI" "YASA-18 ölçülmeden EKLENDI yazıldı" "Y"

perl -0pi -e "s/canliVarsayilan: 'SNAP',/canliVarsayilan: 'CROSSFADE',/" "$YUZEY"
kos "M11" "KIRMIZI" "YASA-18 canlı varsayılan SNAP (crossfade sızdı)" "Y"

# ═══ YASA-19 · 44pt + VOICEOVER DÜĞME ════════════════════════════════════════
perl -0pi -e "s/minHedefPt: 44,/minHedefPt: 40,/" "$YUZEY"
kos "M12" "KIRMIZI" "YASA-19 44pt (40'a indi)" "Y"

perl -0pi -e "s/trait: 'isButton',/trait: 'isStaticText',/" "$YUZEY"
kos "M13" "KIRMIZI" "YASA-19 VoiceOver DÜĞME (statik metin oldu)" "Y"

# ═══ YASA-20 · BOŞ DURUM + TESLİMAT ══════════════════════════════════════════
perl -0pi -e "s/kapi: 'router\.pushQuantumForge\(\)',/kapi: null,/" "$YUZEY"
kos "M14" "KIRMIZI" "YASA-20 her-mevki-elde kapısız kaldı" "Y"

perl -0pi -e "s/iOSHead: false,/iOSHead: true,/" "$YUZEY"
kos "M15" "KIRMIZI" "YASA-20 teslimat yalanı (HEAD'de var dendi; git hayır diyor)" "Y"

# ═══ YASA-21 · YASAK SÖZLÜKLER + DÜRTÜ ═══════════════════════════════════════
perl -0pi -e "s/'Every piece names its road\. Nothing here is hidden\.',/'Every piece names its road. Last chance.',/" "$ICERIK"
kos "M16" "KIRMIZI" "YASA-21 sahte aciliyet (son şans dili)" "I"

perl -0pi -e "s/export const KIRMIZI_ROZET_SAYISI = 0 as number;/export const KIRMIZI_ROZET_SAYISI = 1 as number;/" "$ICERIK"
kos "M17" "KIRMIZI" "YASA-21 kırmızı rozet basıldı" "I"

# ═══ YASA-22 · KOPYALANMAYACAKLAR GEREKÇELİ ══════════════════════════════════
perl -0pi -e "s/neden: 'Kilit \"kapalı\"yı söyler; biz ŞARTI söyleriz\. Silüet \+ \"NOT HELD\" \+ yol\.',/neden: 'almadık.',/" "$ICERIK"
kos "M18" "KIRMIZI" "YASA-22 gerekçesiz red" "I"

# ═══ YASA-23 · EĞRİ KODLA AYNI ═══════════════════════════════════════════════
perl -0pi -e "s/export const COMBO_BONUS_CARPANI = 0\.0001 as const;/export const COMBO_BONUS_CARPANI = 0.001 as const;/" "$ICERIK"
kos "M19" "KIRMIZI" "YASA-23 formül sabiti koddan ayrıştı" "I"

# ═══ KONTROL — zararsız değişiklik: nöbet YEŞİL KALMALI ══════════════════════
perl -0pi -e "s/'Elinde olmayan parça bir eksik değil\. Bir yön\.',/'Elinde olmayan parça bir eksik değil; bir yön.',/" "$ICERIK"
kos "KONTROL1" "YESIL" "zararsız TR lore değişikliği (içerik) kural kırmaz" "I"

perl -0pi -e "s/\(İÇ-A1 deseni\)\.',/(İÇ-A1 deseni, 2026-09-11).',/" "$YUZEY"
kos "KONTROL2" "YESIL" "zararsız konum notu değişikliği (yüzey) kural kırmaz" "Y"

cp "$YEDEK_I" "$ICERIK"
cp "$YEDEK_Y" "$YUZEY"
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: icerik $(cmp -s "$ICERIK" "$YEDEK_I" && echo TEMIZ || echo BOZUK) · yuzey $(cmp -s "$YUZEY" "$YEDEK_Y" && echo TEMIZ || echo BOZUK)"
