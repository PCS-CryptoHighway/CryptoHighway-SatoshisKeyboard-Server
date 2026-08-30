-- CreateTable
CREATE TABLE "Signal" (
    "id" TEXT NOT NULL,
    "truePosition" TEXT NOT NULL,
    "btcPercentage" INTEGER NOT NULL,
    "ethPercentage" INTEGER NOT NULL,
    "cashPercentage" INTEGER NOT NULL,
    "currentMarket" TEXT NOT NULL,
    "marketTrend" TEXT NOT NULL,
    "trendValue" DOUBLE PRECISION NOT NULL,
    "mediumTermProbability" TEXT NOT NULL,
    "mtpiValue" DOUBLE PRECISION NOT NULL,
    "longTermProbability" TEXT NOT NULL,
    "ltpiValue" DOUBLE PRECISION NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Signal_pkey" PRIMARY KEY ("id")
);
