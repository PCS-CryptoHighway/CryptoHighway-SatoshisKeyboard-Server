-- TAKAS (BARTER) — item ↔ item, para YOK (M3, 2026-08-27)
--
-- ═══ NEDEN "Barter", NEDEN "Trade" DEĞİL ════════════════════════════════
-- Kanonik sözlükte iki ad ZATEN ALINMIŞ ve ikisi de başka şey demek:
--   • `Trade`    = item ↔ Gold satışı (StoreItem / /store)
--   • `P2PTrade` = para birimi değişimi (PCS/USD/USDT, bugün kapalı)
-- Bu üçüncü kavram — iki oyuncunun ARACISIZ, PARASIZ nesne değişimi —
-- onlardan biri değildir. Aynı adı vermek, üç ayrı ekonomiyi tek kelimede
-- toplar ve bir gün yanlış tablo sorgulanır ([[glossary_naming]]).
--
-- ═══ 🔴 EN AĞIR RİSK: SON-SANİYE DEĞİŞİMİ ═══════════════════════════════
-- Takasın klasik dolandırıcılığı şudur: A değerli bir kalem gösterir,
-- B kabul eder, A tam onaydan önce teklifini değersiz bir kalemle DEĞİŞTİRİR.
-- B'nin onayı hâlâ "kabul" olarak durur ve takas gerçekleşir.
--
-- Bu yüzden `fromLocked`/`toLocked` iki AYRI kolondur ve teklifin içeriğine
-- yapılan HER dokunuş İKİSİNİ BİRDEN sıfırlar (servis kuralı, testle çivili).
-- Tek bir "accepted" bayrağı bu saldırıyı yapısal olarak göremezdi.
--
-- ═══ SÜRE SINIRI ════════════════════════════════════════════════════════
-- `expiresAt` — süresiz bir teklif, oyuncunun kalemini belirsiz süre REHİN
-- tutar. Rehin bir mekanik değil, bir kazadır.
--
-- ═══ KAPI BURADA DEĞİL ══════════════════════════════════════════════════
-- Nakit→Gold aklama kapısı (GEREK-1353) `transferUserItem`in İÇİNDEDİR.
-- Takas onu MİRAS ALIR; bu migration ya da servis kuralı TEKRARLAMAZ —
-- iki yerde iki kural bir gün ayrışır ([[feedback_muhur_kapsami_tiptir]]).

CREATE TABLE IF NOT EXISTS "Barter" (
  "id"          TEXT NOT NULL,
  "fromUserId"  TEXT NOT NULL,
  "toUserId"    TEXT NOT NULL,
  -- PENDING | COMPLETED | CANCELLED | EXPIRED
  "status"      TEXT NOT NULL DEFAULT 'PENDING',
  -- 🔴 İKİ AYRI KİLİT: içerik değişince İKİSİ birden düşer.
  "fromLocked"  BOOLEAN NOT NULL DEFAULT false,
  "toLocked"    BOOLEAN NOT NULL DEFAULT false,
  "expiresAt"   TIMESTAMP(3) NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "Barter_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Barter_fromUserId_status_idx" ON "Barter"("fromUserId", "status");
CREATE INDEX IF NOT EXISTS "Barter_toUserId_status_idx"   ON "Barter"("toUserId", "status");
CREATE INDEX IF NOT EXISTS "Barter_status_expiresAt_idx"  ON "Barter"("status", "expiresAt");

CREATE TABLE IF NOT EXISTS "BarterItem" (
  "id"         TEXT NOT NULL,
  "barterId"   TEXT NOT NULL,
  -- Kalemi KOYAN taraf. `Barter.fromUserId` ya da `Barter.toUserId` olmalı;
  -- servis bunu doğrular (üçüncü bir kimlik kalem koyamaz).
  "ownerId"    TEXT NOT NULL,
  "userItemId" TEXT NOT NULL,
  "itemId"     TEXT NOT NULL,
  "quantity"   INTEGER NOT NULL,
  CONSTRAINT "BarterItem_pkey" PRIMARY KEY ("id")
);

-- ⚠ Aynı kopya bir teklifte İKİ KEZ yer alamaz — aksi hâlde oyuncu
-- sahip olduğundan fazlasını "koymuş" görünür ve fark ancak yürütmede çıkar.
CREATE UNIQUE INDEX IF NOT EXISTS "BarterItem_barterId_userItemId_key"
  ON "BarterItem"("barterId", "userItemId");
CREATE INDEX IF NOT EXISTS "BarterItem_barterId_ownerId_idx"
  ON "BarterItem"("barterId", "ownerId");

DO $$ BEGIN
  ALTER TABLE "BarterItem" ADD CONSTRAINT "BarterItem_barterId_fkey"
    FOREIGN KEY ("barterId") REFERENCES "Barter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Barter" ADD CONSTRAINT "Barter_fromUserId_fkey"
    FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Barter" ADD CONSTRAINT "Barter_toUserId_fkey"
    FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
