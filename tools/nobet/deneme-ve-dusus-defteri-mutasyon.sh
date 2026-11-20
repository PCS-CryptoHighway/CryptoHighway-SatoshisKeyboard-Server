#!/usr/bin/env bash
# THE PROVING (SINANMA DEFTERİ) NÖBETİ — mutasyon koşumu.
#
# YEDEK ÖNCE DİSKE ([[bitiş tanımı]]: `finally` öldürülen süreçte KOŞMAZ —
# yedek bellekte tutulursa mutasyon yarıda kesildiğinde depo bozuk kalır).
#
# İKİ HEDEF: sunucu bildirimi VE iOS aynası (YASA-12 ancak ayna kırılınca sınanır).
set -u

KOK="$HOME/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
# #411: iOS kökü pre-push / src/core/ios-koku.ts ile aynı sıra (eski ev dizini kopyası çıktı).
_DEPO="$(cd "$(dirname "$0")/../.." && pwd)"
IOS="${CHW_IOS_KOK:-${CRYPTOHIGHWAY_IOS_KOK:-${CHW_IOS_DIR:-$(dirname "$_DEPO")/IOS}}}"
[ -d "$IOS" ] || { echo "IOS_KOKU_YOK: $IOS yok — CHW_IOS_KOK=<iOS sk ağacı> ver" >&2; exit 2; }
HEDEF="$KOK/src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik.ts"
AYNA="$IOS/ContentPacks/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri-icerik.json"
YEDEK="$KOK/tools/nobet/deneme-ve-dusus-defteri.icerik.ts.YEDEK"
AYNA_YEDEK="$KOK/tools/nobet/deneme-ve-dusus-defteri-ayna.json.YEDEK"
KARNE="$KOK/tools/nobet/deneme-ve-dusus-defteri-mutasyon-karnesi.txt"
NOBET="tests/icerik/deneme-ve-dusus-defteri-nobet.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
cp "$AYNA" "$AYNA_YEDEK" || exit 1
: > "$KARNE"
{
  echo "THE PROVING — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M')"
  echo "hedef : $HEDEF"
  echo "ayna  : $AYNA"
  echo "nöbet : $NOBET  (izole DB, scripts/test-izole.sh)"
  echo "─────────────────────────────────────────────────────────────────────"
} >> "$KARNE"

# KURU=1 → testi KOŞMAZ, yalnız "mutasyon gerçekten uygulandı mı"yı ölçer.
# Eşleşmeyen bir perl ifadesi SESSİZ YEŞİL üretir: taban kendini sınamış olur
# ve karne bir başarı gibi okunur ([[feedback_vakum_basari]]).
KURU="${KURU:-0}"

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural
  local ham kod cikti

  # ── MUTASYON GERÇEKTEN UYGULANDI MI (M0 ve KONTROL'ler dahil değil) ──
  if [ "$1" != "M0" ]; then
    if cmp -s "$HEDEF" "$YEDEK" && cmp -s "$AYNA" "$AYNA_YEDEK"; then
      printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n' \
        "$1" "(mutasyon dosyaya DEGMEDI)" "$2" "UYGULANMADI" "!!! ESLESMEDI — KANIT DEGIL !!!" "$3" >> "$KARNE"
      cp "$YEDEK" "$HEDEF"; cp "$AYNA_YEDEK" "$AYNA"
      return
    fi
  fi

  if [ "$KURU" = "1" ]; then
    printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n' \
      "$1" "(KURU — test kosulmadi)" "$2" "UYGULANDI" "—" "$3" >> "$KARNE"
    cp "$YEDEK" "$HEDEF"; cp "$AYNA_YEDEK" "$AYNA"
    return
  fi
  # ⚠ Ajan/paralel koşumda test YALNIZ izole betikle (CLAUDE.md güvenlik çiti).
  ham=$(cd "$KOK" && bash scripts/test-izole.sh "$NOBET" 2>&1)
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan sayim
  kirilan=$(echo "$cikti" | grep -oE '● THE PROVING NÖBETİ › [^›]+' | sed 's/● THE PROVING NÖBETİ › //' | sort -u | tr '\n' '|')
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
  cp "$AYNA_YEDEK" "$AYNA"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — YASA-1: kanal sözlükten düşürüldü ⇒ metinler kanalsız kalır
perl -0pi -e "s/  'QUEST', 'HIGHWAY_PASS', 'VIP', 'ETKINLIK', 'REFORGE', 'TERMINAL',/  'QUEST', 'HIGHWAY_PASS', 'VIP', 'ETKINLIK', 'TERMINAL',/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-1 kanalsiz icerik yok"

