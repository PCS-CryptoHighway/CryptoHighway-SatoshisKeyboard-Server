-- M4 · S5-a′ (sk-lfk-bag, 2026-10-02) — YALNIZ EKLEME, idempotent.
-- LFK eşyası: seri no (No. 1001…) · sezon · reforge sayısı. Seri, göçten
-- önce doğan satırlara YAZILMAZ (null kalır; uydurulmaz, veri yazımı yok).
-- LSA odak seansı: donmuş kaldıraç + alınan batarya + klavye kimliği. Eski
-- seanslar Standard +0 ile oynandı: 1,0 / 1 gold varsayılanı onların gerçeği.
-- Demirci (`+` · reforge) M2 zarıyla: iki atış amacı + adalet kaydı tablosu.
ALTER TYPE "SkRollPurpose" ADD VALUE IF NOT EXISTS 'LFK_PLUS';
ALTER TYPE "SkRollPurpose" ADD VALUE IF NOT EXISTS 'LFK_REFORGE';

DO $$ BEGIN
  CREATE TYPE "SkLfkForgeAction" AS ENUM ('PLUS', 'REFORGE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "SkLfkItem" ADD COLUMN IF NOT EXISTS "serial" INTEGER;
ALTER TABLE "SkLfkItem" ADD COLUMN IF NOT EXISTS "season" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "SkLfkItem" ADD COLUMN IF NOT EXISTS "reforges" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS "SkLfkItem_userId_serial_key" ON "SkLfkItem"("userId", "serial");

ALTER TABLE "SkFocusSession" ADD COLUMN IF NOT EXISTS "leverage" DECIMAL(7,1) NOT NULL DEFAULT 1.0;
ALTER TABLE "SkFocusSession" ADD COLUMN IF NOT EXISTS "batteryGold" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "SkFocusSession" ADD COLUMN IF NOT EXISTS "keyboardId" TEXT;

CREATE TABLE IF NOT EXISTS "SkLfkForgeLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "action" "SkLfkForgeAction" NOT NULL,
    "costGold" INTEGER NOT NULL,
    "chanceBps" INTEGER,
    "success" BOOLEAN NOT NULL,
    "beforeJson" JSONB NOT NULL,
    "afterJson" JSONB NOT NULL,
    "rollIds" TEXT[],
    "resultJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SkLfkForgeLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SkLfkForgeLog_userId_attemptId_key" ON "SkLfkForgeLog"("userId", "attemptId");
CREATE INDEX IF NOT EXISTS "SkLfkForgeLog_itemId_createdAt_idx" ON "SkLfkForgeLog"("itemId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "SkLfkForgeLog" ADD CONSTRAINT "SkLfkForgeLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "SkLfkForgeLog" ADD CONSTRAINT "SkLfkForgeLog_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SkLfkItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
