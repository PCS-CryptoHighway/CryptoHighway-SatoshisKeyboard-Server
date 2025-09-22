-- CreateEnum
CREATE TYPE "StoreItemBidStatus" AS ENUM ('PLACED', 'PENDING', 'ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "StoreItemBid" (
    "id" TEXT NOT NULL,
    "storeItemId" TEXT NOT NULL,
    "bidderId" TEXT NOT NULL,
    "bid" DECIMAL(65,30) NOT NULL,
    "currency" "GameCurrency" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" "StoreItemBidStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "StoreItemBid_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoreItemBid_storeItemId_bidderId_key" ON "StoreItemBid"("storeItemId", "bidderId");

-- AddForeignKey
ALTER TABLE "StoreItemBid" ADD CONSTRAINT "StoreItemBid_storeItemId_fkey" FOREIGN KEY ("storeItemId") REFERENCES "StoreItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItemBid" ADD CONSTRAINT "StoreItemBid_bidderId_fkey" FOREIGN KEY ("bidderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
