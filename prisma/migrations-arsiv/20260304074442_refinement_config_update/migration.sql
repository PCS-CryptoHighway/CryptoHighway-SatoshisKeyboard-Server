/*
  Warnings:

  - You are about to drop the column `boostChancePerItem` on the `RefinementConfig` table. All the data in the column will be lost.
  - You are about to drop the column `paragonCostAmount` on the `RefinementConfig` table. All the data in the column will be lost.
  - You are about to drop the column `paragonCostCurrency` on the `RefinementConfig` table. All the data in the column will be lost.
  - You are about to drop the column `costAmount` on the `RefinementLevelConfig` table. All the data in the column will be lost.
  - You are about to drop the column `costCurrency` on the `RefinementLevelConfig` table. All the data in the column will be lost.
  - Added the required column `goldAmount` to the `RefinementLevelConfig` table without a default value. This is not possible if the table is not empty.
  - Added the required column `usdAmount` to the `RefinementLevelConfig` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "RefinementConfig" DROP COLUMN "boostChancePerItem",
DROP COLUMN "paragonCostAmount",
DROP COLUMN "paragonCostCurrency",
ADD COLUMN     "paragonCanDrop" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "paragonGoldAmount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "paragonMinLevel" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "paragonUsdAmount" INTEGER NOT NULL DEFAULT 10000,
ALTER COLUMN "paragonBaseChance" SET DEFAULT 25.0;

-- AlterTable
ALTER TABLE "RefinementLevelConfig" DROP COLUMN "costAmount",
DROP COLUMN "costCurrency",
ADD COLUMN     "goldAmount" INTEGER NOT NULL,
ADD COLUMN     "usdAmount" INTEGER NOT NULL;
