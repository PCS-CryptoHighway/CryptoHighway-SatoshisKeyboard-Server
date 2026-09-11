-- SEFER (THE OUTBOUND) — oynanmayan varlık sahadan ÇEKİLEREK getiri üretir.
-- Reader 2026-09-12'de şema göçünü AÇIKÇA onayladı ("onayliyorum").
--
-- 🔴 `acikAnahtar` bir kontrol değil YAPISAL KİLİTTİR: sefer açıkken değeri
--    `userItemId`, toplanınca NULL. UNIQUE indeks sayesinde aynı parça aynı
--    anda İKİ sefere çıkamaz. Postgres'te NULL'lar unique indekste birbirine
--    çarpmaz, yani kapanmış seferler sınırsızca birikir. Runtime kontrolü
--    unutulabilir; indeks unutulmaz.
--
-- Idempotent: IF NOT EXISTS ile yazıldı, tekrar koşumda no-op.

CREATE TABLE IF NOT EXISTS "Sefer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "saat" INTEGER NOT NULL,
    "baslangic" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "donus" TIMESTAMP(3) NOT NULL,
    "kalibrasyonBasamagi" INTEGER NOT NULL DEFAULT 0,
    "kirilim" JSONB NOT NULL,
    "acikAnahtar" TEXT,
    "claimedAt" TIMESTAMP(3),

    CONSTRAINT "Sefer_pkey" PRIMARY KEY ("id")
);

-- Yapısal tek-sefer kilidi.
CREATE UNIQUE INDEX IF NOT EXISTS "Sefer_acikAnahtar_key" ON "Sefer"("acikAnahtar");

CREATE INDEX IF NOT EXISTS "Sefer_userId_claimedAt_idx" ON "Sefer"("userId", "claimedAt");
CREATE INDEX IF NOT EXISTS "Sefer_userItemId_idx" ON "Sefer"("userItemId");

-- FK'lar: hesap ya da parça silinince sefer satırı da silinir — geride
-- sahipsiz bir sefer KALMAZ (fksiz-tablo-kapsami nöbetinin kuralı).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Sefer_userId_fkey'
    ) THEN
        ALTER TABLE "Sefer"
            ADD CONSTRAINT "Sefer_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Sefer_userItemId_fkey'
    ) THEN
        ALTER TABLE "Sefer"
            ADD CONSTRAINT "Sefer_userItemId_fkey"
            FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
