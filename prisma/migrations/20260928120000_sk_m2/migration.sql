-- SK (2.0) · M2 çekirdek — klavye, zar (commit-reveal), forge/paket kaydı (2026-09-28)
-- Mimari: `M2-MIMARI-NOTU.md` §3 (tek migration `…_sk_m2`).
--
-- 🔒 YALNIZ EKLEME: altı yeni enum · beş yeni tablo (`SkKeyboard`, `SkSeed`,
--   `SkRoll`, `SkForgeLog`, `SkPackOpening`) · `SkWallet` +6 sütun ·
--   `UserMissionProgress` +4 sütun · `ActiveMission.keyboardRef` → `SkKeyboard.id`
--   FK (G3). Yeni sütunların hepsi boş-olabilir ya da DEFAULT'ludur; hiçbir
--   sütun, değer, indeks silinmez ya da daraltılmaz; mevcut satır değişmez.
--   Uçlar kapalı doğan `SK_*` bayraklarının arkasındadır.
--
-- ⚠ `keyboardRef`: sütun M1-D'nin `sk-terminal` göçünde (`20260927120000`)
--   doğar. Bu göç onu `IF NOT EXISTS` ile yeniden ekler — iki dal hangi sırayla
--   birleşirse birleşsin FK bağlanır, ikinci ekleme hiçbir şey yapmaz.
--
-- ⚠ KISMİ TEKİLLER (Prisma şemasında ifade edilemez, burada yaşar):
--   `SkKeyboard_one_equipped_per_user` — oyuncu başına tek kuşanılmış klavye;
--   `SkSeed_one_open_per_user` — oyuncu başına tek açık (açığa çıkmamış) tohum.
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`); iki kez
--   koşması hata vermez ve ikinci koşu hiçbir şey değiştirmez.

DO $$ BEGIN
    CREATE TYPE "SkForgeKind" AS ENUM ('KEYBOARD', 'MASTER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkTier" AS ENUM ('STANDARD', 'PARAGON', 'ANCIENT', 'LEGENDARY', 'ANCIENT_LEGENDARY', 'PRIMAL', 'PAL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkKeyboardStatus" AS ENUM ('ACTIVE', 'EMBER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkRollPurpose" AS ENUM ('FORGE', 'PACK');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkPackId" AS ENUM ('SCROLL', 'COSMETIC');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkPackCurrency" AS ENUM ('GOLD', 'H2O');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "ActiveMission" ADD COLUMN IF NOT EXISTS "keyboardRef" TEXT;

ALTER TABLE "UserMissionProgress" ADD COLUMN IF NOT EXISTS "skGoldClaimedDay" INTEGER,
ADD COLUMN IF NOT EXISTS "skMilestone100At" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "skMilestone30At" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "skMilestone7At" TIMESTAMP(3);

ALTER TABLE "SkWallet" ADD COLUMN IF NOT EXISTS "clientSeed" TEXT,
ADD COLUMN IF NOT EXISTS "kitGrantedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "serialCounter" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "trialReplayDay" INTEGER,
ADD COLUMN IF NOT EXISTS "trialReplayTier" "SkTier",
ADD COLUMN IF NOT EXISTS "trialStartedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "SkKeyboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "kind" "SkForgeKind" NOT NULL,
    "tier" "SkTier" NOT NULL DEFAULT 'STANDARD',
    "plus" INTEGER NOT NULL DEFAULT 0,
    "serial" INTEGER NOT NULL,
    "season" INTEGER NOT NULL DEFAULT 1,
    "batteryPlay" INTEGER NOT NULL DEFAULT 3,
    "batteryRanked" INTEGER NOT NULL DEFAULT 3,
    "equipped" BOOLEAN NOT NULL DEFAULT false,
    "trialEndsAt" TIMESTAMP(3),
    "status" "SkKeyboardStatus" NOT NULL DEFAULT 'ACTIVE',
    "keysSpent" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "legend" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkKeyboard_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkSeed" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serverSeed" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "nonceCount" INTEGER NOT NULL DEFAULT 0,
    "rotateAt" INTEGER NOT NULL DEFAULT 20,
    "revealedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkSeed_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkRoll" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seedId" TEXT NOT NULL,
    "nonce" INTEGER NOT NULL,
    "clientSeed" TEXT NOT NULL,
    "bps" INTEGER NOT NULL,
    "purpose" "SkRollPurpose" NOT NULL,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkRoll_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkForgeLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "strikeId" TEXT NOT NULL,
    "keyboardId" TEXT NOT NULL,
    "stepIndex" INTEGER NOT NULL,
    "fromTier" "SkTier" NOT NULL,
    "fromPlus" INTEGER NOT NULL,
    "toTier" "SkTier" NOT NULL,
    "toPlus" INTEGER NOT NULL,
    "boost" BOOLEAN NOT NULL DEFAULT false,
    "copy" BOOLEAN NOT NULL DEFAULT false,
    "costGold" INTEGER NOT NULL DEFAULT 0,
    "costP1x" DECIMAL(36,6) NOT NULL DEFAULT 0,
    "costKeys" DECIMAL(36,0) NOT NULL DEFAULT 0,
    "chanceBps" INTEGER NOT NULL,
    "rollId" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "resultJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkForgeLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkPackOpening" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "openingId" TEXT NOT NULL,
    "packId" "SkPackId" NOT NULL,
    "currency" "SkPackCurrency" NOT NULL,
    "price" INTEGER NOT NULL,
    "chainFee" INTEGER NOT NULL DEFAULT 0,
    "rollId" TEXT NOT NULL,
    "oddsRowId" TEXT NOT NULL,
    "rewardJson" JSONB NOT NULL,
    "cosmeticRollId" TEXT,
    "buybackUntil" TIMESTAMP(3) NOT NULL,
    "soldBackAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkPackOpening_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkKeyboard_userItemId_key" ON "SkKeyboard"("userItemId");

CREATE INDEX IF NOT EXISTS "SkKeyboard_userId_kind_idx" ON "SkKeyboard"("userId", "kind");

CREATE UNIQUE INDEX IF NOT EXISTS "SkKeyboard_userId_serial_key" ON "SkKeyboard"("userId", "serial");

CREATE INDEX IF NOT EXISTS "SkSeed_userId_createdAt_idx" ON "SkSeed"("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "SkRoll_userId_createdAt_idx" ON "SkRoll"("userId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkRoll_seedId_nonce_key" ON "SkRoll"("seedId", "nonce");

CREATE UNIQUE INDEX IF NOT EXISTS "SkForgeLog_rollId_key" ON "SkForgeLog"("rollId");

CREATE INDEX IF NOT EXISTS "SkForgeLog_userId_createdAt_idx" ON "SkForgeLog"("userId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkForgeLog_userId_strikeId_key" ON "SkForgeLog"("userId", "strikeId");

CREATE UNIQUE INDEX IF NOT EXISTS "SkPackOpening_rollId_key" ON "SkPackOpening"("rollId");

CREATE UNIQUE INDEX IF NOT EXISTS "SkPackOpening_cosmeticRollId_key" ON "SkPackOpening"("cosmeticRollId");

CREATE INDEX IF NOT EXISTS "SkPackOpening_userId_createdAt_idx" ON "SkPackOpening"("userId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkPackOpening_userId_openingId_key" ON "SkPackOpening"("userId", "openingId");

-- ⚠ NOT VALID (M2 birleşimi, 2026-09-29): M1-D terminali bu göçten önce
--   varsayılan yuvayı `keyboardRef = 'std-default'` yazıyordu (SkKeyboard değil).
--   `sk-terminal` göçü bir veritabanına bu göçten önce girmişse o satırlar FK
--   eklemesini düşürürdü. NOT VALID eski satırları denetlemez, her YENİ yazmayı
--   denetler; bugünkü kod varsayılan yuvayı null yazar (`terminal.adapter` ›
--   `klavyeRefi`). Hiçbir satır değişmez.
DO $$ BEGIN
    ALTER TABLE "ActiveMission" ADD CONSTRAINT "ActiveMission_keyboardRef_fkey"
        FOREIGN KEY ("keyboardRef") REFERENCES "SkKeyboard"("id") ON DELETE SET NULL ON UPDATE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkKeyboard" ADD CONSTRAINT "SkKeyboard_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkKeyboard" ADD CONSTRAINT "SkKeyboard_userItemId_fkey"
        FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkSeed" ADD CONSTRAINT "SkSeed_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkRoll" ADD CONSTRAINT "SkRoll_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkRoll" ADD CONSTRAINT "SkRoll_seedId_fkey"
        FOREIGN KEY ("seedId") REFERENCES "SkSeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkForgeLog" ADD CONSTRAINT "SkForgeLog_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkForgeLog" ADD CONSTRAINT "SkForgeLog_keyboardId_fkey"
        FOREIGN KEY ("keyboardId") REFERENCES "SkKeyboard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkForgeLog" ADD CONSTRAINT "SkForgeLog_rollId_fkey"
        FOREIGN KEY ("rollId") REFERENCES "SkRoll"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkPackOpening" ADD CONSTRAINT "SkPackOpening_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkPackOpening" ADD CONSTRAINT "SkPackOpening_rollId_fkey"
        FOREIGN KEY ("rollId") REFERENCES "SkRoll"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkPackOpening" ADD CONSTRAINT "SkPackOpening_cosmeticRollId_fkey"
        FOREIGN KEY ("cosmeticRollId") REFERENCES "SkRoll"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Kısmi tekiller
CREATE UNIQUE INDEX IF NOT EXISTS "SkKeyboard_one_equipped_per_user" ON "SkKeyboard"("userId") WHERE "equipped";
CREATE UNIQUE INDEX IF NOT EXISTS "SkSeed_one_open_per_user" ON "SkSeed"("userId") WHERE "revealedAt" IS NULL;
