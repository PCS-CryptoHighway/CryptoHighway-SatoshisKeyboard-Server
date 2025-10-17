/*
  Warnings:

  - The primary key for the `UserItem` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `quantity` on the `UserItem` table. All the data in the column will be lost.
  - Added the required column `description` to the `StoreItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `imageUrl` to the `StoreItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `name` to the `StoreItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userItemId` to the `StoreItem` table without a default value. This is not possible if the table is not empty.
  - The required column `id` was added to the `UserItem` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.

*/
-- CreateEnum
CREATE TYPE "StoreItemStatus" AS ENUM ('ACTIVE', 'SOLD', 'CANCELLED');

-- AlterTable
ALTER TABLE "StoreItem" ADD COLUMN     "description" TEXT NOT NULL,
ADD COLUMN     "imageUrl" TEXT NOT NULL,
ADD COLUMN     "name" TEXT NOT NULL,
ADD COLUMN     "soldAt" TIMESTAMP(3),
ADD COLUMN     "status" "StoreItemStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "userItemId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "UserItem" DROP CONSTRAINT "UserItem_pkey",
DROP COLUMN "quantity",
ADD COLUMN     "id" TEXT NOT NULL,
ADD CONSTRAINT "UserItem_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE INDEX "idx_storeitem_createdAt_id" ON "StoreItem"("createdAt", "id");

-- CreateIndex
CREATE INDEX "idx_storeitem_soldAt_id" ON "StoreItem"("soldAt", "id");

-- CreateIndex
CREATE INDEX "idx_storeitem_userItemId" ON "StoreItem"("userItemId");

-- CreateIndex
CREATE INDEX "idx_storeitem_seller_createdAt_id" ON "StoreItem"("sellerId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "idx_storeitem_status_createdAt_id" ON "StoreItem"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "idx_useritem_user_item" ON "UserItem"("userId", "itemId");

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
