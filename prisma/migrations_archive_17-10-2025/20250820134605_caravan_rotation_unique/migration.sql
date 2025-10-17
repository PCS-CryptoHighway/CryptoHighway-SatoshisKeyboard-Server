/*
  Warnings:

  - A unique constraint covering the columns `[rotationId,storeProductId]` on the table `CaravanRotationItem` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[rotationId,itemId]` on the table `CaravanRotationItem` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "CaravanRotationItem_rotationId_storeProductId_key" ON "CaravanRotationItem"("rotationId", "storeProductId");

-- CreateIndex
CREATE UNIQUE INDEX "CaravanRotationItem_rotationId_itemId_key" ON "CaravanRotationItem"("rotationId", "itemId");
