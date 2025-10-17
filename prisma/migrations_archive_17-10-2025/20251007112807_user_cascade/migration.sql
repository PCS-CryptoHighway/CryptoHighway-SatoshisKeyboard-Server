/*
  Warnings:

  - Made the column `sellerId` on table `StoreItem` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "StoreItem" DROP CONSTRAINT "StoreItem_sellerId_fkey";

-- AlterTable
ALTER TABLE "StoreItem" ALTER COLUMN "sellerId" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
