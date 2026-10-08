-- SK (2.0) · Manipülasyon pozisyonu terminalle aynı klavye kuralı — KARAR 75 (b)
-- (dal `sk-manip-klavye`, 2026-10-08; `KARAR-NOTU-MINT-2026-10-08.md` › Server)
-- Pozisyon açılıştaki kuşanılmış klavyeyi (ya da `std-default` varsayılan
-- yuvayı) ve kapanış sebebini (`manual` · `liquidation` · `trial-ended`) taşır.
-- Bu göçten önce açılmış satırlarda ikisi de NULL kalır — geriye dönük değer
-- UYDURULMAZ. İndeks: deneme bitişi taraması (OPEN + klavyeli satırlar).
--
-- 🔒 YALNIZ EKLEME: mevcut tabloya NULL'lanabilir iki sütun + bir indeks.
--   Hiçbir sütun, değer, indeks silinmez ya da daraltılmaz; veri yazılmaz.
-- ⚠ Ad: orkestra göç defteri `…230000_sk_streak_gunler` → bu göç `20261012000000`.
-- ⚠ IDEMPOTENT (`IF NOT EXISTS`); `0_baseline` aynası aynı sütunları taşır.

ALTER TABLE "SkManipPosition" ADD COLUMN IF NOT EXISTS "keyboardId" TEXT;
ALTER TABLE "SkManipPosition" ADD COLUMN IF NOT EXISTS "closeReason" TEXT;
CREATE INDEX IF NOT EXISTS "SkManipPosition_status_keyboardId_idx" ON "SkManipPosition"("status", "keyboardId");
