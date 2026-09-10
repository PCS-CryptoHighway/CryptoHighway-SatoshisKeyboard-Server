-- THE ROAD — streak merdiveni (F04 §5, 2026-09-10). İŞARET + KAYIT; para YOK.
-- (1) Kırılma gerçeği: sunucu kırılmayı SÖYLER (§3.2) — UserMissionProgress'e üç kolon.
-- (2) StreakMilestoneDef (seed'li, karanlık doğar) + UserStreakMilestone (ömürde bir kez).
-- CURRENCY KOLONU YOK: bu iki tabloda INTEGER/DECIMAL yalnız `day` (basamak günü) — para değil.
-- IF NOT EXISTS (M-2 sözleşmesi, 2026-09-11): tablolar/kolonlar taze zincirde
-- 0_baseline'dan doğar; bu göç MEVCUT veritabanları içindir, orada no-op olur.

ALTER TABLE "UserMissionProgress"
  ADD COLUMN IF NOT EXISTS "lastBrokenAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastBrokenFrom" INTEGER,
  ADD COLUMN IF NOT EXISTS "brokenNoticeSeenAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "StreakMilestoneDef" (
    "id" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "markAsset" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleTr" TEXT NOT NULL,
    "rewardClass" TEXT NOT NULL DEFAULT 'MARK',
    "regaliaCode" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StreakMilestoneDef_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StreakMilestoneDef_day_key" ON "StreakMilestoneDef"("day");
CREATE UNIQUE INDEX IF NOT EXISTS "StreakMilestoneDef_code_key" ON "StreakMilestoneDef"("code");

CREATE TABLE IF NOT EXISTS "UserStreakMilestone" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "retro" BOOLEAN NOT NULL DEFAULT false,
    "sealedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mutationId" TEXT,
    "ceremonyShownAt" TIMESTAMP(3),

    CONSTRAINT "UserStreakMilestone_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserStreakMilestone_userId_day_key" ON "UserStreakMilestone"("userId", "day");
CREATE INDEX IF NOT EXISTS "UserStreakMilestone_userId_ceremonyShownAt_idx" ON "UserStreakMilestone"("userId", "ceremonyShownAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserStreakMilestone_userId_fkey') THEN
    ALTER TABLE "UserStreakMilestone" ADD CONSTRAINT "UserStreakMilestone_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserStreakMilestone_day_fkey') THEN
    ALTER TABLE "UserStreakMilestone" ADD CONSTRAINT "UserStreakMilestone_day_fkey"
      FOREIGN KEY ("day") REFERENCES "StreakMilestoneDef"("day") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
