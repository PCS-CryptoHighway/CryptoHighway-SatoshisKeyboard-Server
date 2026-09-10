-- SALUTE (Tanıklık) — Order Feed'in tek oyuncu fiili.
-- Kota LFA'dan türer (LfaLeaderboard DAILY playCount); para/puan ÜRETMEZ.
-- İki yapısal kapı: aynı ana iki kez tanıklık YOK + günlük kota slot'la kilitli.
-- IF NOT EXISTS (M-2 sözleşmesi, 2026-09-11): tablo taze zincirde 0_baseline'dan
-- doğar; bu göç MEVCUT veritabanları içindir ve orada no-op olmak zorundadır.
CREATE TABLE IF NOT EXISTS "OrderSalute" (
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

CREATE UNIQUE INDEX IF NOT EXISTS "OrderSalute_feedEventId_fromUserId_key" ON "OrderSalute"("feedEventId", "fromUserId");
CREATE UNIQUE INDEX IF NOT EXISTS "OrderSalute_fromUserId_dayKeyUtc_slot_key" ON "OrderSalute"("fromUserId", "dayKeyUtc", "slot");
CREATE INDEX IF NOT EXISTS "OrderSalute_feedEventId_idx" ON "OrderSalute"("feedEventId");
CREATE INDEX IF NOT EXISTS "OrderSalute_toUserId_createdAt_idx" ON "OrderSalute"("toUserId", "createdAt");
