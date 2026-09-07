-- 10.4 · Apple 1.2 eylem yarısı: sohbet susturma (geri alınabilir, tarihli).
-- IF NOT EXISTS: göç iki kez koşarsa düşmez (M-2 dersi).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "chatBannedUntil" TIMESTAMP(3);
