/*
  Warnings:

  - You are about to drop the `CaravanRotation` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CaravanRotationItem` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "CaravanItemStatus" AS ENUM ('ACTIVE', 'SCHEDULED', 'CANCELED', 'ENDED');

-- DropForeignKey
ALTER TABLE "CaravanRotationItem" DROP CONSTRAINT "CaravanRotationItem_itemId_fkey";

-- DropForeignKey
ALTER TABLE "CaravanRotationItem" DROP CONSTRAINT "CaravanRotationItem_rotationId_fkey";

-- DropForeignKey
ALTER TABLE "CaravanRotationItem" DROP CONSTRAINT "CaravanRotationItem_storeProductId_fkey";

-- DropTable
DROP TABLE "CaravanRotation";

-- DropTable
DROP TABLE "CaravanRotationItem";

-- DropEnum
DROP TYPE "RotationType";

-- CreateTable
CREATE TABLE "CaravanItem" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "storeProductId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "CaravanItemStatus" NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaravanItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CaravanItem_storeProductId_startsAt_idx" ON "CaravanItem"("storeProductId", "startsAt");

-- CreateIndex
CREATE INDEX "CaravanItem_startsAt_endsAt_idx" ON "CaravanItem"("startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "CaravanItem_itemId_startsAt_idx" ON "CaravanItem"("itemId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "CaravanItem_itemId_storeProductId_startsAt_endsAt_key" ON "CaravanItem"("itemId", "storeProductId", "startsAt", "endsAt");

-- AddForeignKey
ALTER TABLE "CaravanItem" ADD CONSTRAINT "CaravanItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaravanItem" ADD CONSTRAINT "CaravanItem_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;
