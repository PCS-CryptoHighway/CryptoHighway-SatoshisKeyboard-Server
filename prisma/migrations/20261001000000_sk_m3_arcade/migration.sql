-- SK (2.0) · M3 · S4-A · arcade genişleme: 22 havuz + D1 iade (2026-09-28)
--
-- 🔒 YALNIZ EKLEME (M3-MIMARI-NOTU §3 · // M3-A): mevcut iki tabloya birer
--   varsayılanlı kolon + bir indeks. Hiçbir satır değişmez, hiçbir kolon
--   düşmez. Eski `BTC-60s-<lockAt>` tur satırları `poolId = 'BTC-1m'` ile
--   okunmaya devam eder.
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS`).
-- ⚠ YALNIZ TEST DB'YE uygulanır; dev DB birleşmeden sonra (Reader), üretim M9.

ALTER TABLE "SkArcadeRound" ADD COLUMN IF NOT EXISTS "poolId" TEXT NOT NULL DEFAULT 'BTC-1m';

CREATE INDEX IF NOT EXISTS "SkArcadeRound_poolId_status_lockAt_idx" ON "SkArcadeRound"("poolId", "status", "lockAt");

ALTER TABLE "SkArcadeEntry" ADD COLUMN IF NOT EXISTS "refundedGold" BOOLEAN NOT NULL DEFAULT false;
