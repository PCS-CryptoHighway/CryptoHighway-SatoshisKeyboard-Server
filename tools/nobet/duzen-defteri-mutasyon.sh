#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# DÜZEN DEFTERİ (THE ARRAY) — MUTASYON KOŞUSU
# ═══════════════════════════════════════════════════════════════════════════
# Her mutasyon KENDİ yasasını kırar; KONTROL yeşil kalır. Her mutasyon
# DERLENİR (tip değiştiren mutasyon yok — derlenmeyen mutasyon kanıt değildir).
#
# ⚠ YEDEK DİSKE YAZILIR ve karne HER ADIMDA diske işlenir: `finally`
#   öldürülen süreçte KOŞMAZ. Süreç ölürse yedek `*.YEDEK` olarak durur ve
#   `--geri-al` ile geri konur.
#
# Kullanım:  bash tools/nobet/duzen-defteri-mutasyon.sh
#            bash tools/nobet/duzen-defteri-mutasyon.sh --geri-al
set -uo pipefail

KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
HEDEF="$KOK/src/content/duzen-defteri/duzen-defteri.icerik.ts"
YEDEK="$KOK/tools/nobet/yedek/duzen-defteri.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/duzen-defteri-mutasyon-karnesi.txt"
NOBET="tests/icerik/duzen-defteri-nobet.test.ts"

mkdir -p "$KOK/tools/nobet/yedek"

if [[ "${1:-}" == "--geri-al" ]]; then
  [[ -f "$YEDEK" ]] && cp "$YEDEK" "$HEDEF" && echo "geri alındı: $HEDEF" || echo "yedek yok"
  exit 0
fi

cp "$HEDEF" "$YEDEK"
: > "$KARNE"
echo "DÜZEN DEFTERİ (THE ARRAY) — MUTASYON KARNESİ ($(date '+%Y-%m-%d %H:%M'))" >> "$KARNE"
echo "hedef : src/content/duzen-defteri/duzen-defteri.icerik.ts" >> "$KARNE"
echo "nöbet : $NOBET" >> "$KARNE"
echo "yedek : tools/nobet/yedek/duzen-defteri.icerik.ts.YEDEK" >> "$KARNE"
echo "─────────────────────────────────────────────────────────────" >> "$KARNE"

