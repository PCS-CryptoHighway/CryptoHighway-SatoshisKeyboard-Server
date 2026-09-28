-- SK (2.0) · M1-D · CryptoTerminal — h.30 tek defter, tek kural seti (2026-09-27)
-- Mimari: `M1D-MIMARI-NOTU.md` §3.2.
--
-- 🔒 YALNIZ EKLEME: iki yeni enum, mevcut iki enuma birer değer, `ActiveMission`a
--   19 boş-olabilir sütun (+ `rulesVersion` DEFAULT 'CH_13'), iki indeks ve bir
--   tekil indeks. Hiçbir sütun, değer, indeks silinmez ya da daraltılmaz; mevcut
--   satırlar `CH_13` olur ve 1.3 formülüyle yaşar (M9'da eski formülle kapanır).
--   Uçlar kapalı doğan `SK_TERMINAL_ENABLED` arkasındadır.
--
-- ⚠ TEKİL `(userId, clientKey)`: idempotent açılış. `clientKey` NULL olan eski
--   satırlar çakışmaz (Postgres'te NULL'lar birbirine eşit sayılmaz).
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).

DO $$ BEGIN
    CREATE TYPE "PositionRules" AS ENUM ('CH_13', 'SK_1');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkMode" AS ENUM ('FUN', 'RANKED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE "ActiveMissionCloseReason" ADD VALUE IF NOT EXISTS 'TRAILING_STOP';

ALTER TYPE "DeploymentSource" ADD VALUE IF NOT EXISTS 'SK_TERMINAL';

ALTER TABLE "ActiveMission"
ADD COLUMN IF NOT EXISTS "rulesVersion" "PositionRules" NOT NULL DEFAULT 'CH_13',
ADD COLUMN IF NOT EXISTS "skMode" "SkMode",
ADD COLUMN IF NOT EXISTS "keyboardRef" TEXT,
ADD COLUMN IF NOT EXISTS "trailPct" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "trailAnchor" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "feeSnapshot" JSONB,
ADD COLUMN IF NOT EXISTS "costOpenP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "costImpactP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "costSlipEntryP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "collateralP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "qty" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "costBorrowP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "costCloseP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "costSlipExitP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "payoutP1x" DECIMAL(36,6),
ADD COLUMN IF NOT EXISTS "signature" TEXT,
ADD COLUMN IF NOT EXISTS "signatureKeyId" TEXT,
ADD COLUMN IF NOT EXISTS "signatureVersion" TEXT,
ADD COLUMN IF NOT EXISTS "clientKey" TEXT;

CREATE INDEX IF NOT EXISTS "ActiveMission_userId_rulesVersion_status_idx" ON "ActiveMission"("userId", "rulesVersion", "status");
CREATE INDEX IF NOT EXISTS "ActiveMission_symbol_status_rulesVersion_idx" ON "ActiveMission"("symbol", "status", "rulesVersion");
CREATE UNIQUE INDEX IF NOT EXISTS "ActiveMission_userId_clientKey_key" ON "ActiveMission"("userId", "clientKey");
