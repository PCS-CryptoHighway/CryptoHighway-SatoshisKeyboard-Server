/*
  Warnings:

  - You are about to drop the `_ParticipantToUserItem` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "_ParticipantToUserItem" DROP CONSTRAINT "_ParticipantToUserItem_A_fkey";

-- DropForeignKey
ALTER TABLE "_ParticipantToUserItem" DROP CONSTRAINT "_ParticipantToUserItem_B_fkey";

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "gameId" TEXT;

-- DropTable
DROP TABLE "_ParticipantToUserItem";

-- CreateTable
CREATE TABLE "ParticipantEquipmentItem" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParticipantEquipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ParticipantEquipmentItem_participantId_itemId_key" ON "ParticipantEquipmentItem"("participantId", "itemId");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipantEquipmentItem" ADD CONSTRAINT "ParticipantEquipmentItem_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipantEquipmentItem" ADD CONSTRAINT "ParticipantEquipmentItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
