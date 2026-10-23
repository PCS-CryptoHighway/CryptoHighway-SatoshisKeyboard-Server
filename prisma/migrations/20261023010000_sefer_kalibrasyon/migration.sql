-- SEFER KALİBRASYONU (KARAR 128 · Blok 421; `OLCUM-420-SEFER-SLOT3-2026-10-23.md` §4 a)
-- Oyuncu başına merdiven durumu: mühürlü basamak + açık pencere (hedef, taban).
-- Sayaç ALL_TIME `LfaLeaderboard.playCount`; pencere ilerlemesi `playCount − taban`.
--
-- 🔒 YALNIZ EKLEME: yeni tablo. Hiçbir sütun, değer, indeks silinmez ya da
--   daraltılmaz; veri yazılmaz (geriye dönük basamak UYDURULMAZ — herkes K0).
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`);
--   `0_baseline` aynası aynı tabloyu taşır (`tests/ops/kurulum-tabani.test.ts`).

CREATE TABLE IF NOT EXISTS "SeferKalibrasyon" (
    "userId" TEXT NOT NULL,
    "basamak" INTEGER NOT NULL DEFAULT 0,
    "hedefBasamak" INTEGER,
    "taban" INTEGER,
    "yatirildiAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeferKalibrasyon_pkey" PRIMARY KEY ("userId")
);

DO $$ BEGIN
    ALTER TABLE "SeferKalibrasyon" ADD CONSTRAINT "SeferKalibrasyon_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
