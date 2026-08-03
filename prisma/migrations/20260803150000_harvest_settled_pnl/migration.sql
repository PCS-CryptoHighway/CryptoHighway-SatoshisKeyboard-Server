-- HARVEST ÇİFT ÖDEME DELİĞİ — AYRI iş kalemi (TP/SL ile karıştırılmaz).
--
-- `harvestOpenProfits` OPEN pozisyonun TÜM kârını öder, `deploymentIndex`'i
-- düşürmez ve ödediği tutarı hiçbir yere yazmaz. Pozisyon sonradan kapanınca
-- `closeActiveMission` AYNI `deploymentIndex`'ten AYNI kârı yeniden hesaplar
-- ve TEKRAR öder. `actioned = false` kapısı sayesinde pozisyon başına tam bir
-- kez ikilenir — yine de yoktan para basmadır.
--
-- `settledP1x` = harvest ile ÖNCEDEN ödenmiş kâr. Kapanışta düşülür.
-- Geçmiş satırlar 0 kalır: harvest anındaki fiyat kayıtlı olmadığı için geri
-- hesaplanamaz, tahmin EDİLMEZ. Bu satırlar tarihsel sızıntıyı taşımaya devam
-- eder, bundan sonrası doğrudur.
--
-- Elle yazıldı (shadow-db bozuk). Idempotent. UYGULANMADI.

ALTER TABLE "ActiveMission"
  ADD COLUMN IF NOT EXISTS "settledP1x" DECIMAL(36,6) NOT NULL DEFAULT 0;
