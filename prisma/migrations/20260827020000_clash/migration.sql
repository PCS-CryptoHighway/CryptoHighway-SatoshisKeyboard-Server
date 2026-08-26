-- CLASH — rekabetçi kart maçı (M4, 2026-08-27)
--
-- ═══ NEDEN YENİ TABLOLAR, MEVCUT FightArena DEĞİL ═══════════════════════
-- Ölçüm (2026-08-27): `fightarena` adını taşıyan İKİ ağaç var ve ikisi de
-- başka oyun. `features/fightarena/` **tek kişilik RİTİM** oyunu (kata chart,
-- ±150ms pencere); `features/photon/fightarena/` bir **lobi** ve kazananı
-- İSTEMCİDEN alıyor (denetim CRITICAL). Marvel Snap çekirdeğinden 7/7 parça
-- YOK (`deck` ve `retreat` src genelinde 0 dosya).
-- ⇒ Bu bir tamamlama değil, sıfırdan inşa. Ve ad çarpışması olmasın diye
--    yeni kavram kendi adını alır: **Clash** ([[glossary_naming]]).
--
-- ═══ 🔴 BAHİS SIRALAMA PUANIDIR, PARA DEĞİL ═════════════════════════════
-- Satın alınabilir bir para biriminin PvP sonucuna yatırılması kumar
-- komşusudur (Apple 3.1.5(a)). Ve oyunun kendi tezi *"sıralama satın
-- alınamaz"*. Bahis sıralama olunca acı DURUŞA biner, cüzdana değil —
-- doktrinin kendi cümlesi: "it is going to hurt more."
--
-- ═══ SUNUCU OTORİTER ════════════════════════════════════════════════════
-- Hiçbir kolon istemcinin bildirdiği bir SONUCU tutmaz. `winnerId` yalnız
-- sunucunun `macıCoz` çıktısından yazılır.

CREATE TABLE IF NOT EXISTS "Clash" (
  "id"           TEXT NOT NULL,
  "playerAId"    TEXT NOT NULL,
  "playerBId"    TEXT NOT NULL,
  -- PENDING (davet) | ACTIVE | COMPLETED | ABANDONED
  "status"       TEXT NOT NULL DEFAULT 'PENDING',
  -- Deterministik dağıtım tohumu: maç YENİDEN ÜRETİLEBİLİR olmalı ki bir
  -- itiraza "öyle olmuş" değil "şöyle hesaplandı" denebilsin.
  "seed"         TEXT NOT NULL,
  "turn"         INTEGER NOT NULL DEFAULT 1,
  -- Bahis katlaması (0..2 ⇒ 1 → 2 → 4). Her oyuncu BİR kez yükseltebilir.
  "raises"       INTEGER NOT NULL DEFAULT 0,
  "aRaised"      BOOLEAN NOT NULL DEFAULT false,
  "bRaised"      BOOLEAN NOT NULL DEFAULT false,
  -- 🔴 TUR KİLİDİ: bir oyuncu turunu teslim ettiğinde bu alan o tura eşitlenir.
  -- İkisi de eşitlenince tur AÇILIR. Bu, EŞ ZAMANLI AÇILIŞIN mekanizmasıdır:
  -- kimse rakibin hamlesini görmeden kendi hamlesini veremez.
  "aSubmitted"   INTEGER NOT NULL DEFAULT 0,
  "bSubmitted"   INTEGER NOT NULL DEFAULT 0,
  "aRetreatedAt" TIMESTAMP(3),
  "bRetreatedAt" TIMESTAMP(3),
  "winnerId"     TEXT,
  -- El değiştiren sıralama puanı — sonuç yazılırken hesaplanır.
  "stakeAwarded" INTEGER,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt"  TIMESTAMP(3),
  CONSTRAINT "Clash_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Clash_playerAId_status_idx" ON "Clash"("playerAId", "status");
CREATE INDEX IF NOT EXISTS "Clash_playerBId_status_idx" ON "Clash"("playerBId", "status");

CREATE TABLE IF NOT EXISTS "ClashPlay" (
  "id"      TEXT NOT NULL,
  "clashId" TEXT NOT NULL,
  "userId"  TEXT NOT NULL,
  "turn"    INTEGER NOT NULL,
  "cardKey" TEXT NOT NULL,
  "slot"    INTEGER NOT NULL,
  -- ⚠ `cost`/`power` yazıldığı ANDA dondurulur. Havuz bir gün dengelenirse
  -- eski maçların sonucu DEĞİŞMEZ — geçmiş bir sıralama, bugünkü dengeyle
  -- yeniden hesaplanamaz.
  "cost"    INTEGER NOT NULL,
  "power"   INTEGER NOT NULL,
  CONSTRAINT "ClashPlay_pkey" PRIMARY KEY ("id")
);

-- 🔴 Aynı kart bir maçta İKİ KEZ oynanamaz — kural motorda da var ama
-- veritabanı seviyesinde de çivili: bir yarış iki yoldan da geçemez.
CREATE UNIQUE INDEX IF NOT EXISTS "ClashPlay_clashId_userId_cardKey_key"
  ON "ClashPlay"("clashId", "userId", "cardKey");
CREATE INDEX IF NOT EXISTS "ClashPlay_clashId_turn_idx" ON "ClashPlay"("clashId", "turn");

-- SIRALAMA — bahsin yatırıldığı yer.
CREATE TABLE IF NOT EXISTS "ClashRank" (
  "userId"     TEXT NOT NULL,
  -- ⚠ TABAN 0 ve ALTINA DÜŞMEZ: sıfırın altına inen bir sıralama, oyuncuyu
  -- geri dönemeyeceği bir çukura iter. Acı hak edilmiş olmalı, yıkıcı değil
  -- (TME doktrininin "0'a düşmek yok" kuralının kardeşi).
  "points"     INTEGER NOT NULL DEFAULT 0,
  "wins"       INTEGER NOT NULL DEFAULT 0,
  "losses"     INTEGER NOT NULL DEFAULT 0,
  "draws"      INTEGER NOT NULL DEFAULT 0,
  "retreats"   INTEGER NOT NULL DEFAULT 0,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClashRank_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX IF NOT EXISTS "ClashRank_points_idx" ON "ClashRank"("points" DESC);

DO $$ BEGIN
  ALTER TABLE "ClashPlay" ADD CONSTRAINT "ClashPlay_clashId_fkey"
    FOREIGN KEY ("clashId") REFERENCES "Clash"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Clash" ADD CONSTRAINT "Clash_playerAId_fkey"
    FOREIGN KEY ("playerAId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Clash" ADD CONSTRAINT "Clash_playerBId_fkey"
    FOREIGN KEY ("playerBId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "ClashRank" ADD CONSTRAINT "ClashRank_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
