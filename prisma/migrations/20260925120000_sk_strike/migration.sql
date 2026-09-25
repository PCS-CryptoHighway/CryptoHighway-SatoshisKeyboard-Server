-- SK (2.0) · M1-C · uyanışın ilk strike'ı (2026-09-25)
--
-- 🔒 YALNIZ EKLEME: bir enum + bir yeni tablo + indeksler. Mevcut hiçbir
--   tabloya kolon eklenmez, hiçbir satır değişmez. Uçlar kapalı doğan
--   `SK_ONBOARDING_ENABLED` arkasındadır.
--
-- ⚠ TEK AÇIK STRIKE: kısmi tekil indeks `SkStrike_one_open_per_user`
--   (Prisma şemasında ifade edilemez; yarışı veritabanı keser, uygulama
--   kodu değil).
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).

DO $$ BEGIN
    CREATE TYPE "SkStrikeDurum" AS ENUM ('OPEN', 'SETTLED', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkStrike" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "marketId" TEXT NOT NULL,
    "status" "SkStrikeDurum" NOT NULL DEFAULT 'OPEN',
    "position" JSONB NOT NULL,
    "entryPrice" DOUBLE PRECISION NOT NULL,
    "markAtOpen" DOUBLE PRECISION NOT NULL,
    "margin" DOUBLE PRECISION NOT NULL,
    "leverage" DOUBLE PRECISION NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "closeReason" TEXT,
    "exitPrice" DOUBLE PRECISION,
    "pnlNet" DOUBLE PRECISION,
    "pnlPct" DOUBLE PRECISION,
    "won" BOOLEAN,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkStrike_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SkStrike_userId_openedAt_idx" ON "SkStrike"("userId", "openedAt");
CREATE INDEX IF NOT EXISTS "SkStrike_status_closedAt_idx" ON "SkStrike"("status", "closedAt");
CREATE UNIQUE INDEX IF NOT EXISTS "SkStrike_one_open_per_user" ON "SkStrike"("userId") WHERE "status" = 'OPEN';

DO $$ BEGIN
    ALTER TABLE "SkStrike" ADD CONSTRAINT "SkStrike_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
