-- SK (2.0) · M3-E · davet + hediye (dal `sk-m3-buyume`, 2026-09-28)
-- M3-MIMARI-NOTU §3 (S4-E) · §5.9 · §9 D10.
--
-- 🔒 YALNIZ EKLEME: iki enum + üç yeni tablo + indeksler. Mevcut hiçbir
--   tabloya kolon eklenmez, hiçbir satır değişmez. Uçlar kapalı doğan
--   `SK_INVITES_ENABLED` / `SK_GIFTS_ENABLED` arkasındadır.
--
-- ⚠ ÜÇÜNCÜ TABLO (`SkInviteCode`) NEDEN: davet kodu `inviteCode(uid)` bir
--   özetten türer, geri çözülemez; kabul ucu kodu sahibine ancak kayıttan
--   bağlayabilir. Not §3 iki tablo sayıyordu — sapma DURUM'da yazılı.
-- ⚠ BİR HESAP BİR KEZ DAVET KABUL EDER: tekil `SkInvite_inviteeId_key`
--   (yarışı veritabanı keser → 409 ALREADY_INVITED).
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).

DO $$ BEGIN
    CREATE TYPE "SkDavetAsamasi" AS ENUM ('SENT', 'JOINED', 'PLAYING');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkHediyeDurumu" AS ENUM ('WAITING', 'CLAIMED', 'RETURNED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkInviteCode" (
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkInviteCode_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "SkInvite" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "inviterId" TEXT NOT NULL,
    "inviteeId" TEXT NOT NULL,
    "stage" "SkDavetAsamasi" NOT NULL DEFAULT 'SENT',
    "acceptedAt" TIMESTAMP(3) NOT NULL,
    "joinedAt" TIMESTAMP(3),
    "playedAt" TIMESTAMP(3),
    "rewardedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkInvite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkGift" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "itemCode" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 0,
    "qty" INTEGER NOT NULL,
    "status" "SkHediyeDurumu" NOT NULL DEFAULT 'WAITING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkGift_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkInviteCode_code_key" ON "SkInviteCode"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "SkInvite_inviteeId_key" ON "SkInvite"("inviteeId");
CREATE INDEX IF NOT EXISTS "SkInvite_inviterId_acceptedAt_idx" ON "SkInvite"("inviterId", "acceptedAt");
CREATE INDEX IF NOT EXISTS "SkInvite_stage_idx" ON "SkInvite"("stage");
CREATE UNIQUE INDEX IF NOT EXISTS "SkGift_code_key" ON "SkGift"("code");
CREATE INDEX IF NOT EXISTS "SkGift_status_expiresAt_idx" ON "SkGift"("status", "expiresAt");
CREATE INDEX IF NOT EXISTS "SkGift_fromId_createdAt_idx" ON "SkGift"("fromId", "createdAt");
CREATE INDEX IF NOT EXISTS "SkGift_toId_status_idx" ON "SkGift"("toId", "status");

DO $$ BEGIN
    ALTER TABLE "SkInviteCode" ADD CONSTRAINT "SkInviteCode_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkInvite" ADD CONSTRAINT "SkInvite_inviterId_fkey"
        FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkInvite" ADD CONSTRAINT "SkInvite_inviteeId_fkey"
        FOREIGN KEY ("inviteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkGift" ADD CONSTRAINT "SkGift_fromId_fkey"
        FOREIGN KEY ("fromId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkGift" ADD CONSTRAINT "SkGift_toId_fkey"
        FOREIGN KEY ("toId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
