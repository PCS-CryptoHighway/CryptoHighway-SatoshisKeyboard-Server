/*
  Warnings:

  - You are about to drop the column `itemId` on the `CaravanItem` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[storeProductId,startsAt,endsAt]` on the table `CaravanItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "CaravanItem" DROP CONSTRAINT "CaravanItem_itemId_fkey";

-- DropIndex
DROP INDEX "CaravanItem_itemId_startsAt_idx";

-- DropIndex
DROP INDEX "CaravanItem_itemId_storeProductId_startsAt_endsAt_key";

-- AlterTable
ALTER TABLE "CaravanItem" DROP COLUMN "itemId";

-- CreateIndex
CREATE UNIQUE INDEX "CaravanItem_storeProductId_startsAt_endsAt_key" ON "CaravanItem"("storeProductId", "startsAt", "endsAt");
