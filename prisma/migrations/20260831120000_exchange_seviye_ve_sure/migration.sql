-- K-1 · v3-exchange — SEVİYE ve SÜRE ilanda taşınır (2026-08-31).
--
-- BORÇ 2 (seviye kaybı): eski `listObject` satıcının `UserItem` satırını
-- SİLİYOR, `buyObject` alıcıya `level: 0` açıyordu ⇒ dövülmüş bir item
-- satıldığında TABAN item'a dönüyordu — oyuncunun emeği sessizce siliniyordu.
-- Transfer artık `transferUserItem` üzerinden geçtiği için seviye ZATEN
-- korunuyor; bu kolon ilanın NE OLDUĞUNU söyler (vitrin doğru çizsin diye).
--
-- BORÇ 3 (süresiz rehin): emanet KURULMADIĞI için item satıcıda kalıyor —
-- yani "geri verme" işi ortadan kalktı. Ama ilan süresiz asılı kalırsa,
-- satıcı item'ı başka yolla harcadığında HAYALETE döner. `expiresAt` onu
-- sessizce kapatır (`expireOverdueOrders`).
--
-- ⚠ İkisi de DEFAULT/NULLABLE: mevcut satırlar bozulmaz. Ve modül zaten
-- `LFA_ONLY_LAUNCH` arkasında (uçlar 404) ⇒ canlı veri YOK, göç risksiz.
ALTER TABLE "ExchangeOrder" ADD COLUMN "level" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ExchangeOrder" ADD COLUMN "expiresAt" TIMESTAMP(3);

-- Süre dolumu taraması `status` + `expiresAt` üzerinden yürür.
CREATE INDEX "ExchangeOrder_status_expiresAt_idx" ON "ExchangeOrder" ("status", "expiresAt");