kos() {  # kos <etiket> <beklenen: RED|GREEN> <yasa>
  local etiket="$1" beklenen="$2" yasa="$3"
  local cikti gecen basarisiz sonuc
  cikti="$(cd "$KOK" && npm run test:file -- "$NOBET" 2>&1)"
  gecen="$(printf '%s' "$cikti" | grep -oE '[0-9]+ passed' | head -1)"
  basarisiz="$(printf '%s' "$cikti" | grep -oE '[0-9]+ failed' | head -1)"
  if printf '%s' "$cikti" | grep -q 'failed'; then sonuc="RED"; else sonuc="GREEN"; fi
  # Derlenmeyen mutasyon kanıt DEĞİLDİR: TS tanısı yasa kırılması sayılmaz.
  if printf '%s' "$cikti" | grep -qE 'error TS[0-9]+|Test suite failed to run'; then sonuc="DERLENMEDI"; fi
  local karar="✗ KANIT DEĞİL"
  [[ "$sonuc" == "$beklenen" ]] && karar="✓"
  {
    echo "$etiket [$yasa]"
    echo "   beklenen=$beklenen  ölçülen=$sonuc  ${basarisiz:-0 failed} / ${gecen:-0 passed}   $karar"
    if [[ "$sonuc" == "RED" ]]; then
      printf '%s' "$cikti" | grep -E '✕' | head -4 | sed 's/^/   kıran: /'
    fi
    if [[ "$sonuc" == "DERLENMEDI" ]]; then
      printf '%s' "$cikti" | grep -E 'error TS[0-9]+' | head -2 | sed 's/^/   tanı: /'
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
  if [[ $? -ne 0 ]]; then
    echo "   ⚠ YAMA UYGULANAMADI — çapa bulunamadı; bu adım KANIT DEĞİL" >> "$KARNE"
    echo "YAMA UYGULANAMADI"
  fi
}

geri() { cp "$YEDEK" "$HEDEF"; }

# ── M0 — TABAN ────────────────────────────────────────────────────────────
kos "M0  TABAN (mutasyonsuz)" "GREEN" "hepsi"

# ── M1 — YASA-4: eşik uyduruluyor (adayın '7 günlük zincir'i) ─────────────
yama "
eski=\"export const ZINCIR_ESIGI = 25;\"
yeni=\"export const ZINCIR_ESIGI = 7;\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M1  ZINCIR_ESIGI 25 → 7 (GILD_THRESHOLD'dan kopar)" "RED" "YASA-4 EŞİK REPODAN OKUNUR"
geri

# ── M2 — YASA-1: bayrak arkasındaki sezon kanalıyla üçüncü sıra açılıyor ──
yama "
eski=\"  { sira: 2, kanal: 'RANK_SLICE', kanit: 'SIRALAMA', esik: SIRA_ESIGI, fiyat: null },\"
yeni=eski+\"\n  { sira: 3, kanal: 'SEASON_TIER', kanit: 'SIRALAMA', esik: 1, fiyat: null },\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M2  üçüncü sıra SEASON_TIER (bayrak arkası) ile açıldı" "RED" "YASA-1 KANALSIZ İÇERİK YOK"
geri

# ── M3 — YASA-2: krom (giriş) brandGold giyiyor ───────────────────────────
yama "
eski=\"bosDurumTR: 'Henüz düzen yok. İlk sıra yirmi beş kapanmış zincirde açılır.',\n    token: 'notr',\"
yeni=\"bosDurumTR: 'Henüz düzen yok. İlk sıra yirmi beş kapanmış zincirde açılır.',\n    token: 'brandGold',\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M3  giriş yüzeyi brandGold (kanıt dili kroma sızdı)" "RED" "YASA-2 KAZANILAN ≠ SATIN ALINAN"
geri

# ── M4 — YASA-3: çözücü seviyeyi görmezden gelip EN YAKIN parçayı koyuyor ─
yama "
eski=\"(e) => e.itemCode === kayit.itemCode && e.seviye === kayit.seviye,\"
yeni=\"(e) => e.itemCode === kayit.itemCode,\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M4  çözücü seviye kaydını yutup yakın parçayı kuruyor" "RED" "YASA-3 HATIRLAR, SEÇMEZ"
geri

# ── M5 — YASA-2: boş yuva MAĞAZAYA çıkıyor ────────────────────────────────
yama "
eski=\"const kanal = KANAL_DEFTERI.LFA_DROP;\"
yeni=\"const kanal = KANAL_DEFTERI.CASH_SKU;\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M5  boş yuva yolu CASH_SKU → STORE" "RED" "YASA-2 BOŞ YUVA MAĞAZAYA ÇIKMAZ"
geri

# ── M6 — YASA-6: boş deftere sahte aciliyet ───────────────────────────────
yama "
eski=\"'You have not written an array yet. Carry something into a session, then ' +\"
yeni=\"'Last chance: you have not written an array yet. Carry something into a session, then ' +\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M6  boş defter metnine 'Last chance'" "RED" "YASA-6 YASAK DİL"
geri

# ── M7 — YASA-8: kare bütçesi elle yazılıyor (token süresinden kopuk) ─────
yama "
eski=\"kareButcesiMs: 220,\"
yeni=\"kareButcesiMs: 90,\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M7  satır varışı bütçesi 220 → 90 ms (reveal 0.22 s'den kopar)" "RED" "YASA-8 HAREKET DÜRÜST"
geri

# ── M8 — YASA-9: yuva hedef alanı 44pt altına iniyor ──────────────────────
yama "
eski=\"hedefAlaniPt: 44,\n    voiceOver: 'Empty socket. Opens the LFA path. Button.',\"
yeni=\"hedefAlaniPt: 40,\n    voiceOver: 'Empty socket. Opens the LFA path. Button.',\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M8  yuva hedef alanı 44 → 40 pt" "RED" "YASA-9 UX ERİŞİLEBİLİR"
geri

# ── M9 — YASA-6 (vakum): referans IP sözlüğünden 'preset' düşürülüyor ─────
yama "
eski=\"  'preset', 'loadout', 'quick deploy', 'formation slot',\"
yeni=\"  'loadout', 'quick deploy', 'formation slot',\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M9  YASAK_REFERANS_IP 'preset'i kaybetti" "RED" "YASA-6 SÖZLÜK BOŞALTILARAK YEŞİL KALINAMAZ"
geri

# ── M10 — YASA-5: sayaç mühürlü rekor defterinden okunuyor ────────────────
yama "
eski=\"export const SAYAC_ANAHTARI = 'array.chainCount';\"
yeni=\"export const SAYAC_ANAHTARI = 'lfa.peakCombo';\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "M10 SAYAC_ANAHTARI → lfa.peakCombo (20.46 mührü deliniyor)" "RED" "YASA-5 SAYAÇ MÜHRÜ DELMEZ"
geri

# ── KONTROL — hiçbir yasayı kırmayan değişiklik YEŞİL kalmalı ─────────────
yama "
eski=\"trMetin: 'YENİDEN KUR',\"
yeni=\"trMetin: 'YENİDEN KURULSUN',\"
assert s.count(eski)==1
s=s.replace(eski,yeni)
"
kos "KONTROL  TR eylem ifadesi değişti (yasa kırmaz)" "GREEN" "—"
geri

echo "─────────────────────────────────────────────────────────────" >> "$KARNE"
echo "kaynak geri kondu: $HEDEF" >> "$KARNE"
if cmp -s "$YEDEK" "$HEDEF"; then
  echo "bütünlük: kaynak yedekle BİREBİR (cmp)" >> "$KARNE"
else
  echo "⚠ bütünlük: kaynak yedekten FARKLI — --geri-al koş" >> "$KARNE"
fi
echo "karne: $KARNE"
