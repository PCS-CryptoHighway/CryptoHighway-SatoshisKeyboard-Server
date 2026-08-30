-- AlterTable
ALTER TABLE "TmeDay" ADD COLUMN     "standProofs" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TmeState" ADD COLUMN     "lastStandAt" TIMESTAMP(3),
ADD COLUMN     "standLifetime" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "standPeak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "standRun" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "TmeStandAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "techNetworkId" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "price" DECIMAL(36,6),
    "refPrice" DECIMAL(36,6),
    "sane" BOOLEAN NOT NULL DEFAULT false,
    "outcome" TEXT NOT NULL DEFAULT 'PENDING',
    "heldMs" INTEGER NOT NULL DEFAULT 0,
    "resolvedAt" TIMESTAMP(3),
    "chainIndex" INTEGER NOT NULL DEFAULT 1,
    "chainedAt" TIMESTAMP(3),
    "creditedAt" TIMESTAMP(3),
    "dayKeyUtc" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TmeStandAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TmeStandAttempt_userId_techNetworkId_openedAt_idx" ON "TmeStandAttempt"("userId", "techNetworkId", "openedAt" DESC);

-- CreateIndex
CREATE INDEX "TmeStandAttempt_userId_dayKeyUtc_idx" ON "TmeStandAttempt"("userId", "dayKeyUtc");

-- CreateIndex
CREATE UNIQUE INDEX "TmeStandAttempt_sourceKind_sourceId_key" ON "TmeStandAttempt"("sourceKind", "sourceId");

-- AddForeignKey
ALTER TABLE "TmeStandAttempt" ADD CONSTRAINT "TmeStandAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

