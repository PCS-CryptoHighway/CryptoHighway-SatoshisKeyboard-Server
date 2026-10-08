#!/usr/bin/env bash
# SET MERDİVENİ NÖBETİ — mutasyon koşumu (21.6 · 2026-09-11 · 3. tur).
#
# YEDEK ÖNCE DİSKE ([[bitiş tanımı]]: `finally` öldürülen süreçte KOŞMAZ —
# yedek bellekte tutulursa mutasyon yarıda kesildiğinde depo bozuk kalır).
# Her mutasyon KENDİ yasasını kırar; KONTROL örnekleri yeşil kalmak zorunda
# (yoksa nöbet "her düzenleme kırmızı" makinesidir, kural nöbeti değil).
set -u

# 10-08: KOK eskiden başka bir makinenin worktree yoluna çiviliydi → betik
# bu düzende hiç koşamıyordu. Artık betiğin kendi deposu.
KOK="$(cd "$(dirname "$0")/../.." && pwd -P)"
# iOS dalları (YASA-5/8/13/14/15) ancak iOS kökü verilirse ölçülür; verilmezse
# mutasyon karnesi o yasalar için kanıt DEĞİLDİR → koşu reddedilir.
: "${CHW_IOS_KOK:?CHW_IOS_KOK ver (ör. ../IOS-k6-birlesim-6) — iOS kökü olmadan YASA-13/14/15 atlanır}"
export CHW_IOS_KOK
HEDEF="$KOK/src/content/set-merdiveni/set-merdiveni.icerik.ts"
YEDEK="$KOK/tools/nobet/set-merdiveni.icerik.ts.YEDEK"
KARNE="$KOK/tools/nobet/set-merdiveni-mutasyon-karnesi.txt"
NOBET="tests/icerik/set-merdiveni-nobet.test.ts"

cp "$HEDEF" "$YEDEK" || exit 1
: > "$KARNE"
echo "# SET MERDİVENİ — mutasyon karnesi · $(date '+%Y-%m-%d %H:%M') · yedek: tools/nobet/$(basename "$YEDEK")" >> "$KARNE"

kos() { # $1=ad $2=beklenen(KIRMIZI|YESIL) $3=kural
  local ham kod cikti
  # 🔴 UYGULANMAYAN MUTASYON KANIT DEĞİLDİR ([[feedback_mutasyon_yesil_kalirsa]]:
  # "mutasyon o dala hiç ulaşmıyordu"). İlk koşumda M16'nın perl deseni dosyayla
  # eşleşmedi, dosya değişmedi ve nöbet HAKLI OLARAK yeşil kaldı — karne bunu
  # "KAÇIRDI" diye yazdı, oysa kaçıran nöbet değil mutasyondu. Artık M0/K dışı
  # her adımda hedef yedeğe eşitse adım GEÇERSİZ damgalanır.
  if [ "$1" != "M0" ] && cmp -s "$HEDEF" "$YEDEK"; then
    printf '%-8s %-46s bekle=%-8s sonuc=%-8s %s\n        kural: %s\n        kirilan: %s\n' \
      "$1" "(perl deseni eslesmedi)" "$2" "—" "!!! GECERSIZ (MUTASYON UYGULANMADI) !!!" "$3" "—" >> "$KARNE"
    return
  fi
  # ⚠ Ajan/paralel koşumda test YALNIZ izole betikle (CLAUDE.md güvenlik çiti).
  # Kendi `_test` DB'si ortamda verildiyse (dilim DB'si) doğrudan; yoksa izole betik.
  if [ -n "${DATABASE_URL:-}" ] && [[ "$DATABASE_URL" == *_test* ]]; then
    ham=$(cd "$KOK" && npx dotenv -e .env.test -- node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js "$NOBET" 2>&1)
  else
    ham=$(cd "$KOK" && bash scripts/test-izole.sh "$NOBET" 2>&1)
  fi
  kod=$?
  cikti=$(printf '%s' "$ham" | sed -E 's/'$'\x1b''\[[0-9;]*m//g')
  local sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
  local kirilan
  kirilan=$(echo "$cikti" | grep -oE '● SET MERDİVENİ NÖBETİ › [^›]+' | sed 's/● SET MERDİVENİ NÖBETİ › //' | sort -u | tr '\n' '|')
  local hukum="TUTTU"; [ "$sonuc" != "$2" ] && hukum="!!! KACIRDI !!!"
  # Derlenmeyen mutasyon kanıt DEĞİLDİR: "Tests: 0 total" ya da ts hatası ayrıca damgalanır.
  local derleme="derlendi"
  if echo "$cikti" | grep -qE 'Test suite failed to run|TS[0-9]{4}:'; then derleme="!!! DERLENMEDI !!!"; hukum="!!! GECERSIZ (derlenmedi) !!!"; fi
  printf '%-8s %-46s bekle=%-8s sonuc=%-8s %s [%s]\n        kural: %s\n        kirilan: %s\n' \
    "$1" "$(echo "$cikti" | grep -oE 'Tests:.*' | head -1)" "$2" "$sonuc" "$hukum" "$derleme" "$3" "${kirilan:-—}" >> "$KARNE"
  cp "$YEDEK" "$HEDEF"
}

