-- SK (2.0) · M4 bağları · S5-c' (dal `sk-m4-bag`, 2026-10-02)
-- Düello piyasa seçimi (kuyruk) + düelloda kuşanılmış klavyenin anlık görüntüsü.
--
-- 🔒 YALNIZ EKLEME: iki mevcut tabloya boş-olabilir sütunlar. Hiçbir sütun,
--   değer, indeks silinmez ya da daraltılmaz; veri yazılmaz. Eski satırlar
--   null kalır (null piyasa = sunucu rotasyonu; null batarya = K1 sabiti).
-- ⚠ Ad: S2-b' `20261011120000` · S2-k `…130000` · ajan `…140000` · sosyal
--   `…150000` · Train `…160000` · S5-a' `…170000` → bu göç `20261011180000`.
-- ⚠ IDEMPOTENT: repo kalıbı (`ADD COLUMN IF NOT EXISTS`); yeni tablo yok →
--   `0_baseline` aynası gerekmez (kurulum-tabani kapısı yalnız modelleri sayar).

ALTER TABLE "SkArenaQueue" ADD COLUMN IF NOT EXISTS "market" TEXT;

ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "aTier" TEXT;
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "aPlus" INTEGER;
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "aLeverage" DECIMAL(6,2);
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "aBatteryGold" INTEGER;
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "bTier" TEXT;
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "bPlus" INTEGER;
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "bLeverage" DECIMAL(6,2);
ALTER TABLE "SkDuel" ADD COLUMN IF NOT EXISTS "bBatteryGold" INTEGER;
