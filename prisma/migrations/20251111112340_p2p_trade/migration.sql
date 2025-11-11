-- CreateEnum
CREATE TYPE "P2PBaseAsset" AS ENUM ('PCS', 'USD');

-- CreateEnum
CREATE TYPE "P2PQuoteAsset" AS ENUM ('USD', 'PCS', 'USDT');

-- CreateEnum
CREATE TYPE "P2POfferStatus" AS ENUM ('OPEN', 'PAUSED', 'FILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "P2PTradeStatus" AS ENUM ('PENDING', 'RESERVED', 'SETTLED', 'REVERSED', 'FAILED');

-- CreateEnum
CREATE TYPE "P2PFlowKind" AS ENUM ('OFFCHAIN', 'ONCHAIN_IN');

-- CreateTable
CREATE TABLE "P2POffer" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "baseAsset" "P2PBaseAsset" NOT NULL,
    "quoteAsset" "P2PQuoteAsset" NOT NULL,
    "unitPrice" DECIMAL(65,30) NOT NULL,
    "totalQty" DECIMAL(65,30) NOT NULL,
    "remainingQty" DECIMAL(65,30) NOT NULL,
    "flow" "P2PFlowKind" NOT NULL,
    "status" "P2POfferStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "P2POffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "P2PTrade" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "flow" "P2PFlowKind" NOT NULL,
    "baseAsset" "P2PBaseAsset" NOT NULL,
    "quoteAsset" "P2PQuoteAsset" NOT NULL,
    "unitPrice" DECIMAL(65,30) NOT NULL,
    "qty" DECIMAL(65,30) NOT NULL,
    "grossQuoteAmount" DECIMAL(65,30) NOT NULL,
    "status" "P2PTradeStatus" NOT NULL DEFAULT 'PENDING',
    "dedupeKey" TEXT,
    "debitEntryId" TEXT,
    "creditEntryId" TEXT,
    "escrowExpectedMemo" TEXT,
    "escrowFromAddress" TEXT,
    "escrowTxId" TEXT,
    "escrowConfirmedAt" TIMESTAMP(3),
    "payoutTxId" TEXT,
    "refundTxId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "P2PTrade_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "P2POffer_ownerId_status_idx" ON "P2POffer"("ownerId", "status");

-- CreateIndex
CREATE INDEX "P2POffer_baseAsset_quoteAsset_status_idx" ON "P2POffer"("baseAsset", "quoteAsset", "status");

-- CreateIndex
CREATE INDEX "P2PTrade_offerId_status_idx" ON "P2PTrade"("offerId", "status");

-- CreateIndex
CREATE INDEX "P2PTrade_buyerId_status_idx" ON "P2PTrade"("buyerId", "status");

-- CreateIndex
CREATE INDEX "P2PTrade_flow_status_idx" ON "P2PTrade"("flow", "status");

-- CreateIndex
CREATE UNIQUE INDEX "P2PTrade_dedupeKey_key" ON "P2PTrade"("dedupeKey");

-- AddForeignKey
ALTER TABLE "P2PTrade" ADD CONSTRAINT "P2PTrade_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "P2POffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
