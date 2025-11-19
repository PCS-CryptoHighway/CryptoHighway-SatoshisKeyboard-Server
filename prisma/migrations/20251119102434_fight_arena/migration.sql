-- CreateEnum
CREATE TYPE "FightArenaStatus" AS ENUM ('ACTIVE', 'RUNNING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FightArenaParticipantStatus" AS ENUM ('JOINED', 'READY', 'ELIMINATED', 'QUIT', 'WINNER');

-- CreateTable
CREATE TABLE "FightArena" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "status" "FightArenaStatus" NOT NULL DEFAULT 'ACTIVE',
    "hostId" TEXT NOT NULL,
    "winnerId" TEXT,
    "slotCount" INTEGER NOT NULL DEFAULT 6,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FightArena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FightArenaParticipant" (
    "id" TEXT NOT NULL,
    "fightArenaId" TEXT NOT NULL,
    "actorNumber" INTEGER NOT NULL DEFAULT 0,
    "userId" TEXT NOT NULL,
    "status" "FightArenaParticipantStatus" NOT NULL DEFAULT 'JOINED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FightArenaParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FightArena_status_idx" ON "FightArena"("status");

-- CreateIndex
CREATE INDEX "FightArena_winnerId_idx" ON "FightArena"("winnerId");

-- CreateIndex
CREATE INDEX "FightArena_symbol_status_idx" ON "FightArena"("symbol", "status");

-- CreateIndex
CREATE UNIQUE INDEX "FightArenaParticipant_fightArenaId_userId_key" ON "FightArenaParticipant"("fightArenaId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "FightArenaParticipant_fightArenaId_actorNumber_key" ON "FightArenaParticipant"("fightArenaId", "actorNumber");

-- AddForeignKey
ALTER TABLE "FightArena" ADD CONSTRAINT "FightArena_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArena" ADD CONSTRAINT "FightArena_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArenaParticipant" ADD CONSTRAINT "FightArenaParticipant_fightArenaId_fkey" FOREIGN KEY ("fightArenaId") REFERENCES "FightArena"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArenaParticipant" ADD CONSTRAINT "FightArenaParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
