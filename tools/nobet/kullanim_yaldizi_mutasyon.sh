#!/usr/bin/env bash
# KULLANIM YALDIZI NÖBETİ — mutasyon bataryası.
#
# Her mutasyon KENDİ yasasını kırar; KONTROL yeşil kalır.
#
# ═══ 2026-09-17 ONARIMI (hüküm 21.284) — ÜÇ KUSUR ═══════════════════════════
# Bu koşucu doğru mutasyonları taşıyordu ama kanıtını koruyamıyordu:
#
#  ① KARNE /tmp'YE YAZILIYORDU (`RAPOR=/tmp/...`). /tmp silinir; silindiği an
#     "mutasyonlar geçti" cümlesi DAYANAKSIZ kalır — kanıtı olmayan iddia.
#     Depo kuralı: karne DİSKE, yani depoya yazılır. Aynı şey yedek için de
#     geçerliydi: yedek /tmp'deyken süreç öldürülürse depo BOZUK kalır ve
#     kurtarma kaynağı da gitmiş olur.
#     ⇒ karne `tools/nobet/kullanim-yaldizi-mutasyon-karnesi.txt`,
#        yedek `tools/nobet/yedek/` altında.
#
#  ② KOŞUM `npx jest` İDİ. Proje kuralı: ajan/paralel koşumda test YALNIZ
#     izole kutuda koşar (`scripts/test-izole.sh` kendi geçici DB'sini açar,
#     bitince siler). Düz `jest` paylaşılan lokal DB'ye gider; yan yana koşan
#     iki oturum birbirinin verisini bozar ve kırmızı/yeşil anlamını yitirir.
#     ⇒ komşu koşucu `gun-defteri-mutasyon.sh`in deseni alındı.
#
#  ③ ÇIPA TEKLİĞİ DENETLENMİYORDU. Yamalar `node -e` ile `replace(eski,yeni)`
#     yapıyor ve yalnız "hiç değişmedi" hâlini yakalıyordu (`s===o`). Ama asıl
#     tehlike BİRDEN FAZLA eşleşmedir: `replace` ilkini değiştirir, mutasyon
#     NİYET EDİLMEYEN yere düşer, kendi yasasının yanından bile geçmez ve
#     karne onu "uygulandı" diye yazar. Bu tam olarak `ortak-kos.sh`in doğuş
#     sebebidir (KÖKEN MÜHRÜ M11) — alet vardı, bu koşucu onu çağırmıyordu.
#     ⇒ tek satırlık mutasyonlar `nobet_yama` ile (0 eşleşme → exit 3,
#        >1 eşleşme → exit 4). Blok silen M3/M6 `nobet_yama` ile ifade
#        edilemez (birebir dize değişimi değil), onlarda sayım node içine
#        kondu ve belirsiz çıpa AYNI ŞEKİLDE reddedilir.
#
# Koşum:  bash tools/nobet/kullanim_yaldizi_mutasyon.sh
# Karne:  tools/nobet/kullanim-yaldizi-mutasyon-karnesi.txt
set -uo pipefail

KOK="/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0"
ICERIK="$KOK/src/content/kullanim-yaldizi/kullanim-yaldizi.icerik.ts"
NOBET_REL="tests/icerik/kullanim-yaldizi-nobet.test.ts"
YEDEK_DIZIN="$KOK/tools/nobet/yedek"
YEDEK="$YEDEK_DIZIN/kullanim-yaldizi.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/kullanim-yaldizi-mutasyon-karnesi.txt"

source "$KOK/tools/nobet/ortak-kos.sh"   # nobet_yama (çıpa tekliği) · nobet_hukum (üç hâl)

# YEDEK ÖNCE DİSKE: `trap`/`finally` öldürülen süreçte koşmaz. Yedek bellekte
# ya da /tmp'de tutulursa mutasyon yarıda kesildiğinde depo BOZUK kalır.
mkdir -p "$YEDEK_DIZIN"
cp "$ICERIK" "$YEDEK" || exit 1

: > "$KARNE"
{
  echo "KULLANIM YALDIZI — MUTASYON KARNESİ · $(date '+%Y-%m-%d %H:%M')"
  echo "hedef : src/content/kullanim-yaldizi/kullanim-yaldizi.icerik.ts"
  echo "nöbet : $NOBET_REL  (izole DB, scripts/test-izole.sh)"
  echo "─────────────────────────────────────────────────────────────────────"
} >> "$KARNE"

