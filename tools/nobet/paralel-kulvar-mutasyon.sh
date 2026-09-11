#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# PARALEL KULVAR — MUTASYON KOŞUSU (M7/M8: YASA-12 · M9: YASA-13 · M10: YASA-14 · M11: YASA-2, 2026-09-11)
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

# ⚠ YAMA TUTMAZSA KOŞU DURUR. 2026-09-11'de KONTROL yaması hedef metni
# bulamadı ve betik onu SESSİZCE atladı: mutasyonsuz bir koşu "GREEN" diye
# karneye yazıldı — aracın başarısızlığı başarısıyla aynı şekle sahipti
# ([[feedback_vakum_basari]]). Artık yama düşerse karneye SEBEP yazılır.
yama() {  # yama <python-ifade-dosyası-içeriği>
  if ! python3 - "$HEDEF" <<PY
import sys
p=sys.argv[1]
s=open(p,encoding='utf-8').read()
$1
open(p,'w',encoding='utf-8').write(s)
PY
  then
    echo "🔴 YAMA TUTMADI — mutasyon uygulanamadı, bu adım KANIT DEĞİLDİR" | tee -a "$KARNE"
    cp "$YEDEK" "$HEDEF"
    return 1
  fi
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

# ── M7 — YASA-12: kulvar ADI telefondakinden AYRILIYOR ────────────────────
yama "
eski=\"    ad: 'Crypto Market',\"
assert s.count(eski)==1
s=s.replace(eski,\"    ad: 'Market',\")
"
kos "M7  kulvar adı 'Crypto Market' → 'Market'" "RED" "YASA-12 KULVAR ADI TELEFONDAN"
geri

# ── M8 — YASA-12: canlı anahtarlardan telefonda AÇIK bir tahta düşürülüyor ─
yama "
eski=\"  canliAnahtarlar: ['lfa', 'market', 'streak', 'mindleague'],\"
assert s.count(eski)==1
s=s.replace(eski,\"  canliAnahtarlar: ['lfa', 'market', 'streak'],\")
"
kos "M8  seçicideki 'mindleague' anahtarı düşürüldü" "RED" "YASA-12 KULVAR ADI TELEFONDAN"
geri

# ── M9 — YASA-13: kazanılan tahta SATIN ALINAN şeridin adıyla çağrılıyor ──
yama "
eski=\"    enMetin: 'This board is not open yet. It is not counted, and it is not sold.',\"
yeni=\"    enMetin: 'This lane is not open yet. It is not counted, and it is not sold.',\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M9  'board' → 'lane' (satın alınanın sözcüğü)" "RED" "YASA-13 SATIN ALINANIN KELİMESİ"
geri

# ── M10 — YASA-14: devralınan cümle YENİDEN yazılıyor (TAPS → TICKS) ──────
yama "
eski=\"    enMetin: 'ABOVE YOU · %1\$@ · %2\$d TAPS AHEAD',\"
yeni=\"    enMetin: 'ABOVE YOU · %1\$@ · %2\$d TICKS AHEAD',\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M10 devralınan cümle yeniden yazıldı (TAPS→TICKS)" "RED" "YASA-14 DEVRALINAN CÜMLE"
geri

# ── M11 — YASA-2: tören rengi bir MESAFE satırına düşüyor ─────────────────
yama "
eski=\"    trMetin: 'ZİRVEDESİN · ÜSTÜNDE KİMSE YOK',\n    // ⚠ ALTIN DEĞİL\"
assert s.count(eski)==1
s=s.replace(\"    token: 'brandCyan',\n  },\n  {\n    hal: 'SIRA_VE_SKOR',\",\"    token: 'brandGold',\n  },\n  {\n    hal: 'SIRA_VE_SKOR',\")
"
kos "M11 ZİRVE satırı tören rengi giydi" "RED" "YASA-2 KAZANILAN ≠ SATIN ALINAN"
geri

# ── KONTROL — hiçbir yasayı kırmayan değişiklik YEŞİL kalmalı ─────────────
yama "
eski=\"    trMetin: 'Bu tahtada henüz yoksun. %@',\"
assert s.count(eski)==1
s=s.replace(eski,\"    trMetin: 'Bu tahtada henüz bir satırın yok. %@',\")
"
kos "KONTROL  TR ifade değişikliği (yasa kırmaz)" "GREEN" "—"
geri

echo "─────────────────────────────────────────────────────────────" >> "$KARNE"
echo "kaynak geri kondu: $HEDEF" >> "$KARNE"
echo "karne: $KARNE"
