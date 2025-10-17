-- AlterTable
ALTER TABLE "StoreItem" ADD COLUMN     "note" TEXT,
ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "StoreItemBid" ADD COLUMN     "note" TEXT;
