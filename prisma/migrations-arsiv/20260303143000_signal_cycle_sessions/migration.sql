CREATE TYPE "SignalCycleStatus" AS ENUM ('OPEN', 'CLOSED');
CREATE TYPE "UserSignalSessionStatus" AS ENUM ('OPEN', 'CLOSED');

CREATE TABLE "SignalCycle" (
    "id" TEXT NOT NULL,
    "signalHash" TEXT NOT NULL,
    "startSignalId" TEXT NOT NULL,
    "endSignalId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "status" "SignalCycleStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SignalCycle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SignalCycleAsset" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "officialEntryPrice" DECIMAL(36,6) NOT NULL,
    "officialExitPrice" DECIMAL(36,6),
    CONSTRAINT "SignalCycleAsset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserSignalSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "status" "UserSignalSessionStatus" NOT NULL DEFAULT 'OPEN',
    "playerEntryAt" TIMESTAMP(3) NOT NULL,
    "playerExitAt" TIMESTAMP(3),
    "officialEntryAt" TIMESTAMP(3) NOT NULL,
    "officialExitAt" TIMESTAMP(3),
    "contributionUsd" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "lastTargetAppliedUsd" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "realizedPnlUsd" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "officialPnlPercent" DECIMAL(36,6),
    "playerPnlPercent" DECIMAL(36,6),
    "deviatedAt" TIMESTAMP(3),
    "lastSeenSignalId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserSignalSession_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Position" ADD COLUMN "signalSessionId" TEXT;

CREATE INDEX "SignalCycle_status_startedAt_idx" ON "SignalCycle"("status", "startedAt");
CREATE UNIQUE INDEX "SignalCycleAsset_cycleId_symbol_key" ON "SignalCycleAsset"("cycleId", "symbol");
CREATE UNIQUE INDEX "UserSignalSession_userId_cycleId_key" ON "UserSignalSession"("userId", "cycleId");
CREATE INDEX "UserSignalSession_userId_status_playerEntryAt_idx" ON "UserSignalSession"("userId", "status", "playerEntryAt");
CREATE INDEX "Position_signalSessionId_idx" ON "Position"("signalSessionId");

ALTER TABLE "SignalCycleAsset" ADD CONSTRAINT "SignalCycleAsset_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "SignalCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserSignalSession" ADD CONSTRAINT "UserSignalSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserSignalSession" ADD CONSTRAINT "UserSignalSession_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "SignalCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Position" ADD CONSTRAINT "Position_signalSessionId_fkey" FOREIGN KEY ("signalSessionId") REFERENCES "UserSignalSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;