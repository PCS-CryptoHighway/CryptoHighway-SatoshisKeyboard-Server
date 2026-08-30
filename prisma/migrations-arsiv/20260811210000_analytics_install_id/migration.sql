-- N-17 (2026-08-11) — AnalyticsEvent.installId
--
-- `sessionId` süreç ömrüyle sınırlı; onunla "N kurulumun M'si oyuna ulaştı"
-- gibi bir ORAN hesaplanamaz (dönen oyuncu her açılışta yeni görünür).
-- `installId` cihazda kalıcı, hesapla ilişkisiz rastgele UUID — PII değil.
-- Nullable: mevcut satırlar ve eski istemciler bozulmaz.

ALTER TABLE "AnalyticsEvent" ADD COLUMN "installId" TEXT;

CREATE INDEX "AnalyticsEvent_installId_createdAt_idx"
  ON "AnalyticsEvent"("installId", "createdAt");
