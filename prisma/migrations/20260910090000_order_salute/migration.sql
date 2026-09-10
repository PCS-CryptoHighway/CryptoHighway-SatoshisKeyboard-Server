-- SALUTE (Tanıklık) — Order Feed'in tek oyuncu fiili.
-- Kota LFA'dan türer (LfaLeaderboard DAILY playCount); para/puan ÜRETMEZ.
-- İki yapısal kapı: aynı ana iki kez tanıklık YOK + günlük kota slot'la kilitli.
CREATE TABLE "OrderSalute" (
    "id" TEXT NOT NULL,
    "feedEventId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "slot" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderSalute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderSalute_feedEventId_fromUserId_key" ON "OrderSalute"("feedEventId", "fromUserId");
CREATE UNIQUE INDEX "OrderSalute_fromUserId_dayKeyUtc_slot_key" ON "OrderSalute"("fromUserId", "dayKeyUtc", "slot");
CREATE INDEX "OrderSalute_feedEventId_idx" ON "OrderSalute"("feedEventId");
CREATE INDEX "OrderSalute_toUserId_createdAt_idx" ON "OrderSalute"("toUserId", "createdAt");
