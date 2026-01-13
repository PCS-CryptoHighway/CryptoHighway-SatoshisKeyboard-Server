-- CreateTable
CREATE TABLE "UserItemEquipment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "gameSlug" TEXT NOT NULL,
    "slot" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserItemEquipment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserItemEquipment_userId_gameSlug_idx" ON "UserItemEquipment"("userId", "gameSlug");

-- CreateIndex
CREATE UNIQUE INDEX "UserItemEquipment_userId_gameSlug_slot_key" ON "UserItemEquipment"("userId", "gameSlug", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "UserItemEquipment_userItemId_gameSlug_key" ON "UserItemEquipment"("userItemId", "gameSlug");

-- AddForeignKey
ALTER TABLE "UserItemEquipment" ADD CONSTRAINT "UserItemEquipment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserItemEquipment" ADD CONSTRAINT "UserItemEquipment_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
