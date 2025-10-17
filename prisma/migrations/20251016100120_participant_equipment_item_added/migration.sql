/*
  Warnings:

  - You are about to drop the column `itemId` on the `ParticipantEquipmentItem` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[participantId,userItemId]` on the table `ParticipantEquipmentItem` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `userItemId` to the `ParticipantEquipmentItem` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "ParticipantEquipmentItem" DROP CONSTRAINT "ParticipantEquipmentItem_itemId_fkey";

-- DropIndex
DROP INDEX "ParticipantEquipmentItem_participantId_itemId_key";

-- AlterTable
ALTER TABLE "ParticipantEquipmentItem" DROP COLUMN "itemId",
ADD COLUMN     "userItemId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "ParticipantEquipmentItem_participantId_userItemId_key" ON "ParticipantEquipmentItem"("participantId", "userItemId");

-- AddForeignKey
ALTER TABLE "ParticipantEquipmentItem" ADD CONSTRAINT "ParticipantEquipmentItem_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
