-- CreateTable
CREATE TABLE "DailyMarketOffer" (
    "id" TEXT NOT NULL,
    "coin" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "sizeP1x" DECIMAL(36,6) NOT NULL,
    "leverage" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "DailyMarketOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DailyMarketOffer_createdAt_idx" ON "DailyMarketOffer"("createdAt");
