-- FAZ-4 — CaravanItem event etiketi (event-tagged packs). Additive; idempotent.

ALTER TABLE "CaravanItem" ADD COLUMN IF NOT EXISTS "liveEventId" TEXT;
CREATE INDEX IF NOT EXISTS "CaravanItem_liveEventId_idx" ON "CaravanItem"("liveEventId");

DO $$ BEGIN
  ALTER TABLE "CaravanItem"
    ADD CONSTRAINT "CaravanItem_liveEventId_fkey"
    FOREIGN KEY ("liveEventId") REFERENCES "LiveEvent"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
