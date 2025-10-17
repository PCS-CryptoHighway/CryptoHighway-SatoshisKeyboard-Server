/*
  Warnings:

  - A unique constraint covering the columns `[saltLookup]` on the table `ApiKey` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "maxPlayers" INTEGER NOT NULL DEFAULT 4;

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_saltLookup_key" ON "ApiKey"("saltLookup");
