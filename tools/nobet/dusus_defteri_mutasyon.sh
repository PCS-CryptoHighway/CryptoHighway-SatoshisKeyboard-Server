#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# SINANMA DEFTERİ — MUTASYON SINAVI (THE PROVING · 2026-09-12)
#
# Nöbet: `tests/refinement/dusus-defteri-nobeti.test.ts` (Y1…Y9).
# Her mutasyon KENDİ yasasını kırar; kırmazsa nöbet o yasayı GERÇEKTEN
# korumuyordur ([[feedback_mutasyon_yesil_kalirsa]]).
#
# 🔴 YEDEK ÖNCE DİSKE: `trap` öldürülen süreçte koşmaz.
# 🔴 ÜÇÜNCÜ HÂL: `nobet_hukum` "hiç koşmadı"yı yeşil/kırmızıdan AYIRIR —
#    derlenmeyen mutasyon kanıt değildir (bkz. tools/nobet/ortak-kos.sh).
# 🔴 ÇIPA TEK: `nobet_yama` birden fazla eşleşen çıpayı REDDEDER; yoksa
#    mutasyon niyet edilmeyen yere düşer ve karne yasayı haksız suçlar.
# ⚠ İZOLE DB (`npm run test:izole`) — prod'a giden yol YAPISAL kapalı.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$KOK" || exit 1
source "$KOK/tools/nobet/ortak-kos.sh"

HESAP="src/features/refinement/dusus-defteri.hesap.ts"
SERVIS="src/features/refinement/refinement.service.ts"
ICERIK="src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik.ts"
GOC="prisma/migrations/20260912160000_user_reforge_attempt/migration.sql"
NOBET="tests/refinement/dusus-defteri-nobeti.test.ts"

DAMGA="$(date +%Y%m%d-%H%M%S)"
KARNE_DIR="$KOK/reports/karne/dusus-defteri"
YEDEK_DIR="$KARNE_DIR/yedek-$DAMGA"
KARNE="$KARNE_DIR/karne-$DAMGA.txt"
mkdir -p "$YEDEK_DIR"

HEDEFLER=("$HESAP" "$SERVIS" "$ICERIK" "$GOC")
for f in "${HEDEFLER[@]}"; do cp "$f" "$YEDEK_DIR/$(basename "$f")"; done

{
  echo "SINANMA DEFTERİ — MUTASYON KARNESİ"
  echo "tarih: $(date '+%Y-%m-%d %H:%M:%S')"
  echo "yedek: $YEDEK_DIR"
  echo "koşum: npm run test:izole (geçici DB, bitince silinir)"
  echo "════════════════════════════════════════════════════════════════"
} > "$KARNE"

geri_al() { for f in "${HEDEFLER[@]}"; do cp "$YEDEK_DIR/$(basename "$f")" "$f"; done; }

KUSUR=0

# kos <ad> <yasa> <beklenen RED|GREEN> <dosya> <eski> <yeni>
kos() {
  local ad="$1" yasa="$2" beklenen="$3" dosya="$4" eski="$5" yeni="$6"
  geri_al
  if ! nobet_yama "$dosya" "$eski" "$yeni" 2>/dev/null; then
    echo "[$ad] $yasa → ❌ ÇIPA GEÇERSİZ (yok ya da BİRDEN FAZLA)" | tee -a "$KARNE"
    KUSUR=$((KUSUR + 1)); geri_al; return
  fi
  local cikti gercek
  cikti="$(npm run test:izole -- "$NOBET" 2>&1)"
  gercek="$(nobet_hukum "$cikti")"
  if [[ "$gercek" == "DERLENMEDI" ]]; then
    echo "[$ad] $yasa → ❌ DERLENMEDİ / HİÇ KOŞMADI (kanıt değil)" | tee -a "$KARNE"
    KUSUR=$((KUSUR + 1)); geri_al; return
  fi

  local hangi hukum="✅"
  hangi="$(grep -oE '● [^›]+› [^ ]+ [^ ]+' <<<"$cikti" | head -3 | tr '\n' ';')"
  [[ "$gercek" == "$beklenen" ]] || hukum="❌ BEKLENEN=$beklenen"
  if [[ "$beklenen" == "RED" && "$gercek" == "RED" ]]; then
    grep -q "$yasa" <<<"$cikti" || hukum="⚠ KIRDI AMA BAŞKA YASAYI ($hangi)"
  fi
  [[ "$hukum" == "✅" ]] || KUSUR=$((KUSUR + 1))

  printf '[%s] %s → %s %s\n' "$ad" "$yasa" "$gercek" "$hukum" | tee -a "$KARNE"
  echo "      kırılan: ${hangi:-—}" >> "$KARNE"
  geri_al
}

