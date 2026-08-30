/*
  Warnings:

  - You are about to drop the column `goldBalance` on the `Wallet` table. All the data in the column will be lost.
  - You are about to drop the column `goldReserved` on the `Wallet` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "consumable" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Wallet" DROP COLUMN "goldBalance",
DROP COLUMN "goldReserved";
