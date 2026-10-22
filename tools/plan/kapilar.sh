#!/usr/bin/env bash
#
# ═══════════════════════════════════════════════════════════════════════════
# SUNUCU PLAN KAPILARI — TEK KOŞUCU (2026-09-08 · PK-surec-17'nin sunucu yarısı)
# ═══════════════════════════════════════════════════════════════════════════
#
# KUSUR NEYDİ: `tools/plan/` altında SEKİZ kapı/sınav var ve HİÇBİRİ
# kendiliğinden koşmuyordu. Hepsi opt-in'di: koşan tek yol bir insanın elle
# `python3 tools/plan/defter_kapisi.py` yazmasıydı. Ölçüm bunu kanıtladı —
# `indeks_kapisi.py` bu turda ELLE koşulduğunda KIRMIZI çıktı (KAPI-5
# bayatlık: plan damgası günün kod commit'lerinden ESKİYDİ) ve kimse
# görmemişti. Bir kapı koşulmuyorsa YOKTUR ([[feedback_arac_kapsami]]).
#
# ⚠ KAPSAM KENDİ KENDİNE GENİŞLER — ELLE LİSTE TUTULMAZ.
# Aşağıdaki liste ELLE yazılmıştır AMA `--kapsam-sinavi` her `*_kapisi.py` ve
# `*_test.py` dosyasının listede olduğunu DOĞRULAR. Yani yarın yeni bir kapı
# eklenir ve buraya yazılmazsa koşucu KIRMIZI yanar. Elle tutulan bir liste,
# ölçülmeyen bir kapsamdır; bu satır o boşluğu kapatır.
#
# ⚠ HIZ BİR KAPI ÖZELLİĞİDİR: yavaş kapı, ATLANAN kapıya dönüşür. Ölçüldü —
#   defter_kapisi 0.5s · erteleme_kapisi 0.4s · sahipsiz_yuzey 0.1s ·
#   kapi_tanimi 0.6s · miras_test 0.5s · sirada_test 1.5s  → TOPLAM ~4 s.
#   İKİSİ BİLEREK DIŞARIDA ve sebebi yazılı:
#     · indeks_kapisi.py  26 s — ve KAPI-5 doğası gereği HER kod commit'inden
#       sonra kırmızıdır (plan damgası bayatlar). `damgala.py` ile tazelenir;
#       push kapısına konsaydı her push'u kırar ve İLK GÜN devre dışı
#       bırakılırdı ("gürültülü bir kapı, kapı olmamaktan kötüdür").
#     · kapi_test.py     101 s — kendi içinde git ağacı klonlayıp mutasyon
#       koşuyor; push bütçesini tek başına 2.5 katına çıkarır.
#     · kapi_iddiasi_kapisi.py 28 s — İKİ DEPONUN tüm kaynak ağacını gezip
#       dosya adı indeksi kuruyor (2.527 dosya). Ucuzlatılabilir mi diye
#       ölçüldü: maliyetin tamamı ağaç gezme + okuma. Önbellek koymak kapıyı
#       BAYAT bir indekse bağlardı ve "gösterdiği dosya silindi" ihlalini
#       tam da yakalaması gereken anda kaçırırdı. Doğruluk hızdan önce
#       gelir ⇒ `--tam` listesinde.
#     · atif_kapisi.py        21 s — ALTI kökte `.md` adı indeksi kuruyor
#       (651 ad). Aynı gerekçe: çözünürlük tabanı önbelleğe alınırsa "atıf
#       ettiğim belge SİLİNDİ" ihlali tam da yakalanması gereken anda
#       kaçar.
#   İkisi de `--tam` ile koşar ve kapsam sınavında MUAF olarak SAYILIR
#   (gizlenmez: muafiyet BASILIR).
#
set -uo pipefail
cd "$(dirname "$0")/../.."

# 🔴 GİT KANCASININ ORTAMI MİRAS GELMEZ (2026-09-25, `sk-kaynak` worktree'sinde
# ölçüldü). `git push` pre-push kancasını GIT_DIR set edilmiş hâlde çağırır;
# bir git WORKTREE'sinde bu değer MUTLAK yoldur ve `git -C <başka depo>`
# komutlarını EZER. Sonuç: `android_park_kapisi` RN deposu yerine BU deponun
# HEAD'ini okudu ("mühür kırık", 797 sahte kirli kayıt), `inis_maliyeti_kapisi`
# eski deponun dalını çözemedi — ikisi de sahte kırmızı. Ana ağaçta GIT_DIR
# göreli (`.git`) geldiği için görünmüyordu. Kapılar depoları KENDİLERİ bulur;
# kancanın git değişkenleri burada düşürülür.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX GIT_COMMON_DIR

