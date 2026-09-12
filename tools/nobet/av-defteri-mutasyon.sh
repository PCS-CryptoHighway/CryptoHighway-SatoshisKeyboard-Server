#!/usr/bin/env bash
# AV DEFTERİ NÖBETİ — mutasyon koşumu.
#
# YEDEK ÖNCE DİSKE (bitiş tanımı: `finally` öldürülen süreçte KOŞMAZ — yedek
# bellekte tutulursa mutasyon yarıda kesildiğinde depo bozuk kalır).
#
# Her mutasyon KENDİ yasasını kırar; sonunda KONTROL örneği YEŞİL kalmalıdır,
# yoksa nöbet bir kural nöbeti değil "her düzenleme kırmızı" makinesidir.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/content/av-defteri/av-defteri.icerik.ts"
YEDEK="$KOK/tools/nobet/av-defteri.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/av-defteri-mutasyon-karnesi.txt"
NOBET="tests/icerik/av-defteri-nobet.test.ts"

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
  ham=$(cd "$KOK" && npx jest "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  # 🔴 DERLENMEYEN MUTASYON KANIT DEĞİLDİR: jest çıkış kodu, "yasa kırıldı"
  #    ile "hiç koşmadı"yı AYNI gösterir. Üçüncü hâl onları ayırır.
  [ "$(nobet_hukum "$cikti")" = "DERLENMEDI" ] && sonuc="DERLENMEDI"
  local kirilan
  kirilan=$(echo "$cikti" | grep -oE '● AV DEFTERİ NÖBETİ › [^›]+' | sed 's/● AV DEFTERİ NÖBETİ › //' | sort -u | tr '\n' '|')
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  [ "$sonuc" = "DERLENMEDI" ] && hukum="!!! DERLENMEDI - KANIT DEGIL !!!"
  printf '%-8s %-46s bekle=%-8s sonuc=%-8s %s\n         kural: %s\n         kirilan: %s\n' \
    "$1" "$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — YASA-A2: kazanılan ile satın alınan aynı altını giydi
# ⚠ ÇIPA ÇÜRÜMÜŞTÜ: eski hâli `'textSecondary'` arıyordu, içerik o adı
#   `'brandMuted'` olarak taşıyor. Bulunamayan çıpa mutasyonu NO-OP yaptı ve
#   karne on iki tur boyunca yasayı haksız yere suçladı
#   ([[feedback_satir_referansi_curur]] — bulguyu SEMBOLLE çapala).
perl -0pi -e "s/  'brandMuted',\n  'surfaceNeutral',/  'brandGold',\n  'surfaceNeutral',/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-A2 token kumeleri kesismez"

# ── M2 — YASA-A3: hakkın ikinci (satın alınabilir) kaynağı doğdu
perl -0pi -e "s/ikinciKaynak: null as string \| null,/ikinciKaynak: 'GOLD_ILE_HAK' as string | null,/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-A3 hak satilmaz / ikinci kaynak yok"

# ── M3 — YASA-A4: daraltma ekseni TİP yerine elle yazılmış KOD LİSTESİ
perl -0pi -e "s/  yontem: 'TIP' as 'TIP' \| 'KOD_LISTESI',/  yontem: 'KOD_LISTESI' as 'TIP' | 'KOD_LISTESI',/" "$HEDEF"
perl -0pi -e "s/  kodListesi: null as string\[\] \| null,/  kodListesi: ['Body', 'Chip'] as string[] | null,/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-A4 daraltma ekseni TIPtir"

# ── M4 — YASA-A4: boş havuzda ödül düşer (SESSİZ KAYIP)
perl -0pi -e "s/  bosHavuzdaTamHavuzaDus: true,/  bosHavuzdaTamHavuzaDus: false,/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-A4 daraltma hak yemez"

# ── M5 — YASA-A5: eşik uyduruldu (canlı sabitle tutmuyor)
perl -0pi -e "s/    esikDegeri: 316,/    esikDegeri: 300,/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-A5 esik icat edilmez"

# ── M6 — YASA-A6: hedef bildirimine satış cümlesi girdi
perl -0pi -e "s/    enMetin: 'Your target is in range.',/    enMetin: 'Your target is in range. Buy now.',/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-A6 satis cumlesi yok"

# ── M7 — YASA-A7: nakit hedefe ilerleme çubuğu basıldı (teklif rayı)
perl -0pi -e "s/    ilerlemeCubugu: false,/    ilerlemeCubugu: true,/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-A7 nakit hedef sayac almaz"

# ── M8 — YASA-A8: merdiven ters döndü (3. slot 2.'den kolay)
perl -0pi -e "s/    kip: 'HEPSI',/    kip: 'HERHANGI',/" "$HEDEF"
kos "M8" "KIRMIZI" "YASA-A8 merdiven ters donmez"

# ── M9 — YASA-A9: repeatForever onDisappear'sız kaldı
perl -0pi -e "s/    onDisappear: true,/    onDisappear: false,/" "$HEDEF"
kos "M9" "KIRMIZI" "YASA-A9 repeatForever onDisappear ister"

# ── M10 — YASA-A1: kanal kanıtı uydurma bir sembole bağlandı
perl -0pi -e "s/sembol: 'isFirstChainOfDay', rol: 'tanim'/sembol: 'isFirstChainOfEveryDay', rol: 'tanim'/" "$HEDEF"
kos "M10" "KIRMIZI" "YASA-A1 kanal CANLI olmali (tanim rolu)"

# ── KONTROL — zararsız TR metin değişikliği: nöbet YEŞİL KALMALI
perl -0pi -e "s/    adTR: 'ODAK',/    adTR: 'ODAK NOKTASI',/" "$HEDEF"
kos "KONTROL" "YESIL" "zararsiz TR metin degisikligi kurali kirmaz"

cp "$YEDEK" "$HEDEF"
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: $(cmp -s "$HEDEF" "$YEDEK" && echo TEMIZ || echo BOZUK)"
