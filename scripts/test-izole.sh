#!/usr/bin/env bash
#
# İZOLE TEST KOŞUSU — süreç başına ayrı veritabanı, DİSKE SIR YAZMADAN.
#
# ═══ NEDEN VAR (2026-09-10) ══════════════════════════════════════════════════
# Dört paralel ajan hattı tek bir yerel test DB'sini (`chw-test-tmp`) paylaştı
# ve birbirinin `beforeAll` tohumunu imha etti: 40 kırmızı testin 29'u ÜRÜN
# KUSURU DEĞİLDİ, ortam kusuruydu (izole DB'de 7/7 ve 22/22 yeşil, üç koşum).
# `scripts/test-gate.sh` bunu biliyor ama cevabı "bekle" (başka jest varsa
# durur) — izole ETMİYOR.
#
# Ajanlar bunu KENDİ BAŞLARINA çözdü: `.env.test`'i /tmp'ye kopyalayıp
# DATABASE_URL'i değiştirdiler. Yedi kopya, beşi herkese okunur, içinde
# gerçek FIREBASE_API_KEY. Anayasa: *"Secret DEĞERİ hiçbir yere yazılmaz."*
# Yani izolasyon ihtiyacı bir sır sızıntısı ÜRETTİ. Bu betik ikisini birden
# kapatır: izole DB verir, diske hiçbir şey yazmaz.
#
# ═══ MEKANİZMA ═══════════════════════════════════════════════════════════════
# `dotenv-cli` önceden set edilmiş bir değişkeni EZMEZ (ölçüldü:
# `DATABASE_URL=x npx dotenv -e .env.test -- node -e '…'` → x korunur).
# Dolayısıyla DATABASE_URL süreç ortamına verilir, `.env.test` geri kalanı
# yükler, DOSYA KOPYALANMAZ. `sir_kopyasi_guard` (iOS) /tmp'yi tarar.
#
# ═══ YIKICI KOMUT YOK (X42 · 2026-11-07 · CLAUDE.md 5b) ═══════════════════════
# Eskiden kutu `prisma migrate reset --force` ile kuruluyordu ve betik Prisma'nın
# yapay zekâ onay kapısını KENDİ yazdığı rıza dizesiyle geçiyordu. 5b (Reader
# 11-06): hiçbir oturum o kapıyı kendi dizesiyle geçmez. Kutu her koşuda YENİ
# ve BOŞ olduğundan sıfırlanacak bir şey yoktur: `createdb` + `prisma migrate
# deploy` (yıkıcı değil, onay kapısı yok). Kutu zaten varsa betik sıfırlamaz,
# açık hatayla durur — reset Reader onayı ister. Yine yalnız `chw-test-` önekli
# ad ve localhost; başka her şey `exit 1`. Nöbet: tests/ops/prisma-onay-kapisi.test.ts.
#
# Kullanım:
#   bash scripts/test-izole.sh tests/store/store.item.bid.test.ts
#   bash scripts/test-izole.sh tests/marketplace --runInBand
#   TUT=1 bash scripts/test-izole.sh …      # DB'yi koşu sonunda düşürme (teşhis)
set -euo pipefail
cd "$(dirname "$0")/.."

if [ $# -lt 1 ]; then
  echo "kullanım: bash scripts/test-izole.sh <jest yolu/argümanları>" >&2
  exit 2
fi
if [ ! -f .env.test ]; then
  echo "🔴 .env.test yok — izole koşu kurulamaz." >&2
  exit 1
fi

# ── Taban URL'yi OKU, adını değiştir, DEĞERİ BASMA ──────────────────────────
TABAN_URL=$(grep -E '^DATABASE_URL=' .env.test | head -1 | sed -E 's/^DATABASE_URL="?([^"]*)"?$/\1/')
if [ -z "$TABAN_URL" ]; then
  echo "🔴 .env.test içinde DATABASE_URL yok." >&2
  exit 1
fi
# `_test` soneki: test DB kilidi (tests/utils/test-db-kilidi.ts) yalnız *_test kabul eder.
DB_ADI="chw-test-izole-$$_test"
# yol kısmındaki son bileşeni (db adı) değiştir; sorgu dizesi korunur
IZOLE_URL=$(printf '%s' "$TABAN_URL" | sed -E "s#/[A-Za-z0-9_-]+(\?|\$)#/${DB_ADI}\1#")

# ── YIKICI KAPI: yalnız chw-test- önekine izin ───────────────────────────────
case "$IZOLE_URL" in
  */chw-test-*) ;;
  *) echo "🔴 İZOLE URL 'chw-test-' öneki taşımıyor — kutu kurulmadı." >&2; exit 1 ;;
