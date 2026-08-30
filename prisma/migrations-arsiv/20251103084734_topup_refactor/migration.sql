/*
  Warnings:

  - You are about to drop the column `toAmount` on the `TopUp` table. All the data in the column will be lost.
  - You are about to drop the column `toCurrency` on the `TopUp` table. All the data in the column will be lost.
  - Added the required column `amount` to the `TopUp` table without a default value. This is not possible if the table is not empty.
  - Added the required column `currency` to the `TopUp` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TopUp" DROP COLUMN "toAmount",
DROP COLUMN "toCurrency",
ADD COLUMN     "amount" DECIMAL(20,0) NOT NULL,
ADD COLUMN     "currency" TEXT NOT NULL;
