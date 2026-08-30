-- AlterEnum
ALTER TYPE "P2PTradeStatus" ADD VALUE 'EXPIRED';

-- AlterTable
ALTER TABLE "P2POffer" ADD COLUMN     "pendingQty" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "P2PTrade" ADD COLUMN     "amountRaw" TEXT,
ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "expiresAt" TIMESTAMP(3);
