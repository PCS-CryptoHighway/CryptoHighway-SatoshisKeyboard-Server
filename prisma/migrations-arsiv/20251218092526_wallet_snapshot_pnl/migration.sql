-- CreateTable
CREATE TABLE "WalletSnapshot" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "usdBalance" DECIMAL(36,0) NOT NULL,
    "goldBalance" DECIMAL(36,0) NOT NULL,
    "pcsBalance" DECIMAL(36,0) NOT NULL,
    "snapshotDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WalletSnapshot_walletId_idx" ON "WalletSnapshot"("walletId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletSnapshot_walletId_snapshotDate_key" ON "WalletSnapshot"("walletId", "snapshotDate");

-- AddForeignKey
ALTER TABLE "WalletSnapshot" ADD CONSTRAINT "WalletSnapshot_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
