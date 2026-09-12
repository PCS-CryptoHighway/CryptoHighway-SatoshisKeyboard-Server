#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# KÖKEN MÜHRÜ — MUTASYON SINAVI (indeks:21.6, tür: item-ailesi)
#
# Her mutasyon KENDİ yasasını kırar; kırmazsa nöbet o yasayı GERÇEKTEN
# korumuyordur ([[feedback_mutasyon_yesil_kalirsa]]). KONTROL ucu, nöbetin
# her dokunuşa kırmızı yanan bir alarm olmadığını gösterir.
#
# 🔴 YEDEK ÖNCE DİSKE: `finally`/`trap` öldürülen süreçte KOŞMAZ. Kaynaklar
#    değiştirilmeden ÖNCE yedeklenir; kesinti olursa geri alma reçetesi
#    karnenin başındadır.
#
# ⚠ HER MUTASYON TİP-GEÇERLİDİR (derlenmeyen mutasyon kanıt DEĞİLDİR):
#    alan silinmez, birlik dışı değer yazılmaz — hepsi derlenen değişikliklerdir.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$KOK" || exit 1

ICERIK="src/content/koken-muhru/koken-muhru.icerik.ts"
SERVIS="src/features/user/item/user.item.service.ts"
TEST="tests/icerik/koken-muhru-nobet.test.ts"

DAMGA="$(date +%Y%m%d-%H%M%S)"
KARNE_DIR="$KOK/reports/karne/koken-muhru"
YEDEK_DIR="$KARNE_DIR/yedek-$DAMGA"
KARNE="$KARNE_DIR/karne-$DAMGA.txt"
mkdir -p "$YEDEK_DIR"

# ── YEDEK ÖNCE (kesinti-güvenli) ───────────────────────────────────────────
cp "$ICERIK" "$YEDEK_DIR/koken-muhru.icerik.ts"
cp "$SERVIS" "$YEDEK_DIR/user.item.service.ts"

{
  echo "KÖKEN MÜHRÜ — MUTASYON KARNESİ"
  echo "tarih: $(date '+%Y-%m-%d %H:%M:%S')"
  echo "yedek: $YEDEK_DIR"
  echo "GERİ ALMA: cp $YEDEK_DIR/koken-muhru.icerik.ts $KOK/$ICERIK"
  echo "           cp $YEDEK_DIR/user.item.service.ts   $KOK/$SERVIS"
  echo "════════════════════════════════════════════════════════════════"
} > "$KARNE"

geri_al() {
  cp "$YEDEK_DIR/koken-muhru.icerik.ts" "$ICERIK"
  cp "$YEDEK_DIR/user.item.service.ts" "$SERVIS"
}

# yama/hüküm ORTAK ALETTEN gelir — ikisi de 2026-09-12'de burada KANADI:
# belirsiz çıpa mutasyonu yanlış yere düşürdü, koşamayan süit yeşil sayıldı.
# Gerekçenin tamamı `tools/nobet/ortak-kos.sh` künyesinde.
source "$KOK/tools/nobet/ortak-kos.sh"
yama() { nobet_yama "$@"; }

# kos <ad> <yasa> <beklenen RED|GREEN> <dosya> <eski> <yeni>
kos() {
  local ad="$1" yasa="$2" beklenen="$3" dosya="$4" eski="$5" yeni="$6"
  geri_al
  if ! yama "$dosya" "$eski" "$yeni"; then
    echo "[$ad] $yasa → ❌ ÇIPA GEÇERSİZ (yok ya da BİRDEN FAZLA)" | tee -a "$KARNE"
    KUSUR=$((KUSUR + 1)); geri_al; return
  fi
  local cikti gercek
  cikti="$(npx jest "$TEST" --silent 2>&1)"
  gercek="$(nobet_hukum "$cikti")"
  # 🔴 KOŞAMAYAN SÜİT KANIT DEĞİLDİR — ne yeşil ne kırmızı, KÖR.
  if [[ "$gercek" == "DERLENMEDI" ]]; then
    echo "[$ad] $yasa → ❌ DERLENMEDİ / HİÇ KOŞMADI (kanıt değil)" | tee -a "$KARNE"
    KUSUR=$((KUSUR + 1)); geri_al; return
  fi

  local hangi
  hangi="$(grep -oE '● [^›]+› [^ ]+' <<<"$cikti" | head -3 | tr '\n' ';')"

  local hukum="✅"
  [[ "$gercek" == "$beklenen" ]] || hukum="❌ BEKLENEN=$beklenen"
  # Mutasyon KENDİ yasasını mı kırdı — başka bir yasa kırıldıysa kanıt zayıftır.
  if [[ "$beklenen" == "RED" && "$gercek" == "RED" ]]; then
    grep -q "$yasa" <<<"$cikti" || hukum="⚠ KIRDI AMA BAŞKA YASAYI ($hangi)"
  fi

  [[ "$hukum" == "✅" ]] || KUSUR=$((KUSUR + 1))
  printf '[%s] %s → %s %s\n' "$ad" "$yasa" "$gercek" "$hukum" | tee -a "$KARNE"
  [[ -n "$hangi" ]] && echo "      kırılan: $hangi" >> "$KARNE"
  geri_al
}

