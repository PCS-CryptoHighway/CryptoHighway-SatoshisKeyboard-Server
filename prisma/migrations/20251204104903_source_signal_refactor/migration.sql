-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('MARKETPLACE', 'SIGNAL');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "source" "OrderSource" NOT NULL DEFAULT 'MARKETPLACE';

-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "source" "OrderSource" NOT NULL DEFAULT 'MARKETPLACE';
