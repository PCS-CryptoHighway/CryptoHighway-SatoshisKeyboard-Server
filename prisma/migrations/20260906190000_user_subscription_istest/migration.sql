-- 0.18 — ABONELİKTE CANLILIK KOLONU
--
-- `Purchase.isTest` ile aynı anlam: satır SANDBOX mı, CANLI mı.
-- Sağlayıcı adaptörü değeri zaten hesaplıyordu; abonelik yolu düşürüyordu.
-- `NULL` = kolondan önce doğmuş satır; geriye dönük TAHMİNLE doldurulmaz.
--
-- ⚠ M-2 SÖZLEŞMESİ: aynı kolon `0_baseline/migration.sql` içine de yazıldı.
-- Bu artımlı göç IDEMPOTENT olmalı — taze kurulumda baseline zaten eklemiş
-- olur ve `ADD COLUMN` ikinci kez patlardı.
ALTER TABLE "UserSubscription" ADD COLUMN IF NOT EXISTS "isTest" BOOLEAN;
