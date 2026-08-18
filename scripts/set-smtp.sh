#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# POSTA YOLUNU MARKALI KUTUYA TAŞI — tek komut, şifre EKRANA DÜŞMEZ
# ═══════════════════════════════════════════════════════════════════════════
#
#   ssh -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app \
#     'bash /home/ubuntu/CryptoHighwayServer/scripts/set-smtp.sh'
#
# ── NEDEN VAR ──────────────────────────────────────────────────────────────
# 2026-08-19: Gmail SMTP kimliği geçersizleşti (`535-5.7.8 BadCredentials`,
# EAUTH). Hata GİRİŞ seviyesinde → transporter'ı kullanan HER yol öldü, ve
# onu `auth.controller` da kullanıyor: OYUNA KAYDOLMAK İSTEYEN HİÇ KİMSE
# DOĞRULAMA KODUNU ALAMIYORDU. Kusur ancak form elle denenince göründü
# (kapı sonradan eklendi: /health → mail.code).
#
# Onarım dört değeri değiştirir; ÜÇÜ sır değildir ve bu script onları
# kendisi yazar. Yalnız SMTP_PASS insan elinden gelir — ve GİZLİ okunur:
# ekrana basılmaz, `history`ye girmez, argüman olarak geçmez, log'a düşmez.
#
# ── NİYE TEK KOMUT ─────────────────────────────────────────────────────────
# Dört ayrı elle düzenleme = dört ayrı yarım-durum ihtimali. Burada işlem
# atomik: yedek al → yaz → yeniden başlat → DOĞRULA → başarısızsa GERİ AL.
# Deponun yasası: iddiasını doğrulamayan kapı yoktur — bu script kendi
# sonucunu /health'e sorarak kanıtlar, "yaptım" demez.
set -euo pipefail

DIZIN="/home/ubuntu/CryptoHighwayServer"
ENV="$DIZIN/.env"
DAMGA="$(date +%Y%m%d-%H%M%S)"
YEDEK="$ENV.bak-$DAMGA"

YENI_HOST="smtpout.secureserver.net"
YENI_USER="support@cryptohighway.app"
YENI_FROM="CryptoHighway <support@cryptohighway.app>"

[ -f "$ENV" ] || { echo "🔴 .env bulunamadı: $ENV"; exit 1; }

echo "═══ POSTA YOLU ONARIMI ═══"
echo "  SMTP_HOST → $YENI_HOST"
echo "  SMTP_USER → $YENI_USER"
echo "  MAIL_FROM → $YENI_FROM"
echo "  SMTP_PASS → (birazdan gizli olarak sorulacak)"
echo

# ── TERMİNAL KAPISI ────────────────────────────────────────────────────────
# `read -s` (gizli giriş) TTY ister. `ssh host 'bash script'` TTY AYIRMAZ →
# istem hiç görünmez ve şifre BOŞ okunur. O durumda script "şifre boş" der ve
# gerçek sebep ("-t eksik") saklı kalırdı — yani hata mesajı YANLIŞ YERİ
# gösterirdi. Kapı sebebi ADIYLA söyler.
if [ ! -t 0 ]; then
  echo "🔴 TERMİNAL YOK — şifre gizli olarak okunamaz."
  echo
  echo "   Komutu '-t' ile koş:"
  echo "     ssh -t -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app \\"
  echo "       'bash /home/ubuntu/CryptoHighwayServer/scripts/set-smtp.sh'"
  echo
  echo "   Hiçbir şey değiştirilmedi."
  exit 1
fi

# ── ŞİFRE: GİZLİ OKUMA ─────────────────────────────────────────────────────
# `-s` yankılamaz. Değişken hiçbir yerde echo edilmez; yalnız uzunluğu
# doğrulanır ki "yanlışlıkla boş girdim" sessizce geçmesin.
read -rsp "support@cryptohighway.app şifresi: " SIFRE
echo
if [ -z "${SIFRE:-}" ]; then
  echo "🔴 Şifre boş — hiçbir şey değiştirilmedi."
  exit 1
fi
echo "  ✓ şifre alındı (${#SIFRE} karakter — değer BASILMADI)"

cp "$ENV" "$YEDEK"
echo "  ✓ yedek: $YEDEK"

