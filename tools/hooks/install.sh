#!/usr/bin/env bash
#
# KANCA KURUCU (sunucu) — versiyonlu `tools/hooks/*`ı `.git/hooks`a bağlar.
# (2026-08-22, envanter PK-surec-17 turunda doğdu)
#
# ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
# `.git/hooks` VERSİYONLANMAZ. Kancayı oraya doğrudan yazmak, onu bir sonraki
# clone'da sessizce KAYBETMEK demektir: depo yine korumasız doğar ve kimse
# eksikliği fark etmez. Bu yüzden gerçek kanca `tools/hooks/pre-push`te,
# git'in içinde durur; `.git/hooks/pre-push` yalnızca ona bir SYMLINK olur.
#
# ═══ BU DEPODA ÖZEL BİR TUZAK VARDI ══════════════════════════════════════════
# Bu depoda `core.hooksPath` AÇIKÇA set edilmiş — ve MUTLAK yol olarak:
#   /Users/.../CryptoHighwayServer/.git/hooks
# Ayarı ham string olarak okuyup ".git/hooks" ile karşılaştıran bir kurucu,
# aslında hedefin ta kendisi olan bu yolu "başka bir dizin" sanıp haksız yere
# DURURDU. O yüzden ayar değil, git'in KENDİ çözümü sorulur
# (`git rev-parse --git-path hooks`) ve iki yol normalize edilip
# karşılaştırılır. Mevcut ayar EZİLMEZ; yalnızca deponun kendi kanca dizinini
# gösterdiği DOĞRULANIR.
#
# ═══ NEDEN SESSİZCE EZMİYOR ══════════════════════════════════════════════════
# `core.hooksPath` başka bir yere bakıyorsa orayı başka bir araç yönetiyor
# olabilir (husky vb.). Kurucu böyle bir durumda kurulum YAPMAZ, DURUR ve
# söyler. `.git/hooks/pre-push` symlink DEĞİL de elle yazılmış gerçek bir
# dosyaysa, o dosya da ezilmez.
#
# Kullanım:  bash tools/hooks/install.sh
# Çıkış   :  kurulduysa (ya da zaten kuruluysa) 0; durduysa 1.

set -uo pipefail

KOK="$(git rev-parse --show-toplevel 2>/dev/null)"
if [ -z "$KOK" ] || [ ! -d "$KOK" ]; then
  echo "🔴 DURDU: burası bir git çalışma ağacı değil."
  exit 1
fi
cd "$KOK" || exit 1

KAYNAK="$KOK/tools/hooks/pre-push"

# ── 🔴 VAKUM: kaynak yoksa `ln -s` SARKAN bir link kurar ve ÇIKIŞ 0 verir.
# "Kuruldu" der, hiçbir şey koşmaz — başarısızlık başarıyla aynı şekle
# sahip olurdu ([[feedback-vakum-basari]]). Önce kaynağın varlığı sınanır.
if [ ! -f "$KAYNAK" ]; then
  echo "🔴 DURDU: $KAYNAK YOK — bağlanacak bir kanca olmadan link kurulmaz."
  exit 1
fi

# ── git'in GERÇEKTE bakacağı dizin (yukarıdaki tuzak notuna bak).
HEDEF_DIZIN="$(git rev-parse --git-path hooks 2>/dev/null)"
VARSAYILAN_DIZIN="$(git rev-parse --git-common-dir 2>/dev/null)/hooks"

norm() { ( cd "$1" 2>/dev/null && pwd -P ); }
H_GERCEK="$(norm "$HEDEF_DIZIN")"
H_VARSAYILAN="$(norm "$VARSAYILAN_DIZIN")"

if [ -z "$H_GERCEK" ] || [ -z "$H_VARSAYILAN" ]; then
  echo "🔴 DURDU: kanca dizini çözülemedi (git-path='$HEDEF_DIZIN')."
  exit 1
fi

if [ "$H_GERCEK" != "$H_VARSAYILAN" ]; then
  echo "🔴 DURDU: core.hooksPath deponun kendi kanca dizinini GÖSTERMİYOR."
  echo "   git'in baktığı : $H_GERCEK"
  echo "   deponun kendisi: $H_VARSAYILAN"
  echo "   Orayı başka bir araç yönetiyor olabilir; sessizce ezilmez."
  echo "   Bilerek buraya almak istiyorsan: git config --unset core.hooksPath"
  exit 1
fi

HEDEF="$H_GERCEK/pre-push"

# ── Elle yazılmış gerçek bir kanca varsa ezme — o birinin emeği.
if [ -e "$HEDEF" ] && [ ! -L "$HEDEF" ]; then
  echo "🔴 DURDU: $HEDEF var ama symlink DEĞİL (elle yazılmış kanca)."
  echo "   Ezilmedi. İçeriğini taşıyıp dosyayı sildikten sonra tekrar koş."
  exit 1
fi

# ── Bağlantı GÖRELİ kurulur: depo taşınır/yeniden adlandırılırsa link
# kırılmaz. Göreli yol yalnız kanca dizini deponun `.git/hooks`u OLDUĞUNDA
# doğrudur; başka her durumda mutlak yola düşülür (yanlış link kurmaktansa
# taşınmaya dayanıksız link kurmak yeğdir).
if [ "$H_GERCEK" = "$(norm "$KOK/.git/hooks")" ]; then
  BAG="../../tools/hooks/pre-push"
else
  BAG="$KAYNAK"
fi

chmod +x "$KAYNAK"
# `-f` üzerine yazar, `-n` var olan symlink'i DİZİN gibi izlemez:
# ikisi birlikte kurucuyu idempotent yapar (ikinci koşu = tek symlink, çıkış 0).
ln -sfn "$BAG" "$HEDEF"

# ── 🔴 KURULUM DOĞRULAMASI — `ln`in çıkış 0'ı KANIT DEĞİLDİR.
# Sarkan bir symlink de çıkış 0'dır. Üç şey ayrı ayrı sorulur:
#   1) symlink mi,  2) çözülüyor + çalıştırılabilir mi,  3) BİZİM dosyaya mı.
if [ ! -L "$HEDEF" ]; then
  echo "🔴 VAKUM: $HEDEF symlink olarak kurulamadı."
  exit 1
fi
if [ ! -x "$HEDEF" ]; then
  echo "🔴 VAKUM: $HEDEF çözülmüyor ya da çalıştırılabilir değil (sarkan link?)."
  exit 1
fi
# `cmp` symlink'i izler; içerik kimliği, yol tahminine göre daha sağlam bir
# "doğru dosyaya bağlandı" kanıtıdır (realpath'e de ihtiyaç duymaz).
if ! cmp -s "$HEDEF" "$KAYNAK"; then
  echo "🔴 VAKUM: $HEDEF bizim versiyonlu kancamıza işaret ETMİYOR."
  exit 1
fi

# ── Kapının kendi ölçüsü: bu depoda bugüne dek sample DIŞINDA hiç kanca yoktu.
KANCALAR="$(ls "$H_GERCEK" | grep -v '\.sample$')"
if ! printf '%s\n' "$KANCALAR" | grep -qx 'pre-push'; then
  echo "🔴 VAKUM: kurulum sonrası listede 'pre-push' görünmüyor."
  exit 1
fi

echo "✅ KANCA KURULDU: $HEDEF → $BAG"
echo "   sample dışı kancalar: $(printf '%s' "$KANCALAR" | tr '\n' ' ')"
echo "   Bundan sonra her 'git push' önce 'check:types' koşar."
exit 0
