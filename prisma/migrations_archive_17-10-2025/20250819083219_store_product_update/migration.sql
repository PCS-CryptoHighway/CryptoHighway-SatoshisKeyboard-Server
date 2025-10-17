/*
  Warnings:

  - You are about to drop the column `currency` on the `CaravanRotationItem` table. All the data in the column will be lost.
  - You are about to drop the column `price` on the `CaravanRotationItem` table. All the data in the column will be lost.
  - You are about to drop the column `fiatAmount` on the `TopUp` table. All the data in the column will be lost.
  - You are about to drop the column `fiatCurrency` on the `TopUp` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[storeProductId]` on the table `CaravanRotationItem` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[rotationId,itemId]` on the table `CaravanRotationItem` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[storeProductId]` on the table `TopUp` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `storeProductId` to the `CaravanRotationItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `storeProductId` to the `TopUp` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "CaravanRotationItem" DROP COLUMN "currency",
DROP COLUMN "price",
ADD COLUMN     "storeProductId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "TopUp" DROP COLUMN "fiatAmount",
DROP COLUMN "fiatCurrency",
ADD COLUMN     "storeProductId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "StoreProduct" (
    "id" TEXT NOT NULL,
    "fiatAmount" DECIMAL(65,30) NOT NULL,
    "fiatCurrency" TEXT NOT NULL,
    "googleProductId" TEXT,
    "appleProductId" TEXT,
    "priceTier" TEXT,

    CONSTRAINT "StoreProduct_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_googleProductId_key" ON "StoreProduct"("googleProductId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_appleProductId_key" ON "StoreProduct"("appleProductId");

-- CreateIndex
CREATE UNIQUE INDEX "CaravanRotationItem_storeProductId_key" ON "CaravanRotationItem"("storeProductId");

-- CreateIndex
CREATE UNIQUE INDEX "CaravanRotationItem_rotationId_itemId_key" ON "CaravanRotationItem"("rotationId", "itemId");

-- CreateIndex
CREATE UNIQUE INDEX "TopUp_storeProductId_key" ON "TopUp"("storeProductId");

-- AddForeignKey
ALTER TABLE "CaravanRotationItem" ADD CONSTRAINT "CaravanRotationItem_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUp" ADD CONSTRAINT "TopUp_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