geri_al() { cp "$YEDEK" "$ICERIK"; }

kos_nobet() { (cd "$KOK" && bash scripts/test-izole.sh "$NOBET_REL" 2>&1); }

TUTTU=0; KACIRDI=0; ESLESMEDI=0

# $1 ad · $2 beklenen (RED|GREEN) · $3 kırılması beklenen yasa · $4.. yama komutu
kos() {
  local ad="$1" beklenen="$2" yasa="$3"; shift 3
  geri_al
  if ! "$@" 2>>"$KARNE"; then
    # Çıpa yok (3) ya da BELİRSİZ (4) — ikisi de "mutasyon uygulanmadı" demek.
    # Sessizce yeşil saymak, tabanın kendini sınamasıdır: kanıt DEĞİL.
    printf '%-52s bekle=%-6s sonuc=%-12s !!! ESLESMEDI — KANIT DEGIL !!!\n          yasa: %s\n' \
      "$ad" "$beklenen" "UYGULANMADI" "$yasa" >> "$KARNE"
    ESLESMEDI=$((ESLESMEDI + 1)); geri_al; return
  fi
  local cikti hukum ozet kirilan
  cikti="$(kos_nobet)"
  hukum="$(nobet_hukum "$cikti")"
  ozet="$(printf '%s' "$cikti" | sed -E 's/'$'\x1b''\[[0-9;]*m//g' | grep -E '^Tests:' | head -1)"
  # ÜÇÜNCÜ HÂL AYRI BASILIR: derlenmeyen mutasyon kanıt değildir; `Tests: 0
  # total` bir başarı değil bir körlüktür ([[feedback_vakum_basari]]).
  [ "$hukum" = "DERLENMEDI" ] && ozet="!!! DERLENMEDI / HIC KOSMADI — KANIT DEGIL !!!"
  kirilan="$(printf '%s' "$cikti" | sed -E 's/'$'\x1b''\[[0-9;]*m//g' \
             | grep -E '●.*›' | sed 's/.*› //' | sort -u | head -6 | tr '\n' '|')"
  local sonuc="$hukum" damga="TUTTU"
  if [ "$hukum" != "$beklenen" ]; then damga="!!! KACIRDI !!!"; KACIRDI=$((KACIRDI + 1));
  else TUTTU=$((TUTTU + 1)); fi
  printf '%-52s bekle=%-6s sonuc=%-12s %s\n          yasa: %s\n          %s\n          kırılan: %s\n' \
    "$ad" "$beklenen" "$sonuc" "$damga" "$yasa" "$ozet" "$kirilan" >> "$KARNE"
  geri_al
}

# ── M0 TABAN ────────────────────────────────────────────────────────────────
geri_al
M0_CIKTI="$(kos_nobet)"
M0_HUKUM="$(nobet_hukum "$M0_CIKTI")"
M0_OZET="$(printf '%s' "$M0_CIKTI" | sed -E 's/'$'\x1b''\[[0-9;]*m//g' | grep -E '^Tests:' | head -1)"
printf '%-52s bekle=%-6s sonuc=%-12s %s\n          %s\n' \
  "M0 · dokunulmamış taban" "GREEN" "$M0_HUKUM" \
  "$([ "$M0_HUKUM" = GREEN ] && echo TUTTU || echo '!!! TABAN YESIL DEGIL !!!')" "$M0_OZET" >> "$KARNE"
if [ "$M0_HUKUM" != "GREEN" ]; then
  echo "🔴 M0 yeşil değil — mutasyonlar anlamsız, sınav durduruldu." | tee -a "$KARNE"
  cat "$KARNE"; exit 1
fi

# ── MUTASYONLAR — tek satırlıklar nobet_yama ile (çıpa tekliği ŞART) ────────
kos "M1 · kullanım unvanı = sahiplik unvanı" RED "YASA-5 · iki unvan ayrı kalır" \
  nobet_yama "$ICERIK" \
  "kullanimUnvani: 'TWENTY-FIVE STRIKES'" "kullanimUnvani: 'UNBROKEN'"

kos "M2 · bildirim eşiği 25→30 (sunucudan ayrışır)" RED "YASA-3 · eşik sunucuyla aynı" \
  nobet_yama "$ICERIK" "  sayi: 25," "  sayi: 30,"

kos "M4 · sahiplik sayacı altın giydi" RED "YASA-2 · yaldız rengi yalnız kullanımda" \
  nobet_yama "$ICERIK" "    token: 'brandMuted'," "    token: 'brandGold',"

