/*
  Warnings:

  - You are about to drop the column `topupId` on the `StoreProduct` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[storeProductId]` on the table `TopUp` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `storeProductId` to the `TopUp` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `TopUp` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "StoreProduct" DROP CONSTRAINT "StoreProduct_topupId_fkey";

-- DropIndex
DROP INDEX "StoreProduct_itemId_key";

-- DropIndex
DROP INDEX "StoreProduct_topupId_key";

-- AlterTable
ALTER TABLE "StoreProduct" DROP COLUMN "topupId";

-- AlterTable
ALTER TABLE "TopUp" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "storeProductId" TEXT NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "TopUp_storeProductId_key" ON "TopUp"("storeProductId");

-- AddForeignKey
ALTER TABLE "TopUp" ADD CONSTRAINT "TopUp_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
