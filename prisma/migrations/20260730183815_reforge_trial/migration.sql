-- REFORGE TRIAL — geçici yüksek-tier "tat" hakkı (MLBB trial DNA'sı).
-- ITEM VERMEZ; etki iki karar noktasında override (deployment + refinement).
-- Additive; idempotent. FeatureFlag'e DOKUNULMAZ (REFORGE_TRIAL_ENABLED
-- runtime seed'i feature-flag.service PHASE_FLAG_SEED üzerinden, kapalı doğar).
CREATE TABLE IF NOT EXISTS "UserTrialGrant" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "tierLevel" INTEGER NOT NULL,
  "usesTotal" INTEGER NOT NULL,
  "usesRemaining" INTEGER NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endsAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "mutationId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserTrialGrant_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserTrialGrant_userId_kind_key" ON "UserTrialGrant"("userId", "kind");
CREATE INDEX IF NOT EXISTS "UserTrialGrant_userId_completedAt_idx" ON "UserTrialGrant"("userId", "completedAt");
