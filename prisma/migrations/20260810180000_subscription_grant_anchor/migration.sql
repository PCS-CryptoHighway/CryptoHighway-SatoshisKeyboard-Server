-- Lapse sonrası yeniden abonelikte aylık grant sayacının çapası.
-- NULL = startsAt kullanılır (mevcut satırların davranışı değişmez).
ALTER TABLE "UserSubscription" ADD COLUMN "grantAnchorAt" TIMESTAMP(3);
