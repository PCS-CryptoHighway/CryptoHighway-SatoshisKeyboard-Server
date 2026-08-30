/*
  Warnings:

  - You are about to drop the column `storeProductId` on the `Purchase` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Purchase" DROP CONSTRAINT "Purchase_storeProductId_fkey";

-- DropIndex
DROP INDEX "Purchase_storeProductId_idx";

-- AlterTable
ALTER TABLE "Purchase" DROP COLUMN "storeProductId",
ADD COLUMN     "caravanItemId" TEXT,
ADD COLUMN     "topupId" TEXT;

-- CreateIndex
CREATE INDEX "Purchase_caravanItemId_idx" ON "Purchase"("caravanItemId");

-- CreateIndex
CREATE INDEX "Purchase_topupId_idx" ON "Purchase"("topupId");

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_caravanItemId_fkey" FOREIGN KEY ("caravanItemId") REFERENCES "CaravanItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_topupId_fkey" FOREIGN KEY ("topupId") REFERENCES "TopUp"("id") ON DELETE CASCADE ON UPDATE CASCADE;