# ── M0 — taban
kos "M0" "YESIL" "mutasyonsuz taban"

# ── M1 — YASA-1: kanal kanıtı uydurma bir sembole bağlandı (tanım rolü)
perl -0pi -e "s/tanimSembolu: 'grantRewardItem',/tanimSembolu: 'grantRankItem',/" "$HEDEF"
kos "M1" "KIRMIZI" "YASA-1 kanal CANLI olmali (tanim rolu)"

# ── M2 — YASA-1: işçi başlatma sembolü uydurma (koşulsuz başlatma satırı bulunamaz)
perl -0pi -e "s/sembol: 'startLFALeaderboardRewardWorker' \}/sembol: 'startLFARewardWorker' }/" "$HEDEF"
kos "M2" "KIRMIZI" "YASA-1 isci KOSULSUZ baslatilmali (baslatma rolu)"

# ── M3 — YASA-2: oyuncu kanal cümlesi ölü kanalın diline döndü
perl -0pi -e "s/\"Pieces come from the board\. Close the day/\"Pieces fall in LFA. Close the day/" "$HEDEF"
kos "M3" "KIRMIZI" "YASA-2 olu kanalin dili (fall) oyuncu metnine giremez"

# ── M4 — YASA-2: bir içerik parçası (başlık) LFA_DROP kanalı taşıdı
# ⚠ İlk koşumda desen `kanal: 'SIRALAMA',` idi ve İLK geçişi KANAL_KANITI.kanal'a
#   denk geldi — mutasyon hedeflenen METİN yerine kanıt nesnesini bozdu (YASA-1
#   kırıldı, YASA-2 değil). Desen artık başlık metnine ÇİVİLİ.
perl -0pi -e "s/enMetin: 'WHAT OPENS',\n    trMetin: 'NE AÇILIR',\n    kanal: 'SIRALAMA',/enMetin: 'WHAT OPENS',\n    trMetin: 'NE AÇILIR',\n    kanal: 'LFA_DROP',/" "$HEDEF"
kos "M4" "KIRMIZI" "YASA-2 olu kanal vaat edilmez"

# ── M5 — YASA-3: kanıtsız 5/5 ALTIN giydi
perl -0pi -e "s/kanitsiz: \{\n    token: 'HAT_AKSANI' as string,/kanitsiz: {\n    token: 'brandGold' as string,/" "$HEDEF"
kos "M5" "KIRMIZI" "YASA-3 kanitsiz 5\/5 altin giyemez"

