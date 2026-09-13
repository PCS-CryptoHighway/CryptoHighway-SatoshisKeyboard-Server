#!/usr/bin/env bash
# ENVANTER KANAL HARİTASI NÖBETİ — mutasyon koşumu.
#
# NİYE VAR: bu süit "kazanılan ile satın alınan AYNI dili konuşmaz" mührünü
# koruyor — 11 adlandırılmış yasa, hepsi yeşil, hiçbiri KIRILABİLDİĞİNİ
# göstermemişti. Kanıtsız nöbet envanterinin üçüncü kalemi.
#
# ⚠ HEDEF SAF KARAR KODU (`kanal-haritasi.ts`): yedek ÖNCE diske, her
#   mutasyondan sonra KOŞULSUZ geri yükleme.
#
# ⚠ KURU=1 → testi KOŞMAZ, yalnız mutasyonun dosyaya DEĞDİĞİNİ ölçer.
set -u

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
HEDEF="$KOK/src/features/user/item/kanal-haritasi.ts"
YEDEK="$KOK/tools/nobet/kanal-haritasi.ts.YEDEK"
KARNE="$KOK/tools/nobet/envanter-kanal-mutasyon-karnesi.txt"
NOBET="tests/item/envanter-kanal-nobeti.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"
{
  echo "ENVANTER KANAL HARİTASI — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M')"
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
  kirilan=$(echo "$cikti" | grep -oE '● YASA-[0-9]+[^›]*' | sort -u | tr '\n' '|')
  sayim=$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  toplam=$(printf '%s' "$sayim" | grep -oE '[0-9]+ total' | grep -oE '^[0-9]+')
  [ "${toplam:-0}" -eq 0 ] && hukum="!!! DERLENMEDI — KANIT DEGIL !!!"
  printf '%-9s %-48s bekle=%-8s sonuc=%-8s %s\n          kural   : %s\n          kirilan : %s\n' \
    "$1" "$sayim" "$2" "$sonuc" "$hukum" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — RENK TÜRETMESİ TERSE ÇEVRİLDİ: satin alinan ALTIN giyer
perl -0pi -e "s/  return kazanimYolu\(kanal\) \? 'brandGold' : 'notr';/  return kazanimYolu(kanal) ? 'notr' : 'brandGold';/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-2 kazanilan != satin alinan gorsel dili"

# ── M2 — RENK ELLE SABİTLENDİ: tureme koptu, her kanal altin
perl -0pi -e "s/  return kazanimYolu\(kanal\) \? 'brandGold' : 'notr';/  return 'brandGold';/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-2b renk TURETILIR, elle yazilmaz"

# ── M3 — ACIK TALEPLI BIR KANAL KAZANIM YOLU OLMAKTAN CIKTI
#   (kart altin soz verirken teslimat rozetsiz gelirdi)
perl -0pi -e "s/    izYazar: 'EARNED_RANK',\n    kazanimYolu: true,/    izYazar: 'EARNED_RANK',\n    kazanimYolu: false,/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-2A acik kanal kazanim yolu OLMAK zorunda"

# ── M4 — ÜRETİCİ SİLİNDİ: kanal vaat eder, uretici yok
perl -0pi -e "s/    uretici: 'lfa\.drop\.ts · resolveBasicDrop \/ resolveTieredDrop',/    uretici: '',/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-8 ureticisiz kanal yoktur"

# ── M5 — İZ YAZARI KÖRLEŞTİ: kazanim cinsi bilinmiyor ilan edildi
perl -0pi -e "s/    izYazar: 'EARNED_DROP',/    izYazar: 'UNKNOWN',/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-11 iki defter ayrisamaz (harita <-> kazanim muhru)"

# ── M6 — SIRALAMA TERSE CEVRILDI: ODEME once, kazanim SONDA
#   ⚠ İKİ KEZ KOTU NISANLANDI, ikisi de OLCULDU:
#     (1) LFA_DROP sona atildi → o kanal `KADEMELI_ITEM` listesinde HIC YOK
#         (uyelik: 'LFA_HAVUZ'), yani bosluk sinaniyordu.
#     (2) CASH_SKU'nun `sira`si 0'a cekildi → yine kacti, cunku `kanallariCoz`
#         ONCE `kazanimYolu`a gore ayiriyor, `sira` YALNIZ grup ICI siralayici:
#         `ak !== bk ? ak - bk : a.sira - b.sira`. Yani YASA-4 YAPISAL olarak
#         garantili ve `sira` onu KIRAMAZ.
#   ⇒ Dogru hedef KARSILASTIRICININ KENDISI: gruplar ters cevrilir.
perl -0pi -e "s/      return ak !== bk \? ak - bk : a\.sira - b\.sira;/      return ak !== bk ? bk - ak : a.sira - b.sira;/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-4 sira: kazanim once, odeme SONDA"

# ── M7 — HAVUZ FİLTRE İMZASI KAYDIRILDI (uyelik turetmesi kopar)
#   ⚠ İLK HÂLİ SABİTİN YANINA YENİ BİR EXPORT EKLİYORDU ve KACTI — cunku
#     asil sabitin DEGERI degismiyordu: mutasyon dosyaya degdi ama YASANIN
#     OKUDUGU sey ayni kaldi. `cmp -s` kapisi "degdi" der, "dogru yere degdi"
#     DEMEZ. Simdi imzanin KENDI metni kaydiriliyor.
perl -0pi -e "s/  \"where: \{ itemCode: \{ in: BASIC_CONSUMABLE_CODES \}, status: 'ACTIVE' \}\";/  \"where: { itemCode: { in: BASIC_CONSUMABLE_CODES }, status: 'DRAFT' }\";/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-9 uyelik TURETILIR (imza canli sorguyla ayni)"

# ── KONTROL-1 — yorum degisikligi YESIL kalmali
perl -0pi -e "s/\/\*\* Yolun cinsi — tek okuma noktası/\/** (kontrol) Yolun cinsi — tek okuma noktası/" "$HEDEF"
kos "K1" "YESIL" "KONTROL: yorum yasayi kirmaz"

# ── KONTROL-2 — bosluk degisikligi YESIL kalmali
perl -0pi -e "s/export function kazanimYolu\(kanal: KanalTanimi\): boolean \{/export function kazanimYolu\(kanal: KanalTanimi\): boolean  {/" "$HEDEF"
kos "K2" "YESIL" "KONTROL: bosluk yasayi kirmaz"

cp "$YEDEK" "$HEDEF"
echo "─────────────────────────────────────────────────────────────────────" >> "$KARNE"
{
  echo "TUTTU   : $(grep -c 'TUTTU' "$KARNE")"
  echo "KACIRDI : $(grep -c 'KACIRDI' "$KARNE")"
  echo "ESLESMEDI: $(grep -c 'ESLESMEDI' "$KARNE")"
} >> "$KARNE"
cat "$KARNE"