echo "── M0 taban ──" | tee -a "$KARNE"
m0="$(npm run test:izole -- "$NOBET" 2>&1)"
m0h="$(nobet_hukum "$m0")"
echo "M0 → $m0h" | tee -a "$KARNE"
if [[ "$m0h" != "GREEN" ]]; then
  echo "🔴 TABAN YEŞİL DEĞİL — mutasyon sınavı ANLAMSIZ, durduruldu." | tee -a "$KARNE"
  exit 1
fi

echo "── MUTASYONLAR ──" | tee -a "$KARNE"

# M1 · Y5 — yazılan sayı YUVARLANIR: defter artık gösterileni saklamıyor.
# ⚠ ÇIPA İKİ SATIR: tek başına `effectiveChance,` dosyada ÜÇ kez geçiyor
#   (biri yazıcıda, ikisi dönüş nesnelerinde) ve `nobet_yama` belirsiz çıpayı
#   REDDEDER. Önceki satır çıpayı TEKLEŞTİRİR.
kos "M1" "Y5b" RED "$SERVIS" \
  $'        level: currentLevel,\n        effectiveChance,' \
  $'        level: currentLevel,\n        effectiveChance: Math.round(effectiveChance),'

# M2 · Y4 — YAZICI SÖKÜLÜR. Tip-geçerli ve sessiz: akış aynen sürer, yalnız
#   satır doğmaz — defterin en tehlikeli çürümesi tam olarak budur.
kos "M2" "Y4" RED "$SERVIS" \
  $'    await tx.userReforgeAttempt.create({\n      data: {' \
  $'    await Promise.resolve({\n      data: {'

# M3 · Y8 — defter KİŞİSEL olmaktan çıkar: herkesin satırı herkese akar.
kos "M3" "Y8" RED "$SERVIS" \
  "    where: { userId }," \
  "    where: {},"

# M4 · Y2 — boş defter yüzde BASAR: `null` yerine `0`, yani "%0 gösterildi".
kos "M4" "Y2" RED "$HESAP" \
  "      gosterilen: null," \
  "      gosterilen: 0,"

# M5 · Y6 — merdiven sınırı bir basamak kayar (`>=` → `>`).
kos "M5" "Y6" RED "$HESAP" \
  "    if (deneme >= k.enAzDeneme) secili = k;" \
  "    if (deneme > k.enAzDeneme) secili = k;"

# M6 · Y7 — bant deneme arttıkça GENİŞLER: belirsizlik yanlış yöne akar.
kos "M6" "Y7" RED "$HESAP" \
  "  return z * Math.sqrt((p * (1 - p)) / deneme) * 100;" \
  "  return z * Math.sqrt(p * (1 - p) * deneme) * 100;"

# M7 · Y3 — kolon ondalığı düşer: 0,0748'lik adım DB'de yuvarlanır.
kos "M7" "Y3" RED "$GOC" \
  '"effectiveChance" DECIMAL(7,4) NOT NULL,' \
  '"effectiveChance" DECIMAL(7,0) NOT NULL,'

# M8 · Y9 — geriye dönük yazım bildirimde AÇILIR (uydurulmuş geçmişin kapısı).
kos "M8" "Y9" RED "$ICERIK" \
  "  geriyeDonukYazim: false," \
  "  geriyeDonukYazim: true,"

echo "── KONTROL (yeşil kalmalı) ──" | tee -a "$KARNE"

# K1 — zararsız yorum dokunuşu: nöbet METNE değil YASAYA bakar.
kos "K1" "kontrol" GREEN "$HESAP" \
  " * Bu dosyada VERİTABANI YOKTUR." \
  " * Bu dosyada veritabanı YOKTUR (kontrol dokunuşu)."

# K2 — tavan büyür ama defterin hükmü değişmez.
kos "K2" "kontrol" GREEN "$SERVIS" \
  "export const PROVING_TAVAN = 1000;" \
  "export const PROVING_TAVAN = 1200;"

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
