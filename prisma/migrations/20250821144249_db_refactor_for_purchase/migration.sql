/*
  Warnings:

  - You are about to alter the column `fiatAmount` on the `CaravanPurchase` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,8)`.
  - You are about to alter the column `fiatAmount` on the `TopupTransaction` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,8)`.
  - You are about to alter the column `toAmount` on the `TopupTransaction` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,8)`.
  - You are about to alter the column `usdBalance` on the `Wallet` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(20,8)`.
  - You are about to alter the column `pcsBalance` on the `Wallet` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(20,8)`.
  - A unique constraint covering the columns `[externalRef]` on the table `CaravanPurchase` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[purchaseId]` on the table `CaravanPurchase` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[externalRef]` on the table `TopupTransaction` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[purchaseId]` on the table `TopupTransaction` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `purchaseId` to the `CaravanPurchase` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `status` on the `CaravanPurchase` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Added the required column `purchaseId` to the `TopupTransaction` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `status` on the `TopupTransaction` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "PurchaseType" AS ENUM ('TOPUP', 'ITEM');

-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('APPLE', 'GOOGLE', 'STRIPE', 'INTERNAL');

-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('IOS', 'ANDROID', 'WEB');

-- AlterTable
ALTER TABLE "CaravanPurchase" ADD COLUMN     "purchaseId" TEXT NOT NULL,
ADD COLUMN     "rotationItemId" TEXT,
ALTER COLUMN "fiatAmount" SET DATA TYPE DECIMAL(20,8),
DROP COLUMN "status",
ADD COLUMN     "status" "PurchaseStatus" NOT NULL;

-- AlterTable
ALTER TABLE "TopupTransaction" ADD COLUMN     "purchaseId" TEXT NOT NULL,
ALTER COLUMN "fiatAmount" SET DATA TYPE DECIMAL(20,8),
ALTER COLUMN "toAmount" SET DATA TYPE DECIMAL(20,8),
DROP COLUMN "status",
ADD COLUMN     "status" "PurchaseStatus" NOT NULL;

-- AlterTable
ALTER TABLE "Wallet" ALTER COLUMN "usdBalance" SET DEFAULT 0,
ALTER COLUMN "usdBalance" SET DATA TYPE DECIMAL(20,8),
ALTER COLUMN "pcsBalance" SET DEFAULT 0,
ALTER COLUMN "pcsBalance" SET DATA TYPE DECIMAL(20,8);

-- CreateTable
CREATE TABLE "Purchase" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "PurchaseType" NOT NULL,
    "status" "PurchaseStatus" NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "platform" "Platform",
    "storeProductId" TEXT,
    "providerTxnId" TEXT,
    "idempotencyKey" TEXT,
    "totalAmount" DECIMAL(20,8) NOT NULL,
    "currency" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "failedReason" TEXT,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_providerTxnId_key" ON "Purchase"("providerTxnId");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_idempotencyKey_key" ON "Purchase"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Purchase_userId_createdAt_idx" ON "Purchase"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CaravanPurchase_externalRef_key" ON "CaravanPurchase"("externalRef");

-- CreateIndex
CREATE UNIQUE INDEX "CaravanPurchase_purchaseId_key" ON "CaravanPurchase"("purchaseId");

-- CreateIndex
CREATE INDEX "CaravanPurchase_userId_createdAt_idx" ON "CaravanPurchase"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TopupTransaction_externalRef_key" ON "TopupTransaction"("externalRef");

-- CreateIndex
CREATE UNIQUE INDEX "TopupTransaction_purchaseId_key" ON "TopupTransaction"("purchaseId");

-- AddForeignKey
ALTER TABLE "TopupTransaction" ADD CONSTRAINT "TopupTransaction_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaravanPurchase" ADD CONSTRAINT "CaravanPurchase_rotationItemId_fkey" FOREIGN KEY ("rotationItemId") REFERENCES "CaravanRotationItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaravanPurchase" ADD CONSTRAINT "CaravanPurchase_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;
