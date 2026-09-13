#!/usr/bin/env bash
# GÜN DEFTERİ NÖBETİ — mutasyon koşumu.
#
# NİYE VAR: nöbet 59 adlandırılmış yasa taşıyor ve HEPSİ yeşil — ama hiçbiri
# KIRILABİLDİĞİNİ göstermemişti. Kırılamayan bir yasa bir süstür; 59 yeşil
# satır, 59 ölçüm anlamına gelmez ([[feedback_vakum_basari]]).
#
# YEDEK ÖNCE DİSKE: `finally` öldürülen süreçte KOŞMAZ. Yedek bellekte
# tutulursa mutasyon yarıda kesildiğinde depo BOZUK kalır.
#
# ⚠ KURU=1 → testi KOŞMAZ, yalnız "mutasyon gerçekten uygulandı mı"yı ölçer.
#   Eşleşmeyen bir perl ifadesi SESSİZ YEŞİL üretir: taban kendini sınamış
#   olur ve karne bir başarı gibi okunur.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/content/gun-defteri/gun-defteri.icerik.ts"
YEDEK="$KOK/tools/nobet/gun-defteri.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/gun-defteri-mutasyon-karnesi.txt"
NOBET="tests/icerik/gun-defteri-nobet.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"
{
  echo "GÜN DEFTERİ — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M')"
  echo "hedef : $HEDEF"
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
  local kirilan sayim
  kirilan=$(echo "$cikti" | grep -oE '● GÜN DEFTERİ NÖBETİ › [^›]+' | sed 's/● GÜN DEFTERİ NÖBETİ › //' | sort -u | tr '\n' '|')
  sayim=$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  # "Tests: 0 total" bir başarı değil bir KÖRLÜKTÜR — derlenmeyen mutasyon kanıt değildir.
  #
  # 🔴 KALIP EŞLEŞMESİ YANLIŞTI (2026-09-13, gün defteri koşumunda patladı):
  #    `*"0 total"*` ifadesi "60 total" ile de EŞLEŞİR ("6" + "0 total") ve
  #    doğru hükmü EZER. Karne 13 satırın 13'üne "DERLENMEDI" damgası vurdu;
  #    oysa 13'ü de doğru davranmıştı. Aracın kendi körlük kontrolü SAHTE
  #    ALARM üretiyordu — yani kontrolün başarısızlığı bir bulgu gibi
  #    görünüyordu ([[feedback_vakum_basari]]).
  #    ⚠ Bu hata emsalde de vardı ve UYUYORDU: o süitin test sayısı sıfırla
  #      bitmediği için hiç patlamamıştı. Sayı karşılaştırması metin
  #      eşleşmesinin yerini aldı.
  local toplam
  toplam=$(printf '%s' "$sayim" | grep -oE '[0-9]+ total' | grep -oE '^[0-9]+')
  [ "${toplam:-0}" -eq 0 ] && hukum="!!! DERLENMEDI — KANIT DEGIL !!!"
  printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n          kirilan : %s\n' \
    "$1" "$sayim" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — YASA-1: KULLANILAN kanal sözlükten düşürüldü ⇒ 9 satır kanalsız kalır
#   ⚠ İLK HÂLİ 'VIP'İ SİLİYORDU VE KAÇIRDI: o kanalı HİÇBİR satır kullanmıyor
#     (ölçüldü), yani mutasyon yasayı değil BOŞLUĞU sınıyordu. Kötü seçilmiş
#     bir mutasyon, yasayı zayıf göstermez — mutasyonu zayıf gösterir.
perl -0pi -e "s/  'HIGHWAY_PASS',\n/  /" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-1 kanalsiz icerik yok (KULLANILAN kanal silindi)"

# ── M2 — YASA-2: SATIN_ALIM tarafina ALTIN sizdi
perl -0pi -e "s/export const SATIN_ALIM_TOKENLARI: readonly string\[\] = \[\n  'brandMuted',/export const SATIN_ALIM_TOKENLARI: readonly string[] = [\n  'brandGold',\n  'brandMuted',/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-2 kazanilan != satin alinan gorsel dili"

# ── M3 — YASA-3: dort ritimden biri silindi (her sayac BIR saate bagli)
perl -0pi -e "s/export const RITIMLER: readonly Ritim\[\] = \['GUN', 'HAFTA', 'SEZON', 'KALICI'\] as const;/export const RITIMLER: readonly Ritim[] = ['GUN', 'HAFTA', 'SEZON'] as const;/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-3 her sayac bir saate bagli"

# ── M4 — YASA-5: sessiz kayipta ETKILENMEYENLER listesi bosaltildi
perl -0pi -e "s/  etkilenmeyenler: \['score', 'P1X', 'drop'\] as readonly string\[\],/  etkilenmeyenler: [] as readonly string[],/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-5 kota sessiz dusmez (etkilenmeyen ADIYLA yazilir)"

# ── M5 — YASA-5b: tavan PUAN sayiyor ilan edildi (x2'de tavan degisir yalani)
perl -0pi -e "s/  sayilan: 'olay',\n  sayilmayan: 'puan',/  sayilan: 'puan',\n  sayilmayan: 'olay',/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-5b tavan OLAY sayar, puan degil"

# ── M6 — YASA-5c: x2 etkinlikte tavan DEGISIR ilan edildi
perl -0pi -e "s/  tavanDegisirMi: false,/  tavanDegisirMi: true,/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-5c x2 tavani degistirmez, olayin DEGERINI degistirir"

# ── M7 — YASA-7: telafi yolu ICAT edildi
perl -0pi -e "s/  telafiYolu: null as string \| null,/  telafiYolu: 'TELAFI_JETONU' as string | null,/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-7 erteleme kalici olarak yoktur"

# ── M8 — YASA-7b: kota PARAYLA yenilenebilir ilan edildi
perl -0pi -e "s/  parayla: false,\n  \/\*\* Reklamla yenilenebilir mi. \*\/\n  reklamla: false,/  parayla: true,\n  \/** Reklamla yenilenebilir mi. *\/\n  reklamla: false,/" "$HEDEF"
kos "M8" "KIRMIZI" "YASA-7b kota parayla yenilenmez"

# ── M9 — YASA-7c: defter SATILIR ilan edildi
perl -0pi -e "s/export const SATIS = \{\n  satilir: false,/export const SATIS = {\n  satilir: true,/" "$HEDEF"
kos "M9" "KIRMIZI" "YASA-7c defter satilmaz"

# ── M10 — YASA-7d: yasak afordanslardan biri listeden dusuruldu
perl -0pi -e "s/    'STREAK_FREEZE',\n//" "$HEDEF"
kos "M10" "KIRMIZI" "YASA-7d yasak afordans listesi erimez"

# ── KONTROL-1 — zararsiz degisiklik (yorum) YESIL kalmali
perl -0pi -e "s/\/\*\* Görsel dil ayrımı/\/** (kontrol) Görsel dil ayrımı/" "$HEDEF"
kos "K1" "YESIL" "KONTROL: yorum degisikligi yasayi kirmaz"

# ── KONTROL-2 — bosluk/siralama degisikligi YESIL kalmali
perl -0pi -e "s/export const KAZANIM_TOKENLARI: readonly string\[\] = \['brandGold'\] as const;/export const KAZANIM_TOKENLARI: readonly string[] = [ 'brandGold' ] as const;/" "$HEDEF"
kos "K2" "YESIL" "KONTROL: bosluk yasayi kirmaz"

cp "$YEDEK" "$HEDEF"
echo "─────────────────────────────────────────────────────────────────────" >> "$KARNE"
grep -c "TUTTU" "$KARNE" >> /dev/null
{
  echo "TUTTU   : $(grep -c 'TUTTU' "$KARNE")"
  echo "KACIRDI : $(grep -c 'KACIRDI' "$KARNE")"
  echo "ESLESMEDI: $(grep -c 'ESLESMEDI' "$KARNE")"
} >> "$KARNE"
cat "$KARNE"