kos "M5 · stat tarayıcısının sembolleri bozuldu" RED "YASA-4 · semboller kaynakta bulunur" \
  nobet_yama "$ICERIK" \
  "semboller: ['gildedAt', 'masteryCount']," "semboller: ['gildedAtYok', 'masteryCountYok'],"

kos "M7 · çağrı yeri tanım dosyasına çevrildi" RED "YASA-1 · varlık ≠ rol" \
  nobet_yama "$ICERIK" \
  "  cagriDosyasi: 'src/features/lfa/lfa.socket.ts'," \
  "  cagriDosyasi: 'src/features/user/item/identity-mastery.service.ts',"

# ── Blok silen mutasyonlar — nobet_yama ile ifade edilemez (birebir dize
#    değişimi değil). Çıpa tekliği node içinde AYNI katılıkla denetlenir:
#    0 eşleşme → exit 3, >1 eşleşme → exit 4, ikisi de ESLESMEDI sayılır.
kos "M3 · bir yazıt silindi (kapsam seed'den ayrışır)" RED "YASA-9 · kapsam seed ile aynı" \
  node -e "
const fs=require('fs');const p='$ICERIK';const s=fs.readFileSync(p,'utf8');
const capa=\"    itemCode: 'TETSU_CORE',\";
const n=s.split(capa).length-1;
if(n===0){console.error('CIPA YOK: '+capa);process.exit(3);}
if(n>1){console.error('CIPA BELIRSIZ ('+n+' eslesme): '+capa);process.exit(4);}
const bas=s.indexOf(capa);
const acilis=s.lastIndexOf('  {',bas);const kapanis=s.indexOf('  },',bas)+5;
if(acilis<0||kapanis<5){console.error('BLOK SINIRI BULUNAMADI');process.exit(3);}
fs.writeFileSync(p,s.slice(0,acilis)+s.slice(kapanis));"

kos "M6 · park sebebi silindi" RED "YASA-8 · park sebebi adıyla yazılır" \
  node -e "
const fs=require('fs');const p='$ICERIK';const s=fs.readFileSync(p,'utf8');
// ⚠ ÇIPA UZUN OLMAK ZORUNDA: yalnız \"    parkSebebi:\" iki yerde geçer
// (null taşıyan kayıt + hedef kayıt) ve sayım bunu 2026-09-17 koşusunda
// yakaladı. Çıpa, hedefi TEK BAŞINA ayıracak kadar uzun tutulur.
const capa=\"    parkSebebi:\\n      '🔴 ÖLÇÜM YOK\";
const n=s.split(capa).length-1;
if(n===0){console.error('CIPA YOK: '+capa);process.exit(3);}
if(n>1){console.error('CIPA BELIRSIZ ('+n+' eslesme): '+capa);process.exit(4);}
const bas=s.indexOf(capa);
const bit=\"Bugün: PARK-OLCUM.',\";
const son=s.indexOf(bit,bas);
if(son<0){console.error('PARK METNI SONU BULUNAMADI');process.exit(3);}
fs.writeFileSync(p,s.slice(0,bas)+'    parkSebebi: null,'+s.slice(son+bit.length));"

# ── KONTROL — yalnız yorum; YEŞİL KALMALI ──────────────────────────────────
kos "KONTROL · zararsız yorum satırı" GREEN "hiçbiri (yeşil kalmalı)" \
  nobet_yama "$ICERIK" \
  "// 1. AİLE KİMLİĞİ" "// 1. AİLE KİMLİĞİ (kontrol mutasyonu — davranışa dokunmaz)"

# ── GERİ YÜKLEME KANITI — "geri aldım" bir iddiadır, cmp bir ölçümdür ──────
geri_al
if cmp -s "$ICERIK" "$YEDEK"; then GERI="bire bir"; else GERI="!!! AYRISTI — ELLE BAKILMALI !!!"; fi
{
  echo "─────────────────────────────────────────────────────────────────────"
  echo "TUTTU    : $TUTTU"
  echo "KACIRDI  : $KACIRDI"
  echo "ESLESMEDI: $ESLESMEDI"
  echo "GERİ     : $GERI"
} >> "$KARNE"

cat "$KARNE"
[ "$KACIRDI" -eq 0 ] && [ "$ESLESMEDI" -eq 0 ] && [ "$GERI" = "bire bir" ]
