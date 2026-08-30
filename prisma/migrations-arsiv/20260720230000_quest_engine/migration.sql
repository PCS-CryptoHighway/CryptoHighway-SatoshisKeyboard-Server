-- Dalga 11 (FAZ-2 quest-engine v1) — additive; elle yazıldı (shadow-db bozuk).

CREATE TABLE "QuestDefinition" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "line" TEXT,
    "metric" TEXT NOT NULL,
    "target" INTEGER NOT NULL,
    "rewardGold" INTEGER NOT NULL DEFAULT 0,
    "rewardItemsJson" JSONB,
    "cadence" TEXT NOT NULL DEFAULT 'DAILY',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "QuestDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "QuestDefinition_code_key" ON "QuestDefinition"("code");

CREATE TABLE "UserQuestAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "target" INTEGER NOT NULL,
    "completedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserQuestAssignment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserQuestAssignment_userId_questId_dayKeyUtc_key" ON "UserQuestAssignment"("userId", "questId", "dayKeyUtc");
CREATE INDEX "UserQuestAssignment_userId_dayKeyUtc_idx" ON "UserQuestAssignment"("userId", "dayKeyUtc");
ALTER TABLE "UserQuestAssignment" ADD CONSTRAINT "UserQuestAssignment_questId_fkey"
    FOREIGN KEY ("questId") REFERENCES "QuestDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