esac
case "$IZOLE_URL" in
  *localhost*|*127.0.0.1*) ;;
  *) echo "🔴 İZOLE URL yerel değil — bu betik yalnız localhost'a koşar." >&2; exit 1 ;;
esac

echo "== İZOLE TEST · db=${DB_ADI} · pid=$$ (URL basılmadı)"

# ── PG komutu (createdb/dropdb): bağlantı bilgisi URL'den SÜREÇ İÇİNDE ───────
# Homebrew Postgres `createdb`/`dropdb` taşır; Prisma `pg` taşımaz. Değerler
# PG* ortam değişkenlerine aktarılır — diske de ekrana da çıkmaz.
pg_kutu() {
  DATABASE_URL="$IZOLE_URL" node -e '
    const [komut] = process.argv.slice(1);
    const u = new URL(process.env.DATABASE_URL);
    const db = u.pathname.replace(/^\//, "");
    if (!db.startsWith("chw-test-")) { console.error("   reddedildi:", db); process.exit(1); }
    const env = { ...process.env, PGHOST: u.hostname, PGPORT: u.port || "5432",
                  PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password) };
    const args = komut === "dropdb" ? ["--if-exists", db] : [db];
    try {
      require("child_process").execFileSync(komut, args, { env, stdio: ["ignore", "ignore", "pipe"] });
    } catch (e) {
      console.error("   " + komut + " hatası:", String(e.stderr || e.message).trim().split("\n")[0]);
      process.exit(1);
    }
  ' "$1"
}

# ── Kutuyu kur: YENİ boş DB + migrate deploy (reset YOK, rıza dizesi YOK) ────
pg_kutu createdb \
  || { echo "🔴 izole kutu kurulamadı: createdb düştü (${DB_ADI} zaten varsa sıfırlanmaz — reset Reader onayı ister, CLAUDE.md 5b)" >&2; exit 1; }
DATABASE_URL="$IZOLE_URL" \
  npx dotenv -e .env.test -- npx prisma migrate deploy > /tmp/test-izole-$$.migrate.log 2>&1 \
  || { echo "🔴 izole kutu kurulamadı: migrate deploy düştü — /tmp/test-izole-$$.migrate.log"; pg_kutu dropdb || true; exit 1; }

# ── Testi koş ────────────────────────────────────────────────────────────────
set +e
DATABASE_URL="$IZOLE_URL" \
  npx dotenv -e .env.test -- node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js "$@"
RC=$?
set -e

# ── DB'yi DÜŞÜR (TUT=1 değilse) ──────────────────────────────────────────────
if [ "${TUT:-0}" != "1" ]; then
  # 🔴 İLK SÜRÜM `require("pg")` kullanıyordu ve pg kurulu değildi — düşürme
  # sessizce düşüyor, izole DB YETİM kalıyordu (chw-test-izole-24185). `pg_kutu`
  # Homebrew `dropdb`u çağırır.
  if pg_kutu dropdb; then echo "   db düşürüldü: ${DB_ADI}"; else echo "   ⚠ db düşürülemedi — elle: dropdb \"${DB_ADI}\""; fi
else
  echo "   TUT=1 — db bırakıldı: ${DB_ADI}"
fi
rm -f "/tmp/test-izole-$$.migrate.log"
exit $RC
