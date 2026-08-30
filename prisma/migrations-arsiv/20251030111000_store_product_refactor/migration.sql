/*
  Warnings:

  - You are about to drop the column `fiatAmount` on the `StoreProduct` table. All the data in the column will be lost.
  - You are about to drop the column `fiatCurrency` on the `StoreProduct` table. All the data in the column will be lost.
  - You are about to drop the `CaravanPurchase` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Purchase` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `TopupTransaction` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[internalId]` on the table `StoreProduct` will be added. If there are existing duplicate values, this will fail.
  - Made the column `googleProductId` on table `StoreProduct` required. This step will fail if there are existing NULL values in that column.
  - Made the column `appleProductId` on table `StoreProduct` required. This step will fail if there are existing NULL values in that column.
  - Made the column `priceTier` on table `StoreProduct` required. This step will fail if there are existing NULL values in that column.

*/
-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('CONSUMABLE', 'NON_CONSUMABLE');

-- CreateEnum
CREATE TYPE "StoreProductStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- DropForeignKey
ALTER TABLE "CaravanPurchase" DROP CONSTRAINT "CaravanPurchase_itemId_fkey";

-- DropForeignKey
ALTER TABLE "CaravanPurchase" DROP CONSTRAINT "CaravanPurchase_purchaseId_fkey";

-- DropForeignKey
ALTER TABLE "CaravanPurchase" DROP CONSTRAINT "CaravanPurchase_rotationItemId_fkey";

-- DropForeignKey
ALTER TABLE "CaravanPurchase" DROP CONSTRAINT "CaravanPurchase_userId_fkey";

-- DropForeignKey
ALTER TABLE "Purchase" DROP CONSTRAINT "Purchase_storeProductId_fkey";

-- DropForeignKey
ALTER TABLE "Purchase" DROP CONSTRAINT "Purchase_userId_fkey";

-- DropForeignKey
ALTER TABLE "TopupTransaction" DROP CONSTRAINT "TopupTransaction_purchaseId_fkey";

-- DropForeignKey
ALTER TABLE "TopupTransaction" DROP CONSTRAINT "TopupTransaction_topupOfferId_fkey";

-- DropForeignKey
ALTER TABLE "TopupTransaction" DROP CONSTRAINT "TopupTransaction_userId_fkey";

-- AlterTable
ALTER TABLE "StoreProduct" DROP COLUMN "fiatAmount",
DROP COLUMN "fiatCurrency",
ADD COLUMN     "internalId" TEXT,
ADD COLUMN     "managementName" TEXT,
ADD COLUMN     "productType" "ProductType" NOT NULL DEFAULT 'CONSUMABLE',
ADD COLUMN     "status" "StoreProductStatus" NOT NULL DEFAULT 'ACTIVE',
ALTER COLUMN "googleProductId" SET NOT NULL,
ALTER COLUMN "appleProductId" SET NOT NULL,
ALTER COLUMN "priceTier" SET NOT NULL;

-- DropTable
DROP TABLE "CaravanPurchase";

-- DropTable
DROP TABLE "Purchase";

-- DropTable
DROP TABLE "TopupTransaction";

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_internalId_key" ON "StoreProduct"("internalId");