# ── M6 — YASA-3: kanıtlı 5/5 glifini kaybetti (renk TEK kanal kaldı)
perl -0pi -e "s/glif: 'checkmark\.seal\.fill' as string \| null,/glif: null as string | null,/" "$HEDEF"
kos "M6" "KIRMIZI" "YASA-3 kanit sekil kanali (glif) tasir"

# ── M7 — YASA-4: bir basamak SKU'ya bağlandı (ilk geçiş: cevap)
perl -0pi -e "s/satis: 'YOK',/satis: 'SKU',/" "$HEDEF"
kos "M7" "KIRMIZI" "YASA-4 basamak satilmaz"

# ── M8 — YASA-5: ilk eşik 4 oldu (artan sıra bozuldu)
perl -0pi -e "s/esik: \{ tur: 'SABIT', deger: 2, kaynak: null \},/esik: { tur: 'SABIT', deger: 4, kaynak: null },/" "$HEDEF"
kos "M8" "KIRMIZI" "YASA-5 esikler kesin artan, ilk 2"

# ── M9 — YASA-6: bildirilen eğri sayısı türetilmemiş bir sayıya döndü
perl -0pi -e "s/cekilis: 17\.1, gun: 15, yalnizGunluk: 17/cekilis: 12.0, gun: 15, yalnizGunluk: 17/" "$HEDEF"
kos "M9" "KIRMIZI" "YASA-6 egri OLCUMDEN (analitik yeniden hesap)"

# ── M10 — YASA-7: sahte aciliyet sızdı
perl -0pi -e "s/enMetin: 'WHAT OPENS',/enMetin: 'WHAT OPENS — LAST CHANCE',/" "$HEDEF"
kos "M10" "KIRMIZI" "YASA-7 sahte aciliyet yok"

# ── M11 — YASA-8: ham withAnimation(.easeInOut…) kaçağı (Reduce Motion kapısını atlar)
perl -0pi -e "s/yol: 'RDLMotion\.honest\(RDLMotion\.reveal, travel: false\)',/yol: 'withAnimation(.easeInOut(duration: 0.3))',/" "$HEDEF"
kos "M11" "KIRMIZI" "YASA-8 hareket RDLMotion uzerinden"

# ── M12 — YASA-8: ölçülmemiş efekt CANLI ilan edildi (ms hâlâ null)
perl -0pi -e "s/durum: 'PARK-OLCUM' as HareketDurumu,/durum: 'CANLI' as HareketDurumu,/" "$HEDEF"
kos "M12" "KIRMIZI" "YASA-8 olculmemis hareket girmez"

# ── M13 — YASA-9: dokunulan dosya listesine LFA dosyası girdi
perl -0pi -e "s/  'tools\/nobet\/set-merdiveni-mutasyon\.sh',\n\];/  'tools\/nobet\/set-merdiveni-mutasyon.sh',\n  'src\/features\/lfa\/lfa.drop.ts',\n];/" "$HEDEF"
kos "M13" "KIRMIZI" "YASA-9 LFA donuk"

# ── M14 — YASA-10: şeride 32pt'lik bir dokunma hedefi eklendi (44pt altı)
perl -0pi -e "s/var: false as boolean,\n    pt: null as number \| null,\n    rol: null as string \| null,/var: true as boolean,\n    pt: 32 as number | null,\n    rol: 'DÜĞME' as string | null,/" "$HEDEF"
kos "M14" "KIRMIZI" "YASA-10 dokunma hedefi >=44pt"

# ── M15 — YASA-11: TR paritesi boşaltıldı
perl -0pi -e "s/trMetin: 'NE AÇILIR',/trMetin: '',/" "$HEDEF"
kos "M15" "KIRMIZI" "YASA-11 TR paritesi"

# ── M16 — YASA-12: referans IP sızdı (lore)
# ⚠ İlk koşumda desen `who was loud. '` idi; dosyada o segment "loud. It remembers"
#   diye sürüyor — desen eşleşmedi, dosya değişmedi, nöbet haklı olarak yeşil
#   kaldı. Desen düzeltildi; koşucu artık uygulanmayan mutasyonu GEÇERSİZ sayar.
perl -0pi -e "s/'The board does not remember who was loud\. It remembers/'The Engraving board does not remember who was loud. It remembers/" "$HEDEF"
kos "M16" "KIRMIZI" "YASA-12 referans IP yok"

