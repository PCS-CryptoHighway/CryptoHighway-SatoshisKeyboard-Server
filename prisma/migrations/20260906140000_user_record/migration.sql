-- 20.46 — KULLANICI REKOR DEFTERİ (2026-09-06)
--
-- MEVCUT veritabanları içindir (prod dahil): `0_baseline` orada ÇOKTAN
-- uygulanmış olduğu için tablo oradan doğmaz. Taze bir zincirde ise taban
-- tabloyu zaten yaratır → bu dosya no-op olmalı, yoksa "sıfırdan kurulum"
-- ikinci CREATE'te patlardı. Bu yüzden HER ifade idempotenttir.
--
-- EKLER, DEĞİŞTİRMEZ: mevcut hiçbir tabloya/kolona dokunmaz.

CREATE TABLE IF NOT EXISTS "UserRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" DECIMAL(40,0) NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'server',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "UserRecord_key_value_idx" ON "UserRecord"("key", "value");

CREATE UNIQUE INDEX IF NOT EXISTS "UserRecord_userId_key_key" ON "UserRecord"("userId", "key");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserRecord_userId_fkey') THEN
    ALTER TABLE "UserRecord" ADD CONSTRAINT "UserRecord_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
