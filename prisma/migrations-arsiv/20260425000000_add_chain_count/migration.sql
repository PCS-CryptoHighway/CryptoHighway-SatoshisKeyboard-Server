-- Chain Completed counter — streak boyunca tamamlanan Omegatsu sayısı
-- Streak bozulduğunda 1'e reset (yeni günün ilk chain'i sayılmaya başlar)
-- Default 0: mevcut kullanıcılar ilk Omegatsu'larında 1'den başlar

ALTER TABLE "UserMissionProgress" ADD COLUMN "currentChainCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "UserMissionProgress" ADD COLUMN "longestChainCount" INTEGER NOT NULL DEFAULT 0;
