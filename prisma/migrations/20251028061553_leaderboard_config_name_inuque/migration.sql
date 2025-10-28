/*
  Warnings:

  - A unique constraint covering the columns `[name]` on the table `LeaderboardConfig` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardConfig_name_key" ON "LeaderboardConfig"("name");
