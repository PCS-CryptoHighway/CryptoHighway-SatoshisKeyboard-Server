-- AlterEnum
ALTER TYPE "StoreItemBidStatus" ADD VALUE 'SOLDOUT';

-- AlterTable
ALTER TABLE "StoreItemBid" ALTER COLUMN "status" SET DEFAULT 'PLACED';