HIZLI=(
  tools/plan/defter_kapisi.py
  tools/plan/erteleme_kapisi.py
  tools/plan/sahipsiz_yuzey_kapisi.py
  tools/plan/kapi_tanimi_kapisi.py
  tools/plan/miras_test.py
  tools/plan/damga_test.py
  tools/plan/sirada_test.py
  tools/plan/bes_yasa_matrisi.py
  tools/plan/kablo_iddiasi_kapisi.py
  tools/plan/anayasa_bant_kapisi.py
  tools/plan/envanter_hijyen_kapisi.py
  tools/plan/tek_sayac_kapisi.py
  tools/plan/yayin_rafi_kapisi.py
  tools/plan/kaynak_haritasi_kapisi.py   # 2.0 indeksi (fazlar/00-INDEKS-2.0.md) · 1.3 indeksi arşiv, muafiyet yok
  tools/plan/inis_maliyeti_kapisi.py
  tools/plan/i1_capraz.py
  tools/plan/android_park_kapisi.py
  tools/plan/lfa_only_launch_kapisi.py   # kod statik + prod kanıtı ≤7 gün (--prod ile SSH salt-okur yeniler)
  # ── SK (2.0) kapıları ────────────────────────────────────────────────────
  # ⚠ BAŞKA KLASÖRDE YAŞIYORLAR ve bu yüzden neredeyse sessizce dışarıda
  #   kalıyorlardı: kapsam sınavı yalnız `tools/plan/*_kapisi.py` deseni
  #   arıyordu, ikisi de `tools/nobet/*_guard.py`. Yazılıp hiç koşmayan bir
  #   kapı, olmayan kapıdan beterdir — güven verir. Desen aşağıda genişledi.
  tools/nobet/sk_saf_kural_guard.py      # *.rules.ts saf kalır (ithal çemberi · saat · sahte oyuncu)
  tools/nobet/sk_icerik_guard.py         # katalog taze · canlı dil · ürün satırı dokunulmamış
  tools/nobet/sk_tr_parite_guard.py      # TR iskelet · özel ad · sığma · kapsam
  tools/nobet/sk_marka_guard.py          # KARAR 22 + 24: ⓘ'de izinsiz ürün adı 0 · prototype 0 · istisnalar yerinde
  tools/nobet/sk_tr_islem_sozu_guard.py  # KARAR 103: TR oyuncu metninde trade/trading/trader 0 · alım-satım 0 · barter dışı takas 0
  tools/nobet/coin-filtre-nobeti.py      # KARAR 27 (b): coin adımı + 5 $ eşiği tohumda = KARAR tablosu (ağsız; --canli elle)
  tools/nobet/sk_i18n_parite_guard.py    # SK arayüz metni EN=TR · boş 0 · yer tutucu · manifest (S-A2)
  tools/nobet/sk_train_icerik_guard.py   # Train dersleri: şema · EN/TR · rol sığması · kaynak izi · telif · yayın kapısı (TS-0)
  tools/nobet/sk_odul_tablosu_guard.py   # KARAR 4/35 ödül tablosu: şema · kaynak izi · tekil olay · sayı↔kaynak · sk-train'de gold literali yok (TS-0 eki)
)
# YAVAŞ — yalnız `--tam` ile. Muafiyet ADIYLA yazılı, sessiz değil.
YAVAS=(
  tools/plan/indeks_kapisi.py
  tools/plan/kapi_test.py
  tools/plan/kapi_iddiasi_kapisi.py
  tools/plan/atif_kapisi.py
  tools/plan/inis_maliyeti_mutasyon.py   # 2.4 s ama depo ölçmez: kapının KENDİ sınavı (8 sentetik git deposu kurar), kapi_test.py ile aynı sınıf
  tools/plan/kaynak_haritasi_mutasyon.py # 4.6 s, aynı sınıf: kaynak_haritasi_kapisi'nin KENDİ sınavı (kopyada 7 mutasyon + 3 sahte tarih + AST)
)

