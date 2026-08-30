/*
  Warnings:

  - You are about to drop the column `pcsBalance` on the `Wallet` table. All the data in the column will be lost.
  - You are about to drop the column `pcsReserved` on the `Wallet` table. All the data in the column will be lost.
  - You are about to drop the column `goldBalance` on the `WalletSnapshot` table. All the data in the column will be lost.
  - You are about to drop the column `pcsBalance` on the `WalletSnapshot` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "WalletPool" AS ENUM ('MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET');

-- CreateEnum
CREATE TYPE "WalletMode" AS ENUM ('CROSS', 'ISOLATED');

-- CreateEnum
CREATE TYPE "WalletDistributionType" AS ENUM ('MANUAL', 'AUTOMATIC');

-- AlterEnum
ALTER TYPE "WalletTransactionType" ADD VALUE 'POOL_TRANSFER';

-- AlterTable
ALTER TABLE "Wallet" DROP COLUMN "pcsBalance",
DROP COLUMN "pcsReserved",
ADD COLUMN     "distributionType" "WalletDistributionType" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "mode" "WalletMode" NOT NULL DEFAULT 'CROSS';

-- AlterTable
ALTER TABLE "WalletSnapshot" DROP COLUMN "goldBalance",
DROP COLUMN "pcsBalance";

-- AlterTable
ALTER TABLE "WalletTransaction" ADD COLUMN     "pool" "WalletPool";

-- CreateTable
CREATE TABLE "WalletPoolBalance" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "pool" "WalletPool" NOT NULL,
    "usdBalance" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "usdReserved" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WalletPoolBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletDistribution" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "pool" "WalletPool" NOT NULL,
    "percentage" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WalletDistribution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WalletPoolBalance_walletId_idx" ON "WalletPoolBalance"("walletId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletPoolBalance_walletId_pool_key" ON "WalletPoolBalance"("walletId", "pool");

-- CreateIndex
CREATE UNIQUE INDEX "WalletDistribution_walletId_pool_key" ON "WalletDistribution"("walletId", "pool");

-- AddForeignKey
ALTER TABLE "WalletPoolBalance" ADD CONSTRAINT "WalletPoolBalance_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletDistribution" ADD CONSTRAINT "WalletDistribution_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
