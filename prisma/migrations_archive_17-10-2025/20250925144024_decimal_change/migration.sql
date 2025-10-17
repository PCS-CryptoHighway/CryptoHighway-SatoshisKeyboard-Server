/*
  Warnings:

  - You are about to alter the column `fiatAmount` on the `CaravanPurchase` table. The data in that column could be lost. The data in that column will be cast from `Decimal(20,8)` to `Decimal(20,2)`.
  - You are about to alter the column `totalAmount` on the `Purchase` table. The data in that column could be lost. The data in that column will be cast from `Decimal(20,8)` to `Decimal(20,2)`.
  - You are about to alter the column `price` on the `StoreItem` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,2)`.
  - You are about to alter the column `bid` on the `StoreItemBid` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,2)`.
  - You are about to alter the column `fiatAmount` on the `StoreProduct` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,2)`.
  - You are about to alter the column `toAmount` on the `TopUp` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,0)`.
  - You are about to alter the column `fiatAmount` on the `TopupTransaction` table. The data in that column could be lost. The data in that column will be cast from `Decimal(20,8)` to `Decimal(20,2)`.
  - You are about to alter the column `toAmount` on the `TopupTransaction` table. The data in that column could be lost. The data in that column will be cast from `Decimal(20,8)` to `Decimal(20,0)`.
  - You are about to alter the column `usdBalance` on the `Wallet` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,0)`.
  - You are about to alter the column `pcsBalance` on the `Wallet` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(20,0)`.

*/
-- AlterTable
ALTER TABLE "CaravanPurchase" ALTER COLUMN "fiatAmount" SET DATA TYPE DECIMAL(20,2);

-- AlterTable
ALTER TABLE "Purchase" ALTER COLUMN "totalAmount" SET DATA TYPE DECIMAL(20,2);

-- AlterTable
ALTER TABLE "StoreItem" ALTER COLUMN "price" SET DATA TYPE DECIMAL(20,2);

-- AlterTable
ALTER TABLE "StoreItemBid" ALTER COLUMN "bid" SET DATA TYPE DECIMAL(20,2);

-- AlterTable
ALTER TABLE "StoreProduct" ALTER COLUMN "fiatAmount" SET DATA TYPE DECIMAL(20,2);

-- AlterTable
ALTER TABLE "TopUp" ALTER COLUMN "toAmount" SET DATA TYPE DECIMAL(20,0);

-- AlterTable
ALTER TABLE "TopupTransaction" ALTER COLUMN "fiatAmount" SET DATA TYPE DECIMAL(20,2),
ALTER COLUMN "toAmount" SET DATA TYPE DECIMAL(20,0);

-- AlterTable
ALTER TABLE "Wallet" ALTER COLUMN "usdBalance" DROP DEFAULT,
ALTER COLUMN "usdBalance" SET DATA TYPE DECIMAL(20,0),
ALTER COLUMN "pcsBalance" DROP DEFAULT,
ALTER COLUMN "pcsBalance" SET DATA TYPE DECIMAL(20,0);