# ── M17 — YASA-13: CANLI anahtarın metni tablodan koptu
perl -0pi -e "s/enMetin: 'THE LINE ANSWERS',/enMetin: 'THE LINE REPLIES',/" "$HEDEF"
kos "M17" "KIRMIZI" "YASA-13 AYNA — CANLI anahtar tabloyla birebir"

# ── M18 — YASA-14: canlı tablo temiz ama borç yeniden AÇIK ilan edildi (bildirim bayatlar)
#    (10-08: borç KAPANDI; mandalın öbür yönü)
perl -0pi -e "s/durum: 'KAPANDI' as 'ACIK' \| 'KAPANDI',/durum: 'ACIK' as 'ACIK' | 'KAPANDI',/" "$HEDEF"
kos "M18" "KIRMIZI" "YASA-14 sevk borcu mandali (KAPANDI yonu)"

# ── M19 — YASA-13: emekli bekleyen blok iOS'ta silinmişken SILINECEK ilan edildi
#    (iki yönlü mandal; iOS c6f6edd2 sildi → Server SILINDI, sk-birlesim-7)
perl -0pi -e "s/bekleyenBlokDurum: 'SILINDI' as/bekleyenBlokDurum: 'SILINECEK' as/" "$HEDEF"
kos "M19" "KIRMIZI" "YASA-13 emekli blok mandali iki yonlu"

# ── M20 — YASA-13: borç kapalıyken bir satır DEGISTI'ye döndü (ikinci gerçek)
perl -0pi -e "s/(kimlik: 'lore',[\s\S]*?iosDurum: )'CANLI'/\1'DEGISTI'/" "$HEDEF"
kos "M20" "KIRMIZI" "YASA-13 borc kapali = DEGISTI/YENI 0"

# ── M21 — YASA-13: yeni CANLI satırın (tempo) Server metni canlıdan koptu
perl -0pi -e "s/A day you do not hold hands you nothing\./A day you miss hands you nothing./" "$HEDEF"
kos "M21" "KIRMIZI" "YASA-13 CANLI tempo satiri birebir"

# ── M22 — YASA-15: kuşanma kanalı ölü kanala döndü (canlı iOS'un eski cümlesi)
perl -0pi -e "s/enMetin: \"FROM THE LFA BOARD'S ITEM RANKS · OR CARAVAN · OFFICIAL FOR GOLD\",/enMetin: 'EARNED IN LFA · OR BY STANDING IN THE TOP 25',/" "$HEDEF"
kos "M22" "KIRMIZI" "YASA-15 kusanma kanali olu kanali soylemez"

# ── M23 — YASA-15: iOS Server metnini taşırken kuşanma kanalı DEGISTI ilan edildi
#    (iki yönlü mandal; iOS c6f6edd2 aldı → Server CANLI, sk-birlesim-7)
perl -0pi -e "s/(yuzey: 'Dōjō › WEAR YOUR STATE \(WornStateRail\)',\n  iosDurum: )'CANLI'/\1'DEGISTI'/" "$HEDEF"
kos "M23" "KIRMIZI" "YASA-15 iOS mandali (CANLI yonu)"

# ── M24 — YASA-15: TR kanal "tablo" rolünü kaybetti (KARAR 59 n)
perl -0pi -e "s/trMetin: \"LFA TABLOSUNUN EŞYA VEREN SIRALARINDAN/trMetin: \"LFA SIRALAMASININ EŞYA VEREN YERLERİNDEN/" "$HEDEF"
kos "M24" "KIRMIZI" "YASA-15 TR tablo"

