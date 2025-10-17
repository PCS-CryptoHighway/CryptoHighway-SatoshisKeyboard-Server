/*
  Warnings:

  - A unique constraint covering the columns `[storeItemId]` on the table `StoreSale` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "StoreItemBidStatus" ADD VALUE 'CANCELLED';

-- CreateIndex
CREATE UNIQUE INDEX "StoreSale_storeItemId_key" ON "StoreSale"("storeItemId");
