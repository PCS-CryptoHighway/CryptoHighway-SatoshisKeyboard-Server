-- S1-h30 (2026-10-01) · Classic/Pro açılışı SK_1 kuralıyla — YALNIZ EKLEME, idempotent.
-- LongShortSheet'in trailing alanı: LIMIT emri dolana dek emir satırında durur.
ALTER TABLE "Deployment" ADD COLUMN IF NOT EXISTS "trailPct" DECIMAL(36,6);
