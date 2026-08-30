-- CreateTable
CREATE TABLE "LFAScoreEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "mr" DOUBLE PRECISION NOT NULL,
    "scoredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LFAScoreEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LFAScoreEntry_userId_scoredAt_idx" ON "LFAScoreEntry"("userId", "scoredAt");

-- CreateIndex
CREATE INDEX "LFAScoreEntry_userId_score_mr_idx" ON "LFAScoreEntry"("userId", "score", "mr");

-- AddForeignKey
ALTER TABLE "LFAScoreEntry" ADD CONSTRAINT "LFAScoreEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
