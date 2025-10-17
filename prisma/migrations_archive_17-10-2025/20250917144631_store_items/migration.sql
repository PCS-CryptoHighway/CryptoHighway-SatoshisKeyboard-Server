-- CreateEnum
CREATE TYPE "UserItemStatus" AS ENUM ('OWNED', 'ON_SALE');

-- AlterTable
ALTER TABLE "UserItem" ADD COLUMN     "status" "UserItemStatus" NOT NULL DEFAULT 'OWNED';

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
