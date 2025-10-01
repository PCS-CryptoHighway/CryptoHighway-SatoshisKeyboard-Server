/*
  Warnings:

  - You are about to drop the `StoreSales` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "StoreSales" DROP CONSTRAINT "StoreSales_buyerId_fkey";

-- DropForeignKey
ALTER TABLE "StoreSales" DROP CONSTRAINT "StoreSales_sellerId_fkey";

-- DropForeignKey
ALTER TABLE "StoreSales" DROP CONSTRAINT "StoreSales_storeItemId_fkey";

-- DropTable
DROP TABLE "StoreSales";

-- CreateTable
CREATE TABLE "StoreSale" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT,
    "buyerId" TEXT,
    "storeItemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreSale_sellerId_createdAt_idx" ON "StoreSale"("sellerId", "createdAt");

-- CreateIndex
CREATE INDEX "StoreSale_buyerId_createdAt_idx" ON "StoreSale"("buyerId", "createdAt");

-- CreateIndex
CREATE INDEX "idx_storesales_createdAt_id" ON "StoreSale"("createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "StoreSale_sellerId_buyerId_storeItemId_key" ON "StoreSale"("sellerId", "buyerId", "storeItemId");

-- AddForeignKey
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_storeItemId_fkey" FOREIGN KEY ("storeItemId") REFERENCES "StoreItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
