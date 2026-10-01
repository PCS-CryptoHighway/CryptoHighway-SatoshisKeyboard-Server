-- S1-h30 (2026-10-01) · Classic/Pro açılışı SK_1 kuralıyla — YALNIZ EKLEME, idempotent.
-- Ad: `sk_m5` (S6-c) `20261010120000` damgasını aldı; aynı damga YASAK (09-29 olayı) → 20261010150000.
-- LongShortSheet'in trailing alanı: LIMIT emri dolana dek emir satırında durur.
ALTER TABLE "Deployment" ADD COLUMN IF NOT EXISTS "trailPct" DECIMAL(36,6);
