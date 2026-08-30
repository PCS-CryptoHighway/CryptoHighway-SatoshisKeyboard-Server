/*
  Warnings:

  - You are about to drop the column `storeProductId` on the `TopUp` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[itemId]` on the table `StoreProduct` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[topupId]` on the table `StoreProduct` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "TopUp" DROP CONSTRAINT "TopUp_storeProductId_fkey";

-- DropIndex
DROP INDEX "TopUp_storeProductId_key";

-- AlterTable
ALTER TABLE "StoreProduct" ADD COLUMN     "itemId" TEXT,
ADD COLUMN     "topupId" TEXT;

-- AlterTable
ALTER TABLE "TopUp" DROP COLUMN "storeProductId";

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_itemId_key" ON "StoreProduct"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_topupId_key" ON "StoreProduct"("topupId");

-- AddForeignKey
ALTER TABLE "StoreProduct" ADD CONSTRAINT "StoreProduct_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreProduct" ADD CONSTRAINT "StoreProduct_topupId_fkey" FOREIGN KEY ("topupId") REFERENCES "TopUp"("id") ON DELETE CASCADE ON UPDATE CASCADE;
