/*
  Warnings:

  - You are about to drop the column `btcPercentage` on the `Signal` table. All the data in the column will be lost.
  - You are about to drop the column `cashPercentage` on the `Signal` table. All the data in the column will be lost.
  - You are about to drop the column `ethPercentage` on the `Signal` table. All the data in the column will be lost.
  - You are about to drop the column `truePosition` on the `Signal` table. All the data in the column will be lost.

*/

-- Eski datalari temizle
DELETE FROM "Signal";

-- AlterTable
ALTER TABLE "Signal" DROP COLUMN "btcPercentage",
DROP COLUMN "cashPercentage",
DROP COLUMN "ethPercentage",
DROP COLUMN "truePosition",
ADD COLUMN     "truePositionLabel" TEXT;

-- CreateTable
CREATE TABLE "SignalAsset" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "signalId" TEXT NOT NULL,

    CONSTRAINT "SignalAsset_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "SignalAsset" ADD CONSTRAINT "SignalAsset_signalId_fkey" FOREIGN KEY ("signalId") REFERENCES "Signal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
