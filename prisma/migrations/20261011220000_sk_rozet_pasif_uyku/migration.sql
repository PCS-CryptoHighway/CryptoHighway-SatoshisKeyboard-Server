-- SK (2.0) · Rozet pasifi uyku işareti — KARAR 67 (dal `sk-u1u5-ekonomi`, 2026-10-08)
-- Sahip olunmayan eşyadan seçilmiş rozet pasifi SİLİNMEZ, UYUR (etki 0).
-- Oyuncuya bunu BİR KEZ bildirmek için işaret: bildirim atıldığı an yazılır,
-- kopya yeniden edinilip pasif uyanınca NULL'a döner (sonraki kayıp yeniden
-- bir kez bildirir). Bildirimin kendisi `NotificationDelivery`de (zil).
--
-- 🔒 YALNIZ EKLEME: mevcut tabloya NULL'lanabilir tek sütun. Hiçbir sütun,
--   değer, indeks silinmez ya da daraltılmaz; veri yazılmaz.
-- ⚠ Ad: orkestra göç defteri `…210000_sk_craft_kulvar` → bu göç `20261011220000`.
-- ⚠ IDEMPOTENT (`ADD COLUMN IF NOT EXISTS`); `0_baseline` aynası aynı sütunu taşır.

ALTER TABLE "UserBadge" ADD COLUMN IF NOT EXISTS "dormantNoticedAt" TIMESTAMP(3);
