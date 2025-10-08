-- AlterTable
ALTER TABLE "StoreItem" ADD COLUMN     "soldPrice" DECIMAL(20,2);

-- DropEnum
DROP TYPE "UserItemStatus";
