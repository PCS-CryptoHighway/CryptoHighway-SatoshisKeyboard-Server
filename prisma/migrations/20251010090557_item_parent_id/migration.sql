-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "parentId" TEXT;

-- DropEnum
DROP TYPE "UserItemStatus";

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
