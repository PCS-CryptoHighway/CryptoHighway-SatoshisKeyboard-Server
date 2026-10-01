-- SK (2.0) · TRAIN · TS-0 Train Server sözleşmesi (dal `sk-train`, 2026-10-02)
-- TRAIN-MIMARI-NOTU §3.2 · §3.3: sefer (campaign) · tur (round) · dolum (fill)
-- · global sinyal · ders ilerlemesi. Defter = turların akan listesi (KARAR 2).
--
-- 🔒 YALNIZ EKLEME: üç yeni enum + beş yeni tablo + indeksler + FK'ler + bir
--   kısmi tekil. Mevcut hiçbir tabloya sütun eklenmez; hiçbir sütun, değer,
--   indeks silinmez ya da daraltılmaz. Uçlar kapalı doğan `SK_TRAIN_ENABLED`
--   arkasındadır. Ders bakiyesi oyuncunun cüzdanına dokunmaz (KARAR 11);
--   ödül yalnız KARAR 4 tablosundan (`SK_TRAIN_REWARD`, kind String → göç yok).
--
-- ⚠ Ad: `20261011120000` öneki komşu S2-b' göçünün (`…_sk_terminal_klavye`),
--   13 S2-k, 14 S6-ajan dolu → bu göç `20261011160000_sk_train` (aynı damga YASAK).
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`); yeni
--   tablolar + kısmi tekil `0_baseline` aynasında da yaratılır (`kurulum-tabani`).

DO $$ BEGIN
    CREATE TYPE "SkTrainSeferDurum" AS ENUM ('ACIK', 'BITTI', 'IFLAS', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkTrainTurDurum" AS ENUM ('BEKLIYOR', 'ACIK', 'KAPANDI', 'KACIRILDI_GECERLI', 'KACIRILDI_HATA', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkTrainKapatan" AS ENUM ('OYUNCU', 'SUNUCU');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkTrainSefer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dersId" TEXT NOT NULL,
    "icerikSurumu" INTEGER NOT NULL,
    "durum" "SkTrainSeferDurum" NOT NULL DEFAULT 'ACIK',
    "baslangicP1x" BIGINT NOT NULL,
    "bakiyeP1x" BIGINT NOT NULL,
    "hedefTur" INTEGER NOT NULL,
    "bitenTur" INTEGER NOT NULL DEFAULT 0,
    "acildi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bitti" TIMESTAMP(3),
    "karneJson" JSONB,

    CONSTRAINT "SkTrainSefer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkTrainTur" (
    "id" TEXT NOT NULL,
    "seferId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sira" INTEGER NOT NULL,
    "kalip" TEXT NOT NULL,
    "durum" "SkTrainTurDurum" NOT NULL DEFAULT 'BEKLIYOR',
    "sembol" TEXT NOT NULL,
    "aralik" TEXT NOT NULL,
    "acilisMumMs" BIGINT,
    "kapanisMumMs" BIGINT,
    "kararJson" JSONB NOT NULL,
    "sonucJson" JSONB,
    "netP1x" BIGINT,
    "ucretP1x" BIGINT NOT NULL DEFAULT 0,
    "oyuncuKarari" BOOLEAN NOT NULL,
    "kararAni" TIMESTAMP(3),
    "kapatan" "SkTrainKapatan",
    "sinyalId" TEXT,
    "idemKey" TEXT NOT NULL,
    "olusturuldu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kapandi" TIMESTAMP(3),

    CONSTRAINT "SkTrainTur_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkTrainDolum" (
    "id" TEXT NOT NULL,
    "turId" TEXT NOT NULL,
    "zaman" TIMESTAMP(3) NOT NULL,
    "fiyat" DECIMAL(36,6) NOT NULL,
    "adet" DECIMAL(36,6) NOT NULL,
    "yon" TEXT NOT NULL,
    "ucretP1x" BIGINT NOT NULL DEFAULT 0,
    "kaynak" TEXT NOT NULL,

    CONSTRAINT "SkTrainDolum_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkTrainSinyal" (
    "id" TEXT NOT NULL,
    "dersId" TEXT NOT NULL,
    "sembol" TEXT NOT NULL,
    "aralik" TEXT NOT NULL,
    "mumMs" BIGINT NOT NULL,
    "yon" TEXT NOT NULL,
    "pencereBitis" TIMESTAMP(3) NOT NULL,
    "kuralJson" JSONB NOT NULL,
    "olusturuldu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTrainSinyal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkTrainIlerleme" (
    "userId" TEXT NOT NULL,
    "dersId" TEXT NOT NULL,
    "bitenSefer" INTEGER NOT NULL DEFAULT 0,
    "enIyiKarneJson" JSONB,
    "sonOynama" TIMESTAMP(3),

    CONSTRAINT "SkTrainIlerleme_pkey" PRIMARY KEY ("userId","dersId")
);

CREATE INDEX IF NOT EXISTS "SkTrainSefer_userId_dersId_idx" ON "SkTrainSefer"("userId", "dersId");
CREATE INDEX IF NOT EXISTS "SkTrainSefer_durum_idx" ON "SkTrainSefer"("durum");
CREATE UNIQUE INDEX IF NOT EXISTS "SkTrainTur_idemKey_key" ON "SkTrainTur"("idemKey");
CREATE INDEX IF NOT EXISTS "SkTrainTur_durum_idx" ON "SkTrainTur"("durum");
CREATE INDEX IF NOT EXISTS "SkTrainTur_userId_olusturuldu_idx" ON "SkTrainTur"("userId", "olusturuldu");
CREATE UNIQUE INDEX IF NOT EXISTS "SkTrainTur_seferId_sira_key" ON "SkTrainTur"("seferId", "sira");
CREATE INDEX IF NOT EXISTS "SkTrainDolum_turId_zaman_idx" ON "SkTrainDolum"("turId", "zaman");
CREATE INDEX IF NOT EXISTS "SkTrainSinyal_pencereBitis_idx" ON "SkTrainSinyal"("pencereBitis");
CREATE UNIQUE INDEX IF NOT EXISTS "SkTrainSinyal_dersId_sembol_mumMs_key" ON "SkTrainSinyal"("dersId", "sembol", "mumMs");

-- Bir derste aynı anda TEK açık sefer (§3.2; şema ifade edemez).
CREATE UNIQUE INDEX IF NOT EXISTS "SkTrainSefer_tek_acik" ON "SkTrainSefer"("userId", "dersId") WHERE "durum" = 'ACIK';

DO $$ BEGIN
    ALTER TABLE "SkTrainSefer" ADD CONSTRAINT "SkTrainSefer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTrainTur" ADD CONSTRAINT "SkTrainTur_seferId_fkey" FOREIGN KEY ("seferId") REFERENCES "SkTrainSefer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTrainTur" ADD CONSTRAINT "SkTrainTur_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTrainTur" ADD CONSTRAINT "SkTrainTur_sinyalId_fkey" FOREIGN KEY ("sinyalId") REFERENCES "SkTrainSinyal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTrainDolum" ADD CONSTRAINT "SkTrainDolum_turId_fkey" FOREIGN KEY ("turId") REFERENCES "SkTrainTur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTrainIlerleme" ADD CONSTRAINT "SkTrainIlerleme_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