# ── M25 — YASA-15: kervan kanalı sessizce düştü (hâl sahiplikten açılır — eksik kanal)
perl -0pi -e "s/ITEM RANKS · OR CARAVAN · OFFICIAL FOR GOLD/ITEM RANKS/" "$HEDEF"
kos "M25" "KIRMIZI" "YASA-15 iki gercek kanal (kervan)"

# ── M26 — YASA-15: sıra sayısı yazıldı (ödül tablosu değişince yalan)
perl -0pi -e "s/FROM THE LFA BOARD'S ITEM RANKS/FROM THE LFA BOARD'S TOP 25/" "$HEDEF"
kos "M26" "KIRMIZI" "YASA-15 sira sayisi yazilmaz"

# ── M27 — YASA-2/15: TR kuşanma kanalına düşüş dili girdi
perl -0pi -e "s/YA DA GOLD İLE CARAVAN · OFFICIAL'DAN/YA DA LFA'DA DÜŞER/" "$HEDEF"
kos "M27" "KIRMIZI" "YASA-2/15 olu kanal dili (duser)"

# ── M28 — YASA-15: kuşanma satırı oyuncu metni taramasından çıktı (YASA-7/11/12 sözlükleri körleşir)
perl -0pi -e "s/  cikti\.push\(KUSANMA_KANALI\.enMetin, KUSANMA_KANALI\.trMetin\);\n//" "$HEDEF"
kos "M28" "KIRMIZI" "YASA-15 kusanma satiri oyuncu metni taramasinda"

# ── KONTROL-1 — zararsız: gerekçe metni değişti (oyuncu görmez): nöbet YEŞİL KALMALI
perl -0pi -e "s/adları fiildir',/adları fiildir (kontrol)',/" "$HEDEF"
kos "K1" "YESIL" "zararsiz gerekce metni degisikligi kurali kirmaz"

# ── KONTROL-2 — zararsız: kutlama notu ifadesi değişti: nöbet YEŞİL KALMALI
perl -0pi -e "s/izole ses konmadı; tören dosyasına dokunulmadı/izole ses konmadı — tören dosyasına dokunulmadı/" "$HEDEF"
kos "K2" "YESIL" "zararsiz not degisikligi kurali kirmaz"

# ── KONTROL-3 — zararsız: kuşanma kanalının iç gerekçe yorumu değişti: YEŞİL KALMALI
perl -0pi -e "s/Kuşanma kanalı borcu: canlı iOS satırı bu ölü iddiayı taşıdıkça DEGISTI\./Kuşanma kanalı borcu — canlı iOS satırı bu ölü iddiayı taşıdıkça DEGISTI./" "$HEDEF"
kos "K3" "YESIL" "zararsiz yorum degisikligi kurali kirmaz"

# ── M29 — iOS kökü: verilen kök bozuk ⇒ atlama değil KIRMIZI (10-08 kör noktası)
#    Dosya mutasyonu değil ortam mutasyonu: hedef yedeğe eşittir, cmp kapısı atlanır.
ham=$(cd "$KOK" && CHW_IOS_KOK="$KOK/yok-boyle-ios" npx dotenv -e .env.test -- node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js "$NOBET" 2>&1)
kod=$?
sonuc="YESIL"; [ $kod -ne 0 ] && sonuc="KIRMIZI"
hukum="TUTTU"; [ "$sonuc" != "KIRMIZI" ] && hukum="!!! KACIRDI !!!"
printf '%-8s %-46s bekle=%-8s sonuc=%-8s %s [ortam]\n        kural: %s\n' \
  "M29" "$(echo "$ham" | grep -oE 'Tests:.*' | head -1)" "KIRMIZI" "$sonuc" "$hukum" "verilen iOS koku yoksa atlanmaz" >> "$KARNE"

cp "$YEDEK" "$HEDEF"
echo "── KARNE ──"; cat "$KARNE"
echo "── geri yuklendi: $(cmp -s "$HEDEF" "$YEDEK" && echo TEMIZ || echo BOZUK)"
