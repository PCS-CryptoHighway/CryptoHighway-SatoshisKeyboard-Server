/*
  Warnings:

  - Changed the type of `currency` on the `StoreItem` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "StoreItem" DROP COLUMN "currency",
ADD COLUMN     "currency" "GameCurrency" NOT NULL;
