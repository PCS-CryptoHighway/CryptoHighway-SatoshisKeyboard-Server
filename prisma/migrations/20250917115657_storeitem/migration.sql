/*
  Warnings:

  - The values [STRIPE,INTERNAL] on the enum `PaymentProvider` will be removed. If these variants are still used in the database, this will fail.
  - Changed the type of `status` on the `CaravanPurchase` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "GameCurrency" AS ENUM ('USD', 'PCS');

-- AlterEnum
BEGIN;
CREATE TYPE "PaymentProvider_new" AS ENUM ('APPLE', 'GOOGLE');
ALTER TABLE "Purchase" ALTER COLUMN "provider" TYPE "PaymentProvider_new" USING ("provider"::text::"PaymentProvider_new");
ALTER TYPE "PaymentProvider" RENAME TO "PaymentProvider_old";
ALTER TYPE "PaymentProvider_new" RENAME TO "PaymentProvider";
DROP TYPE "PaymentProvider_old";
COMMIT;

-- DropIndex
DROP INDEX "CaravanPurchase_externalRef_key";

-- DropIndex
DROP INDEX "CaravanPurchase_userId_createdAt_idx";

-- AlterTable
ALTER TABLE "CaravanPurchase" DROP COLUMN "status",
ADD COLUMN     "status" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "StoreItem" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "price" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreItem_pkey" PRIMARY KEY ("id")
);
