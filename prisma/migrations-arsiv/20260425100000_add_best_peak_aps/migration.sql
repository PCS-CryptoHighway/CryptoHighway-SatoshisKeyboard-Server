-- Effort metriği: kullanıcının tüm zamanların en yüksek peak APS değeri.
-- Her Omegatsu tamamlandığında finalState.peak_aps ile karşılaştırılır, daha yüksekse güncellenir.

ALTER TABLE "UserMissionProgress" ADD COLUMN "bestPeakAps" DOUBLE PRECISION NOT NULL DEFAULT 0;
