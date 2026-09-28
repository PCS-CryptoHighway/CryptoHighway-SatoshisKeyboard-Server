-- M1-D S1-c (2026-09-27) · YALNIZ EKLER (not §3.2, `schema_add_only`).
-- SK_1 manuel kapanışının idempotent anahtarı. "Hepsini kapat" ve gözcü
-- satırı anahtarsız (null) kapatır; terminal ucu aynı anahtarla gelen
-- tekrarı 200, başka yolun kapanışını 409 POSITION_STATE_CHANGED yanıtlar.
ALTER TABLE "ActiveMission" ADD COLUMN IF NOT EXISTS "closeClientKey" TEXT;
