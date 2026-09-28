-- SK (2.0) · M3-S4-D · perps akışı + şeffaflık (2026-09-28)
--
-- 🔒 YALNIZ EKLEME: bir yeni tablo + tekil indeks. Mevcut hiçbir tabloya
--   kolon eklenmez, hiçbir satır değişmez. Perps akışı tablo AÇMAZ
--   (`ActiveMission` SK_1 satırlarını okur). Uçlar kapalı doğan
--   `SK_FLOW_ENABLED` / `SK_TRANSPARENCY_ENABLED` arkasındadır.
--
-- ⚠ GÜN BAŞINA TEK SATIR: `SkTreasuryDaily_day_key` — rollup iki kez koşsa
--   da tek satır (upsert), yarışı veritabanı keser.
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS`). Zaman damgası
--   `2026100<dilim sırası>` (M3-MIMARI-NOTU §8: A → B → arcade → events →
--   piyasa → AKIŞ (6) → büyüme).

CREATE TABLE IF NOT EXISTS "SkTreasuryDaily" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "rows" INTEGER NOT NULL,
    "netP1x" DECIMAL(36,6) NOT NULL,
    "mintedP1x" DECIMAL(36,6) NOT NULL,
    "burnedP1x" DECIMAL(36,6) NOT NULL,
    "arcadeStakedP1x" DECIMAL(36,6) NOT NULL,
    "arcadePaidP1x" DECIMAL(36,6) NOT NULL,
    "arcadeRefundedP1x" DECIMAL(36,6) NOT NULL,
    "positionMarginP1x" DECIMAL(36,6) NOT NULL,
    "positionPaidP1x" DECIMAL(36,6) NOT NULL,
    "eventStakedP1x" DECIMAL(36,6) NOT NULL,
    "eventPaidP1x" DECIMAL(36,6) NOT NULL,
    "launchFeesP1x" DECIMAL(36,6) NOT NULL,
    "keysMintedUnits" BIGINT,
    "h2oPaid" DECIMAL(36,6) NOT NULL,
    "goldPaid" INTEGER NOT NULL,
    "byKind" JSONB NOT NULL,
    "signature" TEXT,
    "signatureKeyId" TEXT,
    "signatureVersion" TEXT,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTreasuryDaily_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkTreasuryDaily_day_key" ON "SkTreasuryDaily"("day");
