-- DropIndex
DROP INDEX "Position_signalSessionId_idx";

-- CreateTable
CREATE TABLE "RefinementConfig" (
    "id" TEXT NOT NULL,
    "maxStandardLevel" INTEGER NOT NULL DEFAULT 10,
    "copyItemMaxLevelUsage" INTEGER NOT NULL DEFAULT 9,
    "paragonBaseChance" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "paragonCostCurrency" TEXT NOT NULL DEFAULT 'GOLD',
    "paragonCostAmount" INTEGER NOT NULL DEFAULT 1,
    "paragonLevelsPerStandard" INTEGER NOT NULL DEFAULT 10,
    "boostItemCode" TEXT NOT NULL DEFAULT 'REFINEMENT_BOOST_SCROLL',
    "boostChancePerItem" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "boostMaxPerAttempt" INTEGER NOT NULL DEFAULT 5,
    "copyScrollItemCode" TEXT NOT NULL DEFAULT 'REFINEMENT_COPY_SCROLL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefinementConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefinementLevelConfig" (
    "id" TEXT NOT NULL,
    "refinementConfigId" TEXT NOT NULL,
    "targetLevel" INTEGER NOT NULL,
    "chance" DOUBLE PRECISION NOT NULL,
    "costCurrency" TEXT NOT NULL,
    "costAmount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefinementLevelConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RefinementLevelConfig_refinementConfigId_idx" ON "RefinementLevelConfig"("refinementConfigId");

-- CreateIndex
CREATE UNIQUE INDEX "RefinementLevelConfig_refinementConfigId_targetLevel_key" ON "RefinementLevelConfig"("refinementConfigId", "targetLevel");

-- AddForeignKey
ALTER TABLE "RefinementLevelConfig" ADD CONSTRAINT "RefinementLevelConfig_refinementConfigId_fkey" FOREIGN KEY ("refinementConfigId") REFERENCES "RefinementConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;
