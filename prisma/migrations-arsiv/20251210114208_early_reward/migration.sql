-- CreateEnum
CREATE TYPE "EarlyUserSegment" AS ENUM ('PREREG', 'GENERAL');

-- CreateTable
CREATE TABLE "EarlyUserReward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "segment" "EarlyUserSegment" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EarlyUserReward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EarlyUserReward_userId_key" ON "EarlyUserReward"("userId");

-- AddForeignKey
ALTER TABLE "EarlyUserReward" ADD CONSTRAINT "EarlyUserReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
