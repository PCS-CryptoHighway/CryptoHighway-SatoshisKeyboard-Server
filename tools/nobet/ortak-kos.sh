#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# MUTASYON KOŞUCULARININ ORTAK ALETİ — çıpa tekliği + koşamayan süit
#
# 🔴 NİYE DOĞDU (2026-09-12 ölçümü, KÖKEN MÜHRÜ M11):
#   Bir mutasyon "TUTTU" yerine YEŞİL döndü ve sebebi iki ayrı körlüktü:
#
#   ① ÇIPA BELİRSİZDİ. Çıpa `"  EARNED_SEASON:"` idi ve dosyada DÖRT kez
#      geçiyordu — çünkü 6 boşlukla girintili satırlar 2 boşlukluyu ALT DİZE
#      olarak içerir. `replace(..., 1)` ilk eşleşmeyi değiştirdi; yani mutasyon
#      NİYET EDİLEN yere değil, BAŞKA bir yere düştü. Kendi yasasını kırmadı,
#      çünkü o yasanın yanından bile geçmedi.
#
#   ② KOŞAMAYAN SÜİT "YEŞİL" SAYILDI. Yanlış yere düşen mutasyon bir nesnede
#      ÇİFT ANAHTAR üretti, TypeScript patladı ve jest `Tests: 0 total` bastı.
#      Karar cümlesi `grep -qE "Tests:.*failed"` olduğu için "failed yok ⇒
#      yeşil" dedi. Oysa hiçbir şey koşmamıştı.
#      Bu deponun adını koyduğu kusur: [[feedback_vakum_basari]] — *aracın
#      BAŞARISIZLIĞI, başarısıyla AYNI ŞEKLE sahip olamaz.* Ve yazılı yasa:
#      *"Derlenmeyen mutasyon kanıt DEĞİLDİR; `Tests: 0 total` bir başarı değil
#      bir KÖRLÜKTÜR."*
#
#   ⇒ Düzeltme YORUMLA değil MEKANİZMAYLA yapılır ([[feedback_hatirlamak_
#     mekanizma_degil]]): iki kural buraya taşındı ve koşucular ONU çağırır.
#
# KULLANIM
#   source "$(dirname "${BASH_SOURCE[0]}")/ortak-kos.sh"
#   nobet_yama <dosya> <eski> <yeni>     # 0 ya da ≥2 eşleşme ⇒ exit 3/4
#   nobet_hukum "<jest çıktısı>"         # RED | GREEN | DERLENMEDI
# ═══════════════════════════════════════════════════════════════════════════

# nobet_yama — birebir dize değişimi, ÇIPA TEKLİĞİ ŞART.
#   exit 3: çıpa yok (kaymış)   ·   exit 4: çıpa BİRDEN FAZLA (belirsiz)
nobet_yama() {
  python3 - "$1" "$2" "$3" <<'PY'
import sys, io
yol, eski, yeni = sys.argv[1], sys.argv[2], sys.argv[3]
s = io.open(yol, encoding='utf-8').read()
n = s.count(eski)
if n == 0:
    sys.stderr.write("CIPA YOK: %s\n" % eski[:70])
    sys.exit(3)
if n > 1:
    # Sessizce ilkini değiştirmek, mutasyonu NİYET EDİLMEYEN yere düşürür ve
    # karne "mutasyon uygulandı" der. Belirsiz çıpa kanıt üretemez.
    sys.stderr.write("CIPA BELIRSIZ (%d eslesme): %s\n" % (n, eski[:70]))
    sys.exit(4)
io.open(yol, 'w', encoding='utf-8').write(s.replace(eski, yeni, 1))
PY
}

# nobet_hukum — jest çıktısını ÜÇ hâle ayırır. "failed yok" YEŞİL DEMEK DEĞİL.
nobet_hukum() {
  local cikti="$1"
  if grep -q "Test suite failed to run" <<<"$cikti"; then echo "DERLENMEDI"; return; fi
  if ! grep -q "Tests:" <<<"$cikti"; then echo "DERLENMEDI"; return; fi
  # `Tests: 0 total` — hiçbir iddia koşmadı; bu bir başarı değil bir körlük.
  if grep -qE "Tests:[^0-9]*0 total" <<<"$cikti"; then echo "DERLENMEDI"; return; fi
  if grep -qE "Tests:.*failed" <<<"$cikti"; then echo "RED"; return; fi
  echo "GREEN"
}