KUSUR=0

echo "── M0 taban ──" | tee -a "$KARNE"
m0="$(npx jest "$TEST" --silent 2>&1)"
if grep -qE "Tests:.*failed" <<<"$m0"; then
  echo "🔴 M0 KIRMIZI — mutasyon sınavı ANLAMSIZ, önce taban yeşile alınır" | tee -a "$KARNE"
  grep -E "Tests:" <<<"$m0" | tee -a "$KARNE"
  exit 1
fi
grep -E "Tests:" <<<"$m0" | tee -a "$KARNE"

echo "── MUTASYONLAR ──" | tee -a "$KARNE"

# M1 · Y4 — mislî yığına mühür bastır (kanıt enflasyonu kapısı açılır)
kos "M1" "Y4" RED "$ICERIK" \
  "    muhurGosterilir: false,
    gizlemeSebebi:" \
  "    muhurGosterilir: true,
    gizlemeSebebi:"

# M2 · Y10 — equip ucunda kazanım izini sabitle (alan gider, kıyas körleşir)
#
# 🔴 ÇAPA DERSİ (ilk koşum, 2026-09-11): çapa yalnız
#   "acquisition: userItem.acquisition," idi ve mutasyon YEŞİL kaldı. Sebep
#   nöbetin kör olması DEĞİL, mutasyonun YANLIŞ BLOĞU vurmasıydı: aynı dize
#   AYNI GİRİNTİYLE liste DTO'sunda da geçiyor ve ilk eşleşme ORASI. Yama
#   equip ucunu hiç değiştirmemişti ⇒ Y10 haklı olarak yeşil kaldı.
#   Ders: çapa BENZERSİZ olmalı ([[feedback_satir_referansi_curur]] — sembolle
#   çapala). `equippedSlot` satırı yalnız equip map'inde geçer; çapa onu içerir.
#   ⚠ Ve çapa TİP-GEÇERLİ kalmalı: aynı anahtarı ikinci kez EKLEMEK
#   ("acquisition" iki kez) TS2783'tür — derlenmeyen mutasyon kanıt değildir.
#   Bu yüzden alan EKLENMEZ, DEĞERİ sabitlenir; `level:` satırı çapayı equip
#   map'ine kilitler (M3 o satırın ilk eşleşmesinin burası olduğunu kanıtladı).
kos "M2" "Y10" RED "$SERVIS" \
  "        level: userItem.level ?? 0,
        acquisition: userItem.acquisition," \
  "        level: userItem.level ?? 0,
        acquisition: 'UNKNOWN',"

# M3 · Y10 — seviyeyi sabitle (aynı kodun iki satırı yine ayırt edilemez olur)
kos "M3" "Y10" RED "$SERVIS" \
  "        level: userItem.level ?? 0," \
  "        level: 0,"

# M4 · Y9 — kökeni bir GÜÇ ekseni ilan et ("kazanılmış daha güçlüdür" yalanı)
kos "M4" "Y9" RED "$ICERIK" \
  "{ eksen: 'MUHUR', alan: 'acquisition', baslikEN: 'ORIGIN', baslikTR: 'KÖKEN', gucIddiasi: false }," \
  "{ eksen: 'MUHUR', alan: 'acquisition', baslikEN: 'ORIGIN', baslikTR: 'KÖKEN', gucIddiasi: true },"

# M5 · Y5 — satın alınana kazanılmışın token'ını ver (iki dil birleşir)
kos "M5" "Y5" RED "$ICERIK" \
  "  satinAlinmis: { token: 'brandMuted', damga: null }," \
  "  satinAlinmis: { token: 'brandGold', damga: null },"

