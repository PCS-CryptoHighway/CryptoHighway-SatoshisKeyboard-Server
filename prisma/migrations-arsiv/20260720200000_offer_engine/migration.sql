-- Dalga 9 (FAZ-1 offer-engine v1) — additive; elle yazıldı (shadow-db bozuk).

CREATE TABLE "OfferTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "line" TEXT,
    "payloadJson" JSONB,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "windowHours" INTEGER,
    "segmentJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OfferTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OfferTemplate_code_key" ON "OfferTemplate"("code");

CREATE TABLE "UserOfferState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "firstShownAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastShownAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "impressions" INTEGER NOT NULL DEFAULT 1,
    "endsAt" TIMESTAMP(3),
    "purchasedAt" TIMESTAMP(3),
    CONSTRAINT "UserOfferState_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserOfferState_userId_templateId_key" ON "UserOfferState"("userId", "templateId");
CREATE INDEX "UserOfferState_userId_idx" ON "UserOfferState"("userId");
ALTER TABLE "UserOfferState" ADD CONSTRAINT "UserOfferState_templateId_fkey"
    FOREIGN KEY ("templateId") REFERENCES "OfferTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "OfferEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateCode" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OfferEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OfferEvent_userId_createdAt_idx" ON "OfferEvent"("userId", "createdAt");
CREATE INDEX "OfferEvent_templateCode_type_idx" ON "OfferEvent"("templateCode", "type");
