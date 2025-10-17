/*
  Warnings:

  - You are about to drop the column `status` on the `UserItem` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "UserItemReservationStatus" AS ENUM ('ACTIVE', 'SOLDOUT', 'CANCELLED');

-- AlterTable
ALTER TABLE "UserItem" DROP COLUMN "status",
ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "UserItemReservation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "storeItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "consumedQuantity" INTEGER NOT NULL DEFAULT 0,
    "status" "UserItemReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserItemReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserItemReservation_userId_itemId_status_idx" ON "UserItemReservation"("userId", "itemId", "status");

-- CreateIndex
CREATE INDEX "UserItemReservation_storeItemId_idx" ON "UserItemReservation"("storeItemId");

-- CreateIndex
CREATE INDEX "idx_useritemreservation_useritem_status" ON "UserItemReservation"("userItemId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "UserItemReservation_storeItemId_key" ON "UserItemReservation"("storeItemId");

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemReservation" ADD CONSTRAINT "UserItemReservation_storeItemId_fkey" FOREIGN KEY ("storeItemId") REFERENCES "StoreItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
