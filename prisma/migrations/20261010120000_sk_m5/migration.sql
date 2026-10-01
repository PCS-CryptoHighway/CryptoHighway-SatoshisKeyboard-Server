-- SK (2.0) · M5 · S6-c Presenter sunucusu (dal `sk-m5-sunum`, 2026-10-01)
-- M5-MIMARI-NOTU §3 · §8 D2 D3: kum havuzu hesabı + presenter denetim satırı.
--
-- 🔒 YALNIZ EKLEME: bir yeni enum + iki yeni tablo + bir indeks + iki FK.
--   Mevcut hiçbir tabloya sütun eklenmez; hiçbir sütun, değer, indeks silinmez
--   ya da daraltılmaz. Uçlar kapalı doğan `SK_PRESENTER_ENABLED` + ADMIN rolü
--   arkasındadır; saat/zorla yalnız üretim dışında ve yalnız kum havuzu hesabıyla.
--   Presenter para yazmaz: mutasyon türü yok.
--
-- ⚠ Ad: `sk`deki en son göç `20261009130000_sk_lfk`; aynı damga YASAK
--   (09-29 olayı) → bu göç `20261010120000`.
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`); yeni
--   tablolar `0_baseline` aynasında da yaratılır (`kurulum-tabani` kapısı).

DO $$ BEGIN
    CREATE TYPE "SkSunumEylemi" AS ENUM ('SAAT', 'ZORLA');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkKumHavuzu" (
    "userId" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkKumHavuzu_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "SkSunumKaydi" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eylem" "SkSunumEylemi" NOT NULL,
    "tur" TEXT,
    "ortam" TEXT NOT NULL,
    "girdi" JSONB NOT NULL,
    "sonuc" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkSunumKaydi_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SkSunumKaydi_userId_createdAt_idx" ON "SkSunumKaydi"("userId", "createdAt");

DO $$ BEGIN
    ALTER TABLE "SkKumHavuzu" ADD CONSTRAINT "SkKumHavuzu_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkSunumKaydi" ADD CONSTRAINT "SkSunumKaydi_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
