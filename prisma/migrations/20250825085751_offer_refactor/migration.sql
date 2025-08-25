/*
  Warnings:

  - The values [EXPIRED] on the enum `OfferStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "FundingStatus" AS ENUM ('FUNDED', 'PENDING_FUNDS');

-- AlterEnum
BEGIN;
CREATE TYPE "OfferStatus_new" AS ENUM ('OPEN', 'FILLED', 'CANCELLED');
ALTER TABLE "ExchangeOffer" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "ExchangeOffer" ALTER COLUMN "status" TYPE "OfferStatus_new" USING ("status"::text::"OfferStatus_new");
ALTER TYPE "OfferStatus" RENAME TO "OfferStatus_old";
ALTER TYPE "OfferStatus_new" RENAME TO "OfferStatus";
DROP TYPE "OfferStatus_old";
ALTER TABLE "ExchangeOffer" ALTER COLUMN "status" SET DEFAULT 'OPEN';
COMMIT;

-- AlterTable
ALTER TABLE "ExchangeOffer" ADD COLUMN     "escrowRef" TEXT,
ADD COLUMN     "fundingStatus" "FundingStatus" NOT NULL DEFAULT 'FUNDED';
