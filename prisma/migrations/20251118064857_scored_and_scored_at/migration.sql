-- AlterEnum
ALTER TYPE "RoomStatus" ADD VALUE 'SCORED';

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "scoredAt" TIMESTAMP(3);
