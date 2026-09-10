-- THE ROAD — streak merdiveni (F04 §5, 2026-09-10). İŞARET + KAYIT; para YOK.
-- (1) Kırılma gerçeği: sunucu kırılmayı SÖYLER (§3.2) — UserMissionProgress'e üç kolon.
-- (2) StreakMilestoneDef (seed'li, karanlık doğar) + UserStreakMilestone (ömürde bir kez).
-- CURRENCY KOLONU YOK: bu iki tabloda INTEGER/DECIMAL yalnız `day` (basamak günü) — para değil.

ALTER TABLE "UserMissionProgress"
  ADD COLUMN "lastBrokenAt" TIMESTAMP(3),
  ADD COLUMN "lastBrokenFrom" INTEGER,
  ADD COLUMN "brokenNoticeSeenAt" TIMESTAMP(3);

CREATE TABLE "StreakMilestoneDef" (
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

CREATE UNIQUE INDEX "StreakMilestoneDef_day_key" ON "StreakMilestoneDef"("day");
CREATE UNIQUE INDEX "StreakMilestoneDef_code_key" ON "StreakMilestoneDef"("code");

CREATE TABLE "UserStreakMilestone" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "retro" BOOLEAN NOT NULL DEFAULT false,
    "sealedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mutationId" TEXT,
    "ceremonyShownAt" TIMESTAMP(3),

    CONSTRAINT "UserStreakMilestone_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserStreakMilestone_userId_day_key" ON "UserStreakMilestone"("userId", "day");
CREATE INDEX "UserStreakMilestone_userId_ceremonyShownAt_idx" ON "UserStreakMilestone"("userId", "ceremonyShownAt");

ALTER TABLE "UserStreakMilestone" ADD CONSTRAINT "UserStreakMilestone_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserStreakMilestone" ADD CONSTRAINT "UserStreakMilestone_day_fkey"
  FOREIGN KEY ("day") REFERENCES "StreakMilestoneDef"("day") ON DELETE RESTRICT ON UPDATE CASCADE;
