-- SK (2.0) · Craft KEYS kulvarları kaynağı (dal `sk-craft-kulvar`, 2026-10-02)
-- Kesim kaydına pencere içindeki kapanmış Ranked işlem sayısı (prototip
-- `CutoffRecord.craftTrades`; bugüne dek sabit 0 yazılıyordu).
--
-- 🔒 YALNIZ EKLEME: mevcut tabloya varsayılanlı tek sütun. Hiçbir sütun,
--   değer, indeks silinmez ya da daraltılmaz; veri yazılmaz. Eski satırlar 0
--   kalır (Craft kaynağı yokken giren yoktu).
-- ⚠ Ad: orkestra göç defteri `…200000_sk_royale_klavye` → bu göç `20261011210000`.
-- ⚠ IDEMPOTENT (`ADD COLUMN IF NOT EXISTS`); `0_baseline` aynası aynı sütunu taşır.

ALTER TABLE "SkCutoff" ADD COLUMN IF NOT EXISTS "craftTrades" INTEGER NOT NULL DEFAULT 0;
