-- ActiveMission: server-authoritative TP/SL tetik seviyeleri.
-- Additive, nullable, DEFAULT YOK, backfill YOK ⇒ mevcut satırların davranışı
-- BİT-BİREBİR aynı kalır (hepsi NULL = "kurulmadı"; 0 ile karıştırılamaz).
--
-- Elle yazıldı (shadow-db bozuk). Idempotent. UYGULANMADI.
--
-- Precision `deploymentIndex` / `closePrice` ile BİREBİR aynı: farklı bir
-- precision, bant hesabıyla saklanan değer arasında yuvarlama uyuşmazlığı
-- üretirdi.
--
-- PostgreSQL'de DEFAULT'suz nullable kolon eklemek yalnız katalog yazımıdır:
-- tablo rewrite yok, uzun kilit yok.
--
-- DEPLOY SIRASI ZORUNLU: migration ÖNCE (kolonlar NULL, hiçbir kod okumuyor)
-- → backend SONRA → iOS EN SON. Ters sıra "yeni backend + eski kolon" ⇒ her
-- findMany patlar.

ALTER TABLE "ActiveMission" ADD COLUMN IF NOT EXISTS "takeProfit" DECIMAL(36,6);
ALTER TABLE "ActiveMission" ADD COLUMN IF NOT EXISTS "stopLoss"   DECIMAL(36,6);
