-- V3 Signal Refactor Migration
-- Phase 1: Schema changes for execute gate, reactions, streak/XP, cycle snapshots, unified wallet

-- 1a. Signal model: new fields
ALTER TABLE "Signal" ADD COLUMN "warningLabel" TEXT;
ALTER TABLE "Signal" ADD COLUMN "reasoning" TEXT;
ALTER TABLE "Signal" ADD COLUMN "executeAllowed" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Signal" ADD COLUMN "executeRules" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Signal" ADD COLUMN "executeCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Signal" ADD COLUMN "reactionCount" INTEGER NOT NULL DEFAULT 0;

-- 1b. SignalCycle model: new fields + signal relation
ALTER TABLE "SignalCycle" ADD COLUMN "signalId" TEXT;
ALTER TABLE "SignalCycle" ADD COLUMN "reasoning" TEXT;
ALTER TABLE "SignalCycle" ADD COLUMN "totalReturnPercent" DECIMAL(36, 6);
ALTER TABLE "SignalCycle" ADD COLUMN "totalReturnUsd" DECIMAL(36, 6);
ALTER TABLE "SignalCycle" ADD COLUMN "durationDays" INTEGER;

ALTER TABLE "SignalCycle" ADD CONSTRAINT "SignalCycle_signalId_fkey"
  FOREIGN KEY ("signalId") REFERENCES "Signal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "SignalCycle_signalId_idx" ON "SignalCycle"("signalId");

-- 1c. Position model: signalLocked
ALTER TABLE "Position" ADD COLUMN "signalLocked" BOOLEAN NOT NULL DEFAULT false;

-- 1d. SignalReaction model
CREATE TABLE "SignalReaction" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "signalId" TEXT NOT NULL,
  "emoji" VARCHAR(8) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "SignalReaction_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SignalReaction_userId_signalId_key" ON "SignalReaction"("userId", "signalId");
CREATE INDEX "SignalReaction_signalId_idx" ON "SignalReaction"("signalId");

ALTER TABLE "SignalReaction" ADD CONSTRAINT "SignalReaction_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SignalReaction" ADD CONSTRAINT "SignalReaction_signalId_fkey"
  FOREIGN KEY ("signalId") REFERENCES "Signal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 1e. UserSignalProgress model
CREATE TABLE "UserSignalProgress" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "currentStreak" INTEGER NOT NULL DEFAULT 0,
  "longestStreak" INTEGER NOT NULL DEFAULT 0,
  "lastActiveDate" TIMESTAMP(3),
  "totalExecutions" INTEGER NOT NULL DEFAULT 0,
  "signalLevel" INTEGER NOT NULL DEFAULT 1,
  "signalXp" INTEGER NOT NULL DEFAULT 0,
  "paidTier" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "UserSignalProgress_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserSignalProgress_userId_key" ON "UserSignalProgress"("userId");
CREATE INDEX "UserSignalProgress_currentStreak_idx" ON "UserSignalProgress"("currentStreak");
CREATE INDEX "UserSignalProgress_longestStreak_idx" ON "UserSignalProgress"("longestStreak");

ALTER TABLE "UserSignalProgress" ADD CONSTRAINT "UserSignalProgress_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 1f. SignalCycleSnapshot model
CREATE TABLE "SignalCycleSnapshot" (
  "id" TEXT NOT NULL,
  "cycleId" TEXT NOT NULL,
  "assets" JSONB NOT NULL,
  "executeRules" JSONB,
  "warningLabel" TEXT,
  "description" TEXT,
  "marketTrend" TEXT,
  "trendValue" DOUBLE PRECISION,
  "mtpiValue" DOUBLE PRECISION,
  "ltpiValue" DOUBLE PRECISION,
  "executeCountAtSnapshot" INTEGER NOT NULL DEFAULT 0,
  "reactionCountAtSnapshot" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "SignalCycleSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SignalCycleSnapshot_cycleId_idx" ON "SignalCycleSnapshot"("cycleId");

ALTER TABLE "SignalCycleSnapshot" ADD CONSTRAINT "SignalCycleSnapshot_cycleId_fkey"
  FOREIGN KEY ("cycleId") REFERENCES "SignalCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 1g. Wallet model: unified balance fields
ALTER TABLE "Wallet" ADD COLUMN "usdBalance" DECIMAL(36, 0) NOT NULL DEFAULT 3000;
ALTER TABLE "Wallet" ADD COLUMN "usdReserved" DECIMAL(36, 0) NOT NULL DEFAULT 0;

-- 1g. Wallet: change default strategyMode to SIGNAL_FOLLOW
ALTER TABLE "Wallet" ALTER COLUMN "strategyMode" SET DEFAULT 'SIGNAL_FOLLOW';

-- 1h. Enum: add SIGNAL to NotificationTopic
ALTER TYPE "NotificationTopic" ADD VALUE 'SIGNAL';

-- 1h. Enum: add SIGNAL_CLOSE to PositionCloseReason
ALTER TYPE "PositionCloseReason" ADD VALUE 'SIGNAL_CLOSE';

-- 1k. Data migration: copy MAIN pool balance to Wallet.usdBalance/usdReserved
UPDATE "Wallet" w SET
  "usdBalance" = COALESCE(
    (SELECT pb."usdBalance" FROM "WalletPoolBalance" pb WHERE pb."walletId" = w.id AND pb.pool = 'MAIN'), 3000),
  "usdReserved" = COALESCE(
    (SELECT pb."usdReserved" FROM "WalletPoolBalance" pb WHERE pb."walletId" = w.id AND pb.pool = 'MAIN'), 0);

-- 1k. Data migration: lock existing open signal positions
UPDATE "Position" SET "signalLocked" = true WHERE source = 'SIGNAL' AND status = 'OPEN';
