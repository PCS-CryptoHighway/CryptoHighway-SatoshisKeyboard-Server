/*
  Warnings:

  - You are about to drop the column `itemId` on the `StoreProduct` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[itemId,startsAt,endsAt]` on the table `CaravanItem` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `itemId` to the `CaravanItem` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "StoreProduct" DROP CONSTRAINT "StoreProduct_itemId_fkey";

-- DropIndex
DROP INDEX "CaravanItem_storeProductId_startsAt_endsAt_key";

-- AlterTable
ALTER TABLE "CaravanItem" ADD COLUMN     "itemId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "StoreProduct" DROP COLUMN "itemId";

-- CreateIndex
CREATE UNIQUE INDEX "CaravanItem_itemId_startsAt_endsAt_key" ON "CaravanItem"("itemId", "startsAt", "endsAt");

-- AddForeignKey
ALTER TABLE "CaravanItem" ADD CONSTRAINT "CaravanItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
