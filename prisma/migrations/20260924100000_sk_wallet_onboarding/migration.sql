-- SK (2.0) · M1-C · S1 — cüzdan sheet'i + uyanış ilerlemesi (2026-09-24)
--
-- 🔒 YALNIZ EKLEME (koruma kuralı 4): bir enum + iki yeni tablo. Mevcut
--   hiçbir tabloya kolon eklenmez, hiçbir satır değişmez; 1.3 istemcisinin
--   okuduğu hiçbir şey etkilenmez. Üretime ancak M9'da iner; o gün de uçlar
--   kapalı doğan `SK_WALLET_ENABLED` / `SK_ONBOARDING_ENABLED` arkasındadır.
--
-- ⚠ PARA YOK: `SkWallet` bakiye, adres, handle TAŞIMAZ. Başlangıç paketi
--   h.34 kararına bağlı; karar gelince ayrı bir ekleme göçüyle gelir.
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`) — taze
--   klon `0_baseline`dan doğar ve bu göç ondan SONRA koşar.

DO $$ BEGIN
    CREATE TYPE "SkWalletProvider" AS ENUM ('APPLE', 'GOOGLE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkWallet" (
    "userId" TEXT NOT NULL,
    "provider" "SkWalletProvider",
    "connectedAt" TIMESTAMP(3),
    "deferCount" INTEGER NOT NULL DEFAULT 0,
    "lastDeferredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkWallet_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "SkOnboarding" (
    "userId" TEXT NOT NULL,
    "lastBeat" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkOnboarding_pkey" PRIMARY KEY ("userId")
);

DO $$ BEGIN
    ALTER TABLE "SkWallet" ADD CONSTRAINT "SkWallet_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkOnboarding" ADD CONSTRAINT "SkOnboarding_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
