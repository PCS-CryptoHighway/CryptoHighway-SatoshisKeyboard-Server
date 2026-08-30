-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "circulatingSupply" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "lastSupplyUpdateAt" TIMESTAMP(3),
ADD COLUMN     "totalSupply" BIGINT NOT NULL DEFAULT 0;
