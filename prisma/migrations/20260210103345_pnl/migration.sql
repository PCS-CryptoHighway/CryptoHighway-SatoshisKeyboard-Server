-- AlterTable
ALTER TABLE "WalletSnapshot" ADD COLUMN     "inventoryUsdValue" DECIMAL(36,2) NOT NULL DEFAULT 0,
ADD COLUMN     "totalNetWorthUsd" DECIMAL(36,2) NOT NULL DEFAULT 0;
