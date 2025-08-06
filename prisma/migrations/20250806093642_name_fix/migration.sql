/*
  Warnings:

  - You are about to drop the column `game_code` on the `Game` table. All the data in the column will be lost.
  - You are about to drop the column `image_url` on the `Item` table. All the data in the column will be lost.
  - You are about to drop the column `item_code` on the `Item` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[gameCode]` on the table `Game` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[itemCode]` on the table `Item` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `gameCode` to the `Game` table without a default value. This is not possible if the table is not empty.
  - Added the required column `imageUrl` to the `Item` table without a default value. This is not possible if the table is not empty.
  - Added the required column `itemCode` to the `Item` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "Game_game_code_key";

-- DropIndex
DROP INDEX "Item_item_code_key";

-- AlterTable
ALTER TABLE "Game" DROP COLUMN "game_code",
ADD COLUMN     "gameCode" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Item" DROP COLUMN "image_url",
DROP COLUMN "item_code",
ADD COLUMN     "imageUrl" TEXT NOT NULL,
ADD COLUMN     "itemCode" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "Wallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "usdBalance" DOUBLE PRECISION NOT NULL,
    "pcsBalance" DOUBLE PRECISION NOT NULL,
    "solanaWalletAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_userId_key" ON "Wallet"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_solanaWalletAddress_key" ON "Wallet"("solanaWalletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "Game_gameCode_key" ON "Game"("gameCode");

-- CreateIndex
CREATE UNIQUE INDEX "Item_itemCode_key" ON "Item"("itemCode");

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
