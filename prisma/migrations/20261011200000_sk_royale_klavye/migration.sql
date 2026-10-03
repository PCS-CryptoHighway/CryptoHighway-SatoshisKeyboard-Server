-- SK (2.0) · M4 · LFK/Arena/Royale uçları (dal `sk-lfk-uclar`, 2026-10-02)
-- Royale koltuğunda kuşanılmış klavyenin anlık görüntüsü (düellonun
-- `SkDuel.{a,b}{Tier,Plus,Leverage,BatteryGold}` kuralıyla aynı) + düello ve
-- royale anlık görüntüsüne klavyenin KİMLİĞİ (odak `SkFocusSession.keyboardId`
-- ile aynı: FK'siz TEXT) — maç pozisyonunun `keyboard`u maça götürülen klavye.
--
-- 🔒 YALNIZ EKLEME: mevcut tabloya boş-olabilir sütunlar. Hiçbir sütun,
--   değer, indeks silinmez ya da daraltılmaz; veri yazılmaz. Eski koltuklar
--   null kalır (null kaldıraç = Fun 1,0×; null batarya = K1 sabiti).
-- ⚠ Ad: S5-a' `…170000` · S5-c' `…180000` · efsane kaybı `…190000` → bu göç `20261011200000`.
-- ⚠ IDEMPOTENT: repo kalıbı (`ADD COLUMN IF NOT EXISTS`); yeni tablo yok →
--   `0_baseline` aynası gerekmez.

ALTER TABLE "SkRoyaleSeat" ADD COLUMN IF NOT EXISTS "tier" TEXT;
ALTER TABLE "SkRoyaleSeat" ADD COLUMN IF NOT EXISTS "plus" INTEGER;
ALTER TABLE "SkRoyaleSeat" ADD COLUMN IF NOT EXISTS "leverage" DECIMAL(6,2);
ALTER TABLE "SkRoyaleSeat" ADD COLUMN IF NOT EXISTS "batteryGold" INTEGER;
ALTER TABLE "SkRoyaleSeat" ADD COLUMN IF NOT EXISTS "keyboardId" TEXT;

ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "aKeyboardId" TEXT;
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "bKeyboardId" TEXT;
