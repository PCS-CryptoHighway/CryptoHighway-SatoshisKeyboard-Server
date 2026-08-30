-- FAZ-2 Daily Return — additive (elle yazılmış; shadow-db bozuk).
-- DailyReturnClaim: claim ledger'ı (çifte-claim [userId, dayKeyUtc] unique ile imkânsız).
-- DailyReturnSlot: 28 günlük deterministik ödül takvimi (P1X kolonu YOK — guardrail).

-- CreateTable
CREATE TABLE "DailyReturnClaim" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "cycleDay" INTEGER NOT NULL,
    "streak" INTEGER NOT NULL,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyReturnClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyReturnSlot" (
    "id" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "milestone" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyReturnSlot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DailyReturnClaim_userId_dayKeyUtc_key" ON "DailyReturnClaim"("userId", "dayKeyUtc");

-- CreateIndex
CREATE INDEX "DailyReturnClaim_userId_dayKeyUtc_idx" ON "DailyReturnClaim"("userId", "dayKeyUtc" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "DailyReturnSlot_day_key" ON "DailyReturnSlot"("day");

-- AddForeignKey
ALTER TABLE "DailyReturnClaim" ADD CONSTRAINT "DailyReturnClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
