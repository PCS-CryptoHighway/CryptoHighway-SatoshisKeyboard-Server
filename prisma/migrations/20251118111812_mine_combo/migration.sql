-- CreateEnum
CREATE TYPE "ParticipantStatus" AS ENUM ('ACTIVE', 'LEFT', 'FINISHED');

-- AlterTable
ALTER TABLE "Participant" ADD COLUMN     "comboCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "finishedAt" TIMESTAMP(3),
ADD COLUMN     "lastMinedAt" TIMESTAMP(3),
ADD COLUMN     "leftAt" TIMESTAMP(3),
ADD COLUMN     "personalScore" INTEGER,
ADD COLUMN     "rankInRoom" INTEGER,
ADD COLUMN     "status" "ParticipantStatus" NOT NULL DEFAULT 'ACTIVE';
