#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# PARALEL KULVAR — MUTASYON KOŞUSU
# ═══════════════════════════════════════════════════════════════════════════
# Her mutasyon KENDİ yasasını kırar; KONTROL yeşil kalır.
#
# ⚠ YEDEK DİSKE YAZILIR ve karne HER ADIMDA diske işlenir: `finally`
#   öldürülen süreçte KOŞMAZ. Süreç ölürse yedek `*.YEDEK` olarak durur ve
#   `--geri-al` ile geri konur.
#
# Kullanım:  bash tools/nobet/paralel-kulvar-mutasyon.sh
#            bash tools/nobet/paralel-kulvar-mutasyon.sh --geri-al
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
HEDEF="$KOK/src/content/paralel-kulvar/paralel-kulvar.icerik.ts"
YEDEK="$KOK/tools/nobet/yedek/paralel-kulvar.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/paralel-kulvar-mutasyon-karnesi.txt"
NOBET="tests/icerik/paralel-kulvar-nobet.test.ts"

mkdir -p "$KOK/tools/nobet/yedek"

if [[ "${1:-}" == "--geri-al" ]]; then
  [[ -f "$YEDEK" ]] && cp "$YEDEK" "$HEDEF" && echo "geri alındı: $HEDEF" || echo "yedek yok"
  exit 0
fi

cp "$HEDEF" "$YEDEK"
: > "$KARNE"
echo "PARALEL KULVAR — MUTASYON KARNESİ ($(date '+%Y-%m-%d %H:%M'))" >> "$KARNE"
echo "hedef : src/content/paralel-kulvar/paralel-kulvar.icerik.ts" >> "$KARNE"
echo "nöbet : $NOBET" >> "$KARNE"
echo "─────────────────────────────────────────────────────────────" >> "$KARNE"

kos() {  # kos <etiket> <beklenen: RED|GREEN> <yasa>
  local etiket="$1" beklenen="$2" yasa="$3"
  local cikti gecen basarisiz sonuc
  cikti="$(cd "$KOK" && npm run test:file -- "$NOBET" 2>&1)"
  gecen="$(printf '%s' "$cikti" | grep -oE '[0-9]+ passed' | head -1)"
  basarisiz="$(printf '%s' "$cikti" | grep -oE '[0-9]+ failed' | head -1)"
  if printf '%s' "$cikti" | grep -q 'failed'; then sonuc="RED"; else sonuc="GREEN"; fi
  local karar="✗ KANIT DEĞİL"
  [[ "$sonuc" == "$beklenen" ]] && karar="✓"
  {
    echo "$etiket [$yasa]"
    echo "   beklenen=$beklenen  ölçülen=$sonuc  ${basarisiz:-0 failed} / ${gecen:-0 passed}   $karar"
    if [[ "$sonuc" == "RED" ]]; then
      printf '%s' "$cikti" | grep -E '✕' | head -4 | sed 's/^/   kıran: /'
    fi
  } >> "$KARNE"
  echo "$etiket → $sonuc (beklenen $beklenen) $karar"
}

yama() {  # yama <python-ifade-dosyası-içeriği>
  python3 - "$HEDEF" <<PY
import sys
p=sys.argv[1]
s=open(p,encoding='utf-8').read()
$1
open(p,'w',encoding='utf-8').write(s)
PY
}

geri() { cp "$YEDEK" "$HEDEF"; }

# ── M0 — TABAN ────────────────────────────────────────────────────────────
kos "M0  TABAN (mutasyonsuz)" "GREEN" "hepsi"

# ── M1 — YASA-4: market kulvarı OLMAYAN bir mesafe katmanı iddia ediyor ───
yama "
eski=\"    katmanlar: ['SIRA', 'SKOR', 'ODUL'],\"
yeni=\"    katmanlar: ['SIRA', 'SKOR', 'USTUNDEKI', 'ODUL'],\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M1  market 'USTUNDEKI' iddia ediyor" "RED" "YASA-4 MESAFE UYDURULMAZ"
geri

# ── M2 — YASA-5: basamak başlığı iOS'takinden AYRILIYOR ───────────────────
yama "
assert s.count(\"'%d APS PEAK'\")==1
s=s.replace(\"'%d APS PEAK'\",\"'%d PEAK APS'\")
"
kos "M2  başlık 'APS PEAK' → 'PEAK APS'" "RED" "YASA-5 AD İKİ YERDE AYNI"
geri

# ── M3 — YASA-3: karanlık kulvar CANLI ilan ediliyor ──────────────────────
yama "
eski=\"    durum: 'KARANLIK',\"
assert s.count(eski)==1
s=s.replace(eski,\"    durum: 'CANLI',\")
"
kos "M3  Mind League 'CANLI' ilan edildi" "RED" "YASA-3 KARANLIK KULVAR SAYILMAZ"
geri

# ── M4 — YASA-10: boş salon metnine sahte aciliyet ────────────────────────
yama "
eski=\"'HENÜZ HİÇBİR ŞEY ÖLÇÜLMEDİ. İlk basamak tek bir koşu ötede ve ' +\"
yeni=\"'HENÜZ HİÇBİR ŞEY ÖLÇÜLMEDİ. Son şans, İlk basamak tek bir koşu ötede ve ' +\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M4  boş salon metnine 'son şans'" "RED" "YASA-10 YASAK DİL"
geri

# ── M5 — YASA-11: ölçülenden fazla yokluk iddiası ─────────────────────────
yama "
eski=\"      'THIS BOARD IS NOT FULL YET. Your rank is never padded, no one fake ' +\"
yeni=\"      'THIS BOARD IS NOT FULL YET. We do not add players who do not exist. ' +\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M5  'var olmayan oyuncuyu eklemeyiz' iddiası" "RED" "YASA-11 YOKLUK ÖLÇÜLDÜĞÜ KADAR"
geri

# ── M6 — YASA-9: ölçülmemiş maliyet PARK'tan çıkarılıyor ──────────────────
yama "
eski=\"    durum: 'PARK-OLCUM',\"
assert s.count(eski)==1
s=s.replace(eski,\"    durum: 'CANLI',\")
"
kos "M6  park edilen metre 'CANLI' yapıldı" "RED" "YASA-9 HAREKET DÜRÜST"
geri

# ── KONTROL — hiçbir yasayı kırmayan değişiklik YEŞİL kalmalı ─────────────
yama "
eski=\"    trMetin: 'SEN · #%d · %@',\"
assert s.count(eski)==1
s=s.replace(eski,\"    trMetin: 'SENİN SATIRIN · #%d · %@',\")
"
kos "KONTROL  TR ifade değişikliği (yasa kırmaz)" "GREEN" "—"
geri

echo "─────────────────────────────────────────────────────────────" >> "$KARNE"
echo "kaynak geri kondu: $HEDEF" >> "$KARNE"
echo "karne: $KARNE"
