/*
  Warnings:

  - A unique constraint covering the columns `[userId,itemId,level]` on the table `UserItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "UserItem_userId_itemId_key";

-- AlterTable
ALTER TABLE "UserItem" ADD COLUMN     "level" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "UserItem_userId_itemId_level_key" ON "UserItem"("userId", "itemId", "level");
