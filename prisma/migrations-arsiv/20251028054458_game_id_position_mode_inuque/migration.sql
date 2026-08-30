/*
  Warnings:

  - A unique constraint covering the columns `[gameId]` on the table `LeaderboardConfig` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[positionMode]` on the table `LeaderboardConfig` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardConfig_gameId_key" ON "LeaderboardConfig"("gameId");

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardConfig_positionMode_key" ON "LeaderboardConfig"("positionMode");

-- CreateIndex
CREATE INDEX "LeaderboardConfig_gameId_idx" ON "LeaderboardConfig"("gameId");

-- AddForeignKey
ALTER TABLE "LeaderboardConfig" ADD CONSTRAINT "LeaderboardConfig_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE SET NULL ON UPDATE CASCADE;