# ── M2 — YASA-2: kanal kanıtı uydurma bir sembole bağlandı (TANIM rolü)
perl -0pi -e "s/tanimSembolu: 'export function calcBaseChance',/tanimSembolu: 'export function calcDropChance',/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-2 kanal CANLI olmali (tanim rolu)"

# ── M3 — YASA-2: bayraksızlık İDDİA edilip ölçüm terse çevrildi
perl -0pi -e "s/    bayrakli: false,\n    bayrakOlcumDizini: 'src\/features\/refinement',/    bayrakli: true,\n    bayrakOlcumDizini: 'src\/features\/refinement',/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-2 bayraksizlik OLCUM (iddia degil)"

# ── M4 — YASA-3: KAYIT satırı ALTIN giydi (kayıt ödül gibi giyinemez)
perl -0pi -e "s/    adEN: 'ATTEMPT',\n    adTR: 'DENEME',\n    token: 'colorTextDark',/    adEN: 'ATTEMPT',\n    adTR: 'DENEME',\n    token: 'brandGold',/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-3 kazanilan != satin alinan (kayit altin giyemez)"

# ── M5 — YASA-3b: altın giyen parçanın kazanım tarifi söküldü
perl -0pi -e "s/    kazanimTarifiEN: 'A line is written/    kazanimTarifiEN_kapali: 'A line is written/" "$HEDEF"
perl -0pi -e "s/    kazanimTarifiEN: 'Write the first line: commit one reforge at a shown rate under 100%.',\n//" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-3b altin giyen KAZANIM TARIFI tasir"

# ── M6 — YASA-4: defter bulanıklaştırılabilir ilan edildi ("tamamını aç" kapısı)
perl -0pi -e "s/  bulaniklastirilabilir: false,/  bulaniklastirilabilir: true,/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-4 satilmaz · kilitlenmez · bulaniklastirilmaz"

# ── M7 — YASA-5: EŞİK satırı (fiyat) ORAN ortalamasına sokuldu
perl -0pi -e "s/    ilanTuru: 'ESIK',\n    altToplamaGirer: false,/    ilanTuru: 'ESIK',\n    altToplamaGirer: true,/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-5 iki olcek tek ortalamaya girmez"

# ── M8 — YASA-6: okuma eşiği bandı sağlamayan bir n'e indirildi
perl -0pi -e "s/    enAzDeneme: 19,/    enAzDeneme: 12,/" "$HEDEF"
kos "M8" "KIRMIZI" "YASA-6 bant binom formuluyle yeniden hesaplanir"

# ── M9 — YASA-6b: küçük N yüzde yazmaya başladı (4 denemenin yuzdesi gurultudur)
perl -0pi -e "s/    bantPuan: 0,\n    yuzdeGoster: false,/    bantPuan: 0,\n    yuzdeGoster: true,/" "$HEDEF"
kos "M9" "KIRMIZI" "YASA-6b kucuk N yuzde yazmaz"

# ── M10 — YASA-7: geriye dönük yazım açıldı (gosterilen oran yalan olurdu)
perl -0pi -e "s/  geriyeDonukYazim: false,/  geriyeDonukYazim: true,/" "$HEDEF"
kos "M10" "KIRMIZI" "YASA-7 gecmis uydurulmaz"

# ── M11 — YASA-8: kumar sözlüğü sızdı
perl -0pi -e "s/a percentage here would be noise, not a measurement\./a percentage here would be noise, not a measurement. Feeling lucky?/" "$HEDEF"
kos "M11" "KIRMIZI" "YASA-8 kumar sozlugu yasak"

# ── M12 — YASA-9: sahte aciliyet dili sızdı
perl -0pi -e "s/Shown %1\\\$d%% · yours %2\\\$d%% · %3\\\$d attempts\. ±%4\\\$d points\.',\n    trMetin: 'Gösterilen/Shown %1\\\$d%% · yours %2\\\$d%% · %3\\\$d attempts. ±%4\\\$d points. Hurry.',\n    trMetin: 'Gösterilen/" "$HEDEF"
kos "M12" "KIRMIZI" "YASA-9 sahte aciliyet yok"

# ── M13 — YASA-10: ölçülmemiş maliyet PARK'tan çıkarılıp "üretildi" ilan edildi
perl -0pi -e "s/    tekAtisMs: 220,\n    durum: 'PARK-OLCUM',/    tekAtisMs: 220,\n    durum: 'URETILDI',/" "$HEDEF"
kos "M13" "KIRMIZI" "YASA-10 olculmemis maliyet eklenmez"