# ── ANAHTAR YAZICI ─────────────────────────────────────────────────────────
# Varsa DEĞİŞTİRİR, yoksa EKLER. Değer `sed`e değil python'a verilir:
# şifrede `/`, `&`, `\` gibi sed'in özel karakterleri olabilir ve sed ile
# yazmak onları sessizce bozardı (bu sınıf bir kez canlıda ısırdı).
#
# 🔴 TIRNAK — İLK YAZIMDA UNUTULDU VE CANLIDA ISIRDI (2026-08-19):
# `MAIL_FROM=CryptoHighway <support@…>` TIRNAKSIZ yazıldı. Uygulama çalıştı
# (Node'un dotenv'i farklı ayrıştırır) ama `.env`i **source eden her araç**
# kırıldı: `<` kabukta yönlendirme operatörüdür. Kusur ancak kendi teşhis
# script'im patlayınca göründü — yani bir düzeltme, BAŞKA bir aleti sessizce
# bozdu. Eski değer zaten tırnaklıydı; regresyonu ben ürettim.
#
# TEK TIRNAK kullanılır, ÇİFT DEĞİL: çift tırnakta `$` GENİŞLER ve şifrede
# `$` varsa değer sessizce bozulurdu — teşhisi çok daha zor bir kusur
# ("şifre yanlış" gibi görünür). İçerideki tek tırnak `'\''` ile kaçırılır.
yaz() {
  KEY="$1" VAL="$2" F="$ENV" python3 - <<'PY'
import io, os, re
k, v, f = os.environ['KEY'], os.environ['VAL'], os.environ['F']
s = io.open(f, encoding='utf-8').read()
# Değer TEK TIRNAK içinde yazılır (yukarıdaki gerekçe).
tirnakli = "'" + v.replace("'", "'\\''") + "'"
satir = f'{k}={tirnakli}'
if re.search(rf'^{re.escape(k)}=', s, re.M):
    s = re.sub(rf'^{re.escape(k)}=.*$', lambda _: satir, s, count=1, flags=re.M)
else:
    if not s.endswith('\n'): s += '\n'
    s += satir + '\n'
io.open(f, 'w', encoding='utf-8').write(s)
PY
}

yaz SMTP_HOST "$YENI_HOST"
yaz SMTP_USER "$YENI_USER"
yaz MAIL_FROM "$YENI_FROM"
yaz SMTP_PASS "$SIFRE"
unset SIFRE
echo "  ✓ .env güncellendi (dört anahtar)"

echo
echo "═══ YENİDEN BAŞLATILIYOR ═══"
cd "$DIZIN"
pm2 restart all --update-env >/dev/null 2>&1 || pm2 restart 1 --update-env >/dev/null 2>&1
sleep 6

# ── DOĞRULAMA ──────────────────────────────────────────────────────────────
# Posta nöbeti TTL'li ve ASENKRON tazeleniyor: ilk çağrı tazelemeyi TETİKLER,
# ikinci çağrı sonucu OKUR. Tek çağrıya bakmak "unknown" görüp yanlış hüküm
# vermek olurdu.
echo "═══ DOĞRULAMA (nöbete soruluyor) ═══"
curl -s http://localhost:3000/health >/dev/null 2>&1 || true
sleep 6
SONUC="$(curl -s http://localhost:3000/health 2>/dev/null || echo '{}')"
DURUM="$(printf '%s' "$SONUC" | python3 -c "import json,sys; print((json.load(sys.stdin).get('mail') or {}).get('status','?'))" 2>/dev/null || echo '?')"
KOD="$(printf '%s' "$SONUC" | python3 -c "import json,sys; print((json.load(sys.stdin).get('mail') or {}).get('code',''))" 2>/dev/null || echo '')"

echo "  mail.status = $DURUM ${KOD:+(code: $KOD)}"
if [ "$DURUM" = "ok" ]; then
  echo
  echo "✅ POSTA YOLU AÇILDI — kayıt doğrulama kodları yeniden gidiyor."
  echo "   Yedek duruyor: $YEDEK"
  exit 0
fi

echo
echo "🔴 DOĞRULANAMADI — ESKİ HÂLE GERİ ALINIYOR (yarım durum bırakılmaz)."
cp "$YEDEK" "$ENV"
pm2 restart all --update-env >/dev/null 2>&1 || pm2 restart 1 --update-env >/dev/null 2>&1
echo "   .env geri kondu. Muhtemel sebepler:"
echo "     · şifre yanlış / posta kutusu henüz aktifleşmedi (birkaç dk sürebilir)"
echo "     · GoDaddy paneli farklı bir SMTP host veriyor olabilir —"
echo "       posta kutusu ekranındaki 'SMTP ayarları' OTORİTEDİR"
echo "   Şifreyi değiştirdiysen yenisiyle tekrar koş."
exit 1
