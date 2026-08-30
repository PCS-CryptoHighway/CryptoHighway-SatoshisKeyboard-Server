-- AlterTable
ALTER TABLE "StoreProduct" ADD COLUMN     "defaultPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "defaultPriceCurrency" TEXT NOT NULL DEFAULT 'USD';
