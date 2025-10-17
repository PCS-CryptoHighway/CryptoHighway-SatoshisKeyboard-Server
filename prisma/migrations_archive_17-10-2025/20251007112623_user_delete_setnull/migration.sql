-- DropForeignKey
ALTER TABLE "StoreItem" DROP CONSTRAINT "StoreItem_sellerId_fkey";

-- AlterTable
ALTER TABLE "StoreItem" ALTER COLUMN "sellerId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
