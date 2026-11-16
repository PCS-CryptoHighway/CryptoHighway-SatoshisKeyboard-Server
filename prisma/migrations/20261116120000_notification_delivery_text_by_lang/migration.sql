-- X309 · zil dili (dal `sk-x309-zil-dili`, 2026-11-16) · DERSLER KARAR 166 K1
-- Zil satırı metni iki dilde: `{ "en": {title, body}, "tr": {title, body} }`.
-- Oyuncu listesi (`GET /users/:id/notifications`) okuyanın diline göre seçer
-- (`req.locale`); alan boşsa saklı `title / body` döner (yanıt biçimi aynı).
--
-- 🔒 YALNIZ EKLEME: mevcut tabloya nullable tek sütun. Hiçbir sütun, değer,
--   indeks silinmez ya da daraltılmaz; veri yazılmaz. İnişten önceki satırlar
--   NULL kalır (geri doldurma yok, KARAR 166 «Sınır»).
-- ⚠ IDEMPOTENT (`ADD COLUMN IF NOT EXISTS`); `0_baseline` aynası aynı sütunu taşır.

ALTER TABLE "NotificationDelivery" ADD COLUMN IF NOT EXISTS "textByLang" JSONB;
