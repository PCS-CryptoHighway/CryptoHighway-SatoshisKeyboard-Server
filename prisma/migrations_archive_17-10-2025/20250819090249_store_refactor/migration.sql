/*
  Warnings:

  - A unique constraint covering the columns `[rotationId,itemId,storeProductId]` on the table `CaravanRotationItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "CaravanRotationItem_rotationId_itemId_key";

-- DropIndex
DROP INDEX "CaravanRotationItem_storeProductId_key";

-- CreateIndex
CREATE UNIQUE INDEX "CaravanRotationItem_rotationId_itemId_storeProductId_key" ON "CaravanRotationItem"("rotationId", "itemId", "storeProductId");
