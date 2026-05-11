-- AlterTable
-- Add nullable keyboardLevel snapshot to ActiveMission. Stores the actual
-- (uncapped) keyboard internal level at position creation time so the
-- display can derive correct tier+level without reverse-deriving from the
-- (possibly cap-clamped) leverage value. Legacy positions remain NULL —
-- UI falls back to plain "Nx Long/Short" instead of fabricating a tier.
ALTER TABLE "ActiveMission" ADD COLUMN "keyboardLevel" INTEGER;