# ── M14 — YASA-10b: ıska birikimine kutlama takıldı (ceremony 0 kurali)
perl -0pi -e "s/    durum: 'PARK-OLCUM',\n    ceremony: false,\n  \},\n  \{\n    kimlik: 'hareket.alttoplam.kademe',/    durum: 'PARK-OLCUM',\n    ceremony: true,\n  },\n  {\n    kimlik: 'hareket.alttoplam.kademe',/" "$HEDEF"
kos "M14" "KIRMIZI" "YASA-10b kutlama uretilmez (ceremony 0)"

# ── M15 — YASA-11: LFA'ya dokunuldu
perl -0pi -e "s/  combo: 'yok',/  combo: 'okunur',/" "$HEDEF"
kos "M15" "KIRMIZI" "YASA-11 LFA donuk"

# ── M16 — YASA-13: boş durum bir satış çağrısı kazandı
perl -0pi -e "s/  bosDurumCagrisi: null as string \| null,/  bosDurumCagrisi: 'Buy a boost scroll' as string | null,/" "$HEDEF"
kos "M16" "KIRMIZI" "YASA-13 bos durum CTA tasimaz"

# ── M17 — YASA-14: referans IP'si metne sızdı
perl -0pi -e "s/    enMetin: 'Shown %1\\\$d%% · yours %2\\\$d%% · %3\\\$d attempts\. ±%4\\\$d points\.',\n    trMetin: 'Gösterilen %%%1\\\$d · senin %%%2\\\$d · %3\\\$d deneme\. ±%4\\\$d puan\.',\n    kanal: 'REFORGE',\n    token: 'brandGold',/    enMetin: 'Shown %1\\\$d%% · yours %2\\\$d%% · %3\\\$d attempts. ±%4\\\$d points. Replay available.',\n    trMetin: 'Gösterilen %%%1\\\$d · senin %%%2\\\$d · %3\\\$d deneme. ±%4\\\$d puan.',\n    kanal: 'REFORGE',\n    token: 'brandGold',/" "$HEDEF"
kos "M17" "KIRMIZI" "YASA-14 IP alinmaz"

# ── M18 — YASA-12: iOS AYNASI sunucudan ayrıştı (ad kaydı)
perl -0pi -e 's/"ad_EN": "THE PROVING"/"ad_EN": "THE RECKONING"/' "$AYNA"
kos "M18" "KIRMIZI" "YASA-12 ayna sunucuyla birebir"

# ── M19 — YASA-12b: ayna satır grameri sessizce kaydı (ölçek adı değişti)
perl -0pi -e 's/"ilanTuru": "ESIK"/"ilanTuru": "ORAN"/' "$AYNA"
kos "M19" "KIRMIZI" "YASA-12b ayna satir grameri birebir"

# ── KONTROL-1 — zararsız gerekçe metni değişikliği: nöbet YEŞİL KALMALI
# (yoksa nöbet "her düzenleme kırmızı" makinesidir, kural nöbeti değil)
perl -0pi -e "s/  sebep: 'Iska biriktirmek bir kazanim degildir; esik gecisi sessizdir.',/  sebep: 'Iska biriktirmek bir kazanim degildir; esik gecisi sessiz kalir.',/" "$HEDEF"
kos "KONTROL-1" "YESIL" "zararsiz gerekce metni kurali kirmaz"

# ── KONTROL-2 — YASAK ANAHTAR bir YORUMUN İÇİNDE: nöbet YEŞİL KALMALI
# ([[feedback_yorum_kodu_taklit_eder]]: kusuru anlatan yorum kusurun metnini alintilar)
perl -0pi -e "s/\/\*\* Bu bildirimin bugünkü hâli — tek cümlede. \*\//\/\*\* Bu bildirimin bugünkü hâli — tek cümlede. Ornek YASAK anahtar: fiyat: 999 \*\//" "$HEDEF"
kos "KONTROL-2" "YESIL" "yorum icindeki yasak anahtar kurali kirmaz"

cp "$YEDEK" "$HEDEF"
cp "$AYNA_YEDEK" "$AYNA"
{
  echo "─────────────────────────────────────────────────────────────────────"
  echo "geri yuklendi (bildirim): $(cmp -s "$HEDEF" "$YEDEK" && echo TEMIZ || echo BOZUK)"
  echo "geri yuklendi (ayna)    : $(cmp -s "$AYNA" "$AYNA_YEDEK" && echo TEMIZ || echo BOZUK)"
} >> "$KARNE"
echo "── KARNE ──"; cat "$KARNE"
