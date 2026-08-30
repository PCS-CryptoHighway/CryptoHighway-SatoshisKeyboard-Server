/*
  Warnings:

  - The values [LIQUIDATED] on the enum `PositionStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "PositionCloseReason" AS ENUM ('TAKE_PROFIT', 'STOP_LOSS', 'LIQUIDATION', 'MANUAL');

-- AlterEnum
BEGIN;
CREATE TYPE "PositionStatus_new" AS ENUM ('OPEN', 'CLOSED');
ALTER TABLE "Position" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Position" ALTER COLUMN "status" TYPE "PositionStatus_new" USING ("status"::text::"PositionStatus_new");
ALTER TYPE "PositionStatus" RENAME TO "PositionStatus_old";
ALTER TYPE "PositionStatus_new" RENAME TO "PositionStatus";
DROP TYPE "PositionStatus_old";
ALTER TABLE "Position" ALTER COLUMN "status" SET DEFAULT 'OPEN';
COMMIT;

-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "closePrice" DECIMAL(20,2),
ADD COLUMN     "closeReason" "PositionCloseReason",
ADD COLUMN     "stopLossPrice" DECIMAL(20,2),
ADD COLUMN     "takeProfitPrice" DECIMAL(20,2);
