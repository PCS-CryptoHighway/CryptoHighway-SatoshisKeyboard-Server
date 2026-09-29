-- M4 · S5-a (sk-lfk, 2026-09-29) — YALNIZ EKLEME, idempotent.
-- SkLfkRun: koşu başı loadout görüntüsü + sunucu replay özeti.
-- SkFocusSession: seans başı loadout görüntüsü + güç kaydı + bitiş özeti.
ALTER TABLE "SkLfkRun" ADD COLUMN IF NOT EXISTS "loadoutJson" JSONB;
ALTER TABLE "SkLfkRun" ADD COLUMN IF NOT EXISTS "resultJson" JSONB;
ALTER TABLE "SkFocusSession" ADD COLUMN IF NOT EXISTS "loadoutJson" JSONB;
ALTER TABLE "SkFocusSession" ADD COLUMN IF NOT EXISTS "powersJson" JSONB;
ALTER TABLE "SkFocusSession" ADD COLUMN IF NOT EXISTS "resultJson" JSONB;
