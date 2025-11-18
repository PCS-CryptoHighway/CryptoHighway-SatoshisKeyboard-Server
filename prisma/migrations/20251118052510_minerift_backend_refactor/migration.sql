/*
  Warnings:

  - You are about to drop the column `roomId` on the `Participant` table. All the data in the column will be lost.
  - You are about to drop the `Match` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[photonRoomId,userId]` on the table `Participant` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[photonRoomId,actorNumber]` on the table `Participant` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[originalTransactionId]` on the table `UserSubscription` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `actorNumber` to the `Participant` table without a default value. This is not possible if the table is not empty.
  - Added the required column `photonRoomId` to the `Participant` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Match" DROP CONSTRAINT "Match_roomId_fkey";

-- DropForeignKey
ALTER TABLE "Participant" DROP CONSTRAINT "Participant_roomId_fkey";

-- DropIndex
DROP INDEX "Participant_roomId_userId_key";

-- AlterTable
ALTER TABLE "Participant" DROP COLUMN "roomId",
ADD COLUMN     "actorNumber" INTEGER NOT NULL,
ADD COLUMN     "photonRoomId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "finishedAt" TIMESTAMP(3),
ADD COLUMN     "runningAt" TIMESTAMP(3),
ADD COLUMN     "score" INTEGER;

-- DropTable
DROP TABLE "Match";

-- DropEnum
DROP TYPE "MatchStatus";

-- CreateIndex
CREATE UNIQUE INDEX "Participant_photonRoomId_userId_key" ON "Participant"("photonRoomId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_photonRoomId_actorNumber_key" ON "Participant"("photonRoomId", "actorNumber");

-- CreateIndex
CREATE UNIQUE INDEX "UserSubscription_originalTransactionId_key" ON "UserSubscription"("originalTransactionId");

-- AddForeignKey
ALTER TABLE "Participant" ADD CONSTRAINT "Participant_photonRoomId_fkey" FOREIGN KEY ("photonRoomId") REFERENCES "Room"("photonRoomId") ON DELETE CASCADE ON UPDATE CASCADE;
