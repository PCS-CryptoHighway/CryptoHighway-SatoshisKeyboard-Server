-- FAZ-4 Live Events (LiveOps) — additive; elle yazıldı (shadow-db bozuk).
-- Idempotent: IF NOT EXISTS + FK duplicate-object guard.

CREATE TABLE IF NOT EXISTS "LiveEvent" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "theme" TEXT,
  "type" TEXT NOT NULL,
  "scoreMetric" TEXT,
  "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
  "active" BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "rewardConfigJson" JSONB,
  "goalTarget" INTEGER,
  "settledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LiveEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LiveEvent_code_key" ON "LiveEvent"("code");
CREATE INDEX IF NOT EXISTS "LiveEvent_status_active_idx" ON "LiveEvent"("status", "active");
CREATE INDEX IF NOT EXISTS "LiveEvent_startsAt_idx" ON "LiveEvent"("startsAt");

CREATE TABLE IF NOT EXISTS "UserLiveEventEntry" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "score" INTEGER NOT NULL DEFAULT 0,
  "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "settledRank" INTEGER,
  "mutationId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserLiveEventEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserLiveEventEntry_userId_eventId_key" ON "UserLiveEventEntry"("userId", "eventId");
CREATE INDEX IF NOT EXISTS "UserLiveEventEntry_eventId_score_idx" ON "UserLiveEventEntry"("eventId", "score");

DO $$ BEGIN
  ALTER TABLE "UserLiveEventEntry"
    ADD CONSTRAINT "UserLiveEventEntry_eventId_fkey"
    FOREIGN KEY ("eventId") REFERENCES "LiveEvent"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
