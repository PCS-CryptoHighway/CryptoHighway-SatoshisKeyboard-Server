-- Veteran yaldızlama (Ryu Etkisi) — additive.
-- masteryCount: item takılıyken tamamlanan Omegatsu chain sayısı (kozmetik);
-- gildedAt: eşik aşımında kalıcı yaldız. Satın alınamaz, yalnız kullanımla.

-- AlterTable
ALTER TABLE "UserItem" ADD COLUMN "masteryCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "UserItem" ADD COLUMN "gildedAt" TIMESTAMP(3);
