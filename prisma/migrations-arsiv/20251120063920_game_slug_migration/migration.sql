/*
  Warnings:

  - A unique constraint covering the columns `[slug]` on the table `Game` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "MergefallStatus" AS ENUM ('ACTIVE', 'FINISHED', 'CANCELLED');

-- AlterTable
ALTER TABLE "FightArena" ADD COLUMN     "gameId" TEXT;

-- AlterTable
ALTER TABLE "Game" ADD COLUMN     "slug" TEXT;

-- CreateTable
CREATE TABLE "Mergefall" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "status" "MergefallStatus" NOT NULL DEFAULT 'ACTIVE',
    "userId" TEXT NOT NULL,
    "score" INTEGER NOT NULL DEFAULT 0,
    "scoreSnapshot" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "Mergefall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Mergefall_userId_status_idx" ON "Mergefall"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Game_slug_key" ON "Game"("slug");

-- AddForeignKey
ALTER TABLE "FightArena" ADD CONSTRAINT "FightArena_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mergefall" ADD CONSTRAINT "Mergefall_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mergefall" ADD CONSTRAINT "Mergefall_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
