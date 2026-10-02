-- S2-b' · terminal ↔ kuşanılmış klavye + Fun tahtası gerçeği (2026-10-01)
-- YALNIZ EKLEME (`schema_add_only`): enum değeri, boş-olabilir sütun, yeni tablo.
-- Veri göçü yok; var olan satırların hiçbiri değişmez.

-- (1) Deneme klavyesi EMBER olunca açık SK_1 pozisyonunun kapanış sebebi
--     (prototip `trial-ended`, `TradeHistory.tsx:17`).
ALTER TYPE "ActiveMissionCloseReason" ADD VALUE IF NOT EXISTS 'TRIAL_ENDED';

-- (2) First Strike imzalı kayda girer: terminalle aynı kanon V2 + Ed25519.
--     Anahtar yoksa üçü null (K4); M1-C'de sonuçlanmış strike'lar imzasız kalır.
ALTER TABLE "SkStrike" ADD COLUMN IF NOT EXISTS "signature" TEXT;
ALTER TABLE "SkStrike" ADD COLUMN IF NOT EXISTS "signatureKeyId" TEXT;
ALTER TABLE "SkStrike" ADD COLUMN IF NOT EXISTS "signatureVersion" TEXT;

-- (3) Tahta gizliliği (prototip `craftPrivacy`). Satır yoksa ikisi de kapalı.
CREATE TABLE IF NOT EXISTS "SkTerminalPrivacy" (
    "userId" TEXT NOT NULL,
    "hideLive" BOOLEAN NOT NULL DEFAULT false,
    "blockCopy" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkTerminalPrivacy_pkey" PRIMARY KEY ("userId")
);

DO $$ BEGIN
  ALTER TABLE "SkTerminalPrivacy" ADD CONSTRAINT "SkTerminalPrivacy_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
