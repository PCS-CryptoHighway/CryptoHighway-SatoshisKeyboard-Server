-- ÖDEMENİN GERÇEK TUTARI (2026-08-21)
-- Apple `JWSTransactionDecodedPayload.price` (milliunit) + `currency` ALANLARINI
-- işlem başına gönderiyor; bu sütunlar olmadığı için tutar ATILIYORDU ve MRR/LTV
-- katalog fiyatından TAHMİN ediliyordu (storefront farkı + yükseltmenin orantılı
-- tutarı görünmüyordu).
--
-- ADDITIVE ve NULLABLE: mevcut satırlar NULL kalır — "bilinmiyor", sıfır DEĞİL.
-- Geriye dönük veri YAZILMAZ: tarihsel tutar elimizde yok ve katalog fiyatıyla
-- doldurmak, tahmini ölçüm gibi göstermek olurdu.
ALTER TABLE "SubscriptionGrantLog" ADD COLUMN IF NOT EXISTS "priceMilliunits" INTEGER;
ALTER TABLE "SubscriptionGrantLog" ADD COLUMN IF NOT EXISTS "priceCurrency" TEXT;