# M6 · Y12 — fail-closed kapıyı önek testine düşür (kafes dışı iz rozet basar)
kos "M6" "Y12" RED "$ICERIK" \
  "  return KAZANIM_SIRASI.includes(acquisition as ItemAcquisition) && kazanilmisMi(acquisition);" \
  "  return kazanilmisMi(acquisition);"

# M7 · Y1 — satın alma kanalını bir aileye KAZANIM diye yazdır (tip-geçerli!)
kos "M7" "Y1" RED "$ICERIK" \
  "    kanallar: ['EARNED_DROP', 'EARNED_RANK']," \
  "    kanallar: ['EARNED_DROP', 'EARNED_RANK', 'PURCHASED_GOLD'],"

# M8 · Y11 — rütbe seviyesini kaynaktan kaydır (bildirim sessizce bayatlar)
kos "M8" "Y11" RED "$ICERIK" \
  "kademe: 'Primal (rütbe 1)', seviye: 11010" \
  "kademe: 'Primal (rütbe 1)', seviye: 11011"

# M9 · Y7 — boş duruma sahte aciliyet sok
kos "M9" "Y7" RED "$ICERIK" \
  "  bosDurumEN: 'Nothing sealed yet. The first drop writes the first line.'," \
  "  bosDurumEN: 'Nothing sealed yet. Last chance — the offer expires soon.',"

# M10 · Y6 — satın alınanı aşağıla
kos "M10" "Y6" RED "$ICERIK" \
  "  loreTR: 'Teçhizat kazanıldığı saati hatırlar. O saat sonradan satın alınmaz.'," \
  "  loreTR: 'Teçhizat kazanıldığı saati hatırlar. Satın alınan kopya sahte kalır.',"

# M11 · Y14 — görünmez kanal bildirimi BAYATLAR (biri sessizce düşer).
#   Anahtarı başka bir kanala çevirmek TİP-GEÇERLİDİR ve tam da gerçek
#   çürüme biçimidir: defter yaşar, gerçek kayar.
kos "M11" "Y14" RED "$ICERIK" \
  $'= {\n  EARNED_QUEST:' \
  $'= {\n  EARNED_DROP:'

# M12 · Y14 — "hiçbiri göstermiyor" kapısını "biri göstermiyor"a düşür.
#   Tek harflik bir gevşeme: mührü GÖSTEREN bir aileye ulaşan kanal da
#   görünmez sayılır ve hesap sessizce şişer.
kos "M12" "Y14" RED "$ICERIK" \
  "    return tasiyan.length > 0 && tasiyan.every(a => !a.muhurGosterilir);" \
  "    return tasiyan.length > 0 && tasiyan.some(a => !a.muhurGosterilir);"

echo "── KONTROL (yeşil kalmalı) ──" | tee -a "$KARNE"

# K1 — zararsız yorum değişikliği: nöbet her dokunuşa değil, YASAYA bakar
kos "K1" "kontrol" GREEN "$ICERIK" \
  " * İLKE — \"Kazanım ekranın değil EŞYANIN özelliğidir.\"" \
  " * İLKE — (kontrol dokunuşu) Kazanım ekranın değil EŞYANIN özelliğidir."

# K2 — aile içi SIRA değişmez ama lore metni eşanlamlıya çevrilir:
#      yasa metnin KENDİSİNİ değil, yasağı korur.
kos "K2" "kontrol" GREEN "$ICERIK" \
  "  lore: 'Coin proves nothing. It is spent, not earned.'," \
  "  lore: 'Coin proves nothing. It is spent, never earned.',"

geri_al

{
  echo "════════════════════════════════════════════════════════════════"
  echo "SON DURUM: kaynaklar yedekten geri alındı."
  echo "doğrulama: git diff --stat"
  if [[ "$KUSUR" -eq 0 ]]; then
    echo "HÜKÜM: TEMİZ — her mutasyon kendi yasasını kırdı, kontroller yeşil."
  else
    echo "HÜKÜM: $KUSUR KUSUR — karne bir BAŞARI belgesi değildir, oku."
  fi
} >> "$KARNE"

echo
echo "KARNE: $KARNE"
cat "$KARNE"
exit $(( KUSUR > 0 ? 1 : 0 ))
