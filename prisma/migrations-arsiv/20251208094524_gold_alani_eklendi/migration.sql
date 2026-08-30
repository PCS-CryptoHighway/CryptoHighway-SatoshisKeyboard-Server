-- AlterEnum
ALTER TYPE "Currency" ADD VALUE 'GOLD';

-- AlterEnum
ALTER TYPE "GameCurrency" ADD VALUE 'GOLD';

-- AlterEnum
ALTER TYPE "P2PBaseAsset" ADD VALUE 'GOLD';

-- AlterEnum
ALTER TYPE "P2PQuoteAsset" ADD VALUE 'GOLD';

-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "actioned" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Wallet" ADD COLUMN     "goldBalance" DECIMAL(36,0) NOT NULL DEFAULT 0,
ADD COLUMN     "goldReserved" DECIMAL(36,0) NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Position_userId_status_actioned_idx" ON "Position"("userId", "status", "actioned");
