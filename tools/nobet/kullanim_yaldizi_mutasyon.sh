#!/usr/bin/env bash
# KULLANIM YALDIZI NÖBETİ — mutasyon bataryası.
#
# Her mutasyon KENDİ yasasını kırar; KONTROL yeşil kalır.
# Yedek DİSKE yazılır — `finally` öldürülen süreçte koşmaz.
#
#   bash tools/nobet/kullanim_yaldizi_mutasyon.sh
#
set -uo pipefail

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
ICERIK="$KOK/src/content/kullanim-yaldizi/kullanim-yaldizi.icerik.ts"
NOBET="$KOK/tests/icerik/kullanim-yaldizi-nobet.test.ts"
YEDEK="/tmp/kullanim-yaldizi-yedek"
RAPOR="/tmp/kullanim-yaldizi-mutasyon-raporu.txt"

mkdir -p "$YEDEK"
cp "$ICERIK" "$YEDEK/icerik.ts.bak"
cp "$NOBET"  "$YEDEK/nobet.ts.bak"
: > "$RAPOR"

geri_al() {
  cp "$YEDEK/icerik.ts.bak" "$ICERIK"
  cp "$YEDEK/nobet.ts.bak"  "$NOBET"
}

# $1 ad · $2 beklenen yasa · $3 node ifadesi (dosyayı değiştirir)
source "$KOK/tools/nobet/ortak-kos.sh"   # üçüncü hâl: DERLENMEDI

kos() {
  local ad="$1" yasa="$2" kod="$3"
  geri_al
  node -e "$kod" || { echo "$ad: MUTASYON UYGULANMADI" | tee -a "$RAPOR"; geri_al; return; }
  local cikti
  cikti="$(cd "$KOK" && npx jest tests/icerik/kullanim-yaldizi-nobet.test.ts --reporters=default 2>&1)"
  local ozet
  ozet="$(echo "$cikti" | grep -E '^Tests:' | sed 's/\x1b\[[0-9;]*m//g')"
  # 🔴 Boş bir `Tests:` satırı bir SONUÇ değil bir KÖRLÜKTÜR — süit hiç
  #    koşmadıysa karne onu ADIYLA yazar, sessizce boş bırakmaz.
  [ "$(nobet_hukum "$cikti")" = "DERLENMEDI" ] && ozet="!!! DERLENMEDI / HIC KOSMADI - KANIT DEGIL !!!"
  local kirilanlar
  kirilanlar="$(echo "$cikti" | sed 's/\x1b\[[0-9;]*m//g' | grep -E '●.*›' | sed 's/.*› //' | sort -u | head -8)"
  {
    echo "── $ad  (beklenen: $yasa)"
    echo "   $ozet"
    echo "   kırılan: $(echo "$kirilanlar" | tr '\n' '|')"
  } | tee -a "$RAPOR"
  geri_al
}

echo "=== M0 TABAN ===" | tee -a "$RAPOR"
geri_al
(cd "$KOK" && npx jest tests/icerik/kullanim-yaldizi-nobet.test.ts --reporters=default 2>&1) \
  | sed 's/\x1b\[[0-9;]*m//g' | grep -E '^Tests:' | tee -a "$RAPOR"

kos "M1 · kullanım unvanı = sahiplik unvanı" "YASA-5" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
const o=s;s=s.replace(\"kullanimUnvani: 'TWENTY-FIVE STRIKES'\",\"kullanimUnvani: 'UNBROKEN'\");
if(s===o)process.exit(1);fs.writeFileSync(p,s);"

kos "M2 · bildirim eşiği 25→30 (sunucudan ayrışır)" "YASA-3" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
const o=s;s=s.replace('  sayi: 25,','  sayi: 30,');
if(s===o)process.exit(1);fs.writeFileSync(p,s);"

kos "M3 · bir yazıt silindi (kapsam seed'den ayrışır)" "YASA-9" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
const bas=s.indexOf(\"    itemCode: 'TETSU_CORE',\");
if(bas<0)process.exit(1);
const acilis=s.lastIndexOf('  {',bas);const kapanis=s.indexOf('  },',bas)+5;
fs.writeFileSync(p,s.slice(0,acilis)+s.slice(kapanis));"

kos "M4 · sahiplik sayacı altın giydi" "YASA-2" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
const o=s;s=s.replace(\"    token: 'brandMuted',\n    sifirDurumu: 'ZeroLaw\",\"    token: 'brandGold',\n    sifirDurumu: 'ZeroLaw\");
if(s===o)process.exit(1);fs.writeFileSync(p,s);"

kos "M5 · stat tarayıcısının sembolleri bozuldu" "YASA-4 (pozitif kontrol)" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
const o=s;s=s.replace(\"semboller: ['gildedAt', 'masteryCount'],\",\"semboller: ['gildedAtYok', 'masteryCountYok'],\");
if(s===o)process.exit(1);fs.writeFileSync(p,s);"

kos "M6 · park sebebi silindi" "YASA-8" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
const bas=s.indexOf('    parkSebebi:\n      \'🔴 ÖLÇÜM YOK');
if(bas<0)process.exit(1);
const son=s.indexOf(\"Bugün: PARK-OLCUM.',\",bas);
if(son<0)process.exit(1);
fs.writeFileSync(p,s.slice(0,bas)+'    parkSebebi: null,'+s.slice(son+\"Bugün: PARK-OLCUM.',\".length));"

kos "M7 · çağrı yeri tanım dosyasına çevrildi (varlık≠rol)" "YASA-1" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
const o=s;s=s.replace(\"  cagriDosyasi: 'src/features/lfa/lfa.socket.ts',\",\"  cagriDosyasi: 'src/features/user/item/identity-mastery.service.ts',\");
if(s===o)process.exit(1);fs.writeFileSync(p,s);"

kos "KONTROL · zararsız yorum satırı" "HİÇBİRİ (yeşil kalmalı)" "
const fs=require('fs');const p='$ICERIK';let s=fs.readFileSync(p,'utf8');
fs.writeFileSync(p,s.replace('// 1. AİLE KİMLİĞİ','// 1. AİLE KİMLİĞİ (kontrol örneği — davranışa dokunmaz)'));"

geri_al
echo "=== BİTTİ — dosyalar yedekten geri yüklendi ===" | tee -a "$RAPOR"
(cd "$KOK" && git status --porcelain src/content/kullanim-yaldizi tests/icerik | tee -a "$RAPOR")