# ── KAPSAM SINAVI — yeni bir kapı sessizce dışarıda kalamaz ────────────────
kapsam_sinavi() {
  local eksik=0
  for f in tools/plan/*_kapisi.py tools/plan/*_test.py tools/nobet/sk_*_guard.py; do
    [ -e "$f" ] || continue
    local bulundu=0
    for k in "${HIZLI[@]}" "${YAVAS[@]}"; do
      [ "$k" = "$f" ] && bulundu=1 && break
    done
    if [ "$bulundu" -eq 0 ]; then
      echo "🔴 KAPSAM: $f hiçbir listede YOK — yeni kapı sessizce koşmuyor"
      eksik=1
    fi
  done
  return $eksik
}

TAM=0
[ "${1:-}" = "--tam" ] && TAM=1
[ "${1:-}" = "--kapsam-sinavi" ] && { kapsam_sinavi && echo "✅ KAPSAM: her kapı bir listede"; exit $?; }

kapsam_sinavi || exit 1

KOSULACAK=("${HIZLI[@]}")
[ "$TAM" -eq 1 ] && KOSULACAK+=("${YAVAS[@]}")

# ── VAKUM: hiç kapı koşmadıysa "0 kırmızı" İYİ HABER DEĞİLDİR ─────────────
if [ "${#KOSULACAK[@]}" -lt 5 ]; then
  echo "🔴 VAKUM: yalnız ${#KOSULACAK[@]} kapı koşacak — liste budanmış"
  exit 1
fi

echo "== SUNUCU PLAN KAPILARI (${#KOSULACAK[@]} kapı$([ "$TAM" -eq 1 ] && echo ", --tam"))"
KIRMIZI=0
KOSAN=0

# ── HIZLI kapılar PARALEL koşar (2026-10-03 · dal sk-kanca-hiz). Sıralı
# toplam yük altında 25–40 s idi ve pre-push'un kritik yolu buydu; en yavaş
# tek kapı ~2,7 s. Paralel güvenli: hiçbiri öbürünün dosyasını okumaz, her
# biri yalnız KENDİ taban dosyasını (o da yalnız mandal/ilk koşuda) yazar
# (ölçüldü: `write_text`/`open(…,"w")` taraması, çapraz okuma 0).
# YAVAŞ kapılar (`--tam`) eskisi gibi SIRALI: kendi sentetik git depolarını
# ve mutasyon kopyalarını kuruyorlar. Hüküm ve çıktı sırası DEĞİŞMEDİ —
# sonuçlar aşağıda liste sırasıyla okunur.
PDIZIN="$(mktemp -d "${TMPDIR:-/tmp}/chw-kapilar.XXXXXX")" || {
  echo "🔴 VAKUM: geçici dizin açılamadı — kapılar KOŞULAMADI"
  exit 1
}
trap 'rm -rf "$PDIZIN"' EXIT
i=0
for k in "${HIZLI[@]}"; do
  i=$((i + 1))
  [ -f "$k" ] || continue
  ( python3 "$k" > "$PDIZIN/$i.out" 2>&1; echo $? > "$PDIZIN/$i.kod" ) < /dev/null &
done
wait

i=0
for k in "${KOSULACAK[@]}"; do
  i=$((i + 1))
  if [ ! -f "$k" ]; then
    echo "🔴 $k YOK — kapı KOŞULAMADI (eksik dosya da KIRMIZI'dır)"
    KIRMIZI=$((KIRMIZI + 1))
    continue
  fi
  if [ "$i" -le "${#HIZLI[@]}" ]; then
    OUT=$(cat "$PDIZIN/$i.out" 2>/dev/null)
    RC=$(cat "$PDIZIN/$i.kod" 2>/dev/null)
    RC=${RC:-1}   # kod dosyası yoksa kapı KOŞMAMIŞTIR — kırmızı
  else
    OUT=$(python3 "$k" 2>&1)
    RC=$?
  fi
  KOSAN=$((KOSAN + 1))
  if [ "$RC" -ne 0 ]; then
    echo "🔴 $(basename "$k") (çıkış $RC)"
    echo "$OUT" | tail -6 | sed 's/^/     /'
    KIRMIZI=$((KIRMIZI + 1))
  else
    echo "✅ $(basename "$k")"
  fi
done

if [ "$TAM" -eq 0 ]; then
  echo "   ⓘ MUAF (yalnız --tam): ${YAVAS[*]} — gerekçe dosyanın başlığında"
fi

if [ "$KIRMIZI" -gt 0 ]; then
  echo "🔴 $KOSAN kapıdan $KIRMIZI KIRMIZI"
  exit 1
fi
echo "✅ $KOSAN KAPI, KIRMIZI YOK"
