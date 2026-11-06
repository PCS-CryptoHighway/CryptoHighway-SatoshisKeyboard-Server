-- S-P12-0 · izleme kaydı (2026-11-06, P12-PLAN-2026-11-06.md d1 E1 · §6 S1-a · K6)
-- Elle kapanan P12 turunun SONRASI: `t1Ms`ten sonraki ilk işlem TP'ye mi SL'ye mi değdi. Tur ve sefer değişmez.
-- Fiyatlar DECIMAL, anlar BIGINT (Json değil: Prisma Json yazımı 16 haneye kırpar). Durum tek geçiş, istemciye çıkmaz.
--
-- 🔒 YALNIZ EKLEME: bir enum + bir tablo. Veri göçü yok; hiçbir sütun silinmez ya da daraltılmaz.
-- ⚠ IDEMPOTENT: enum `duplicate_object` bloğunda, tablo/indeks `IF NOT EXISTS`, FK bloğunda (emsal `20261011160000_sk_train`).
--   `0_baseline` aynası aynı dilimde (tests/ops/kurulum-tabani.test.ts).

DO $$ BEGIN
    CREATE TYPE "SkTrainIzlemeDurum" AS ENUM ('IZLENIYOR', 'TP', 'SL', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkTrainIzleme" (
    "id" TEXT NOT NULL,
    "turId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seferId" TEXT NOT NULL,
    "sembol" TEXT NOT NULL,
    "tp" DECIMAL(65,30) NOT NULL,
    "sl" DECIMAL(65,30) NOT NULL,
    "t1Ms" BIGINT NOT NULL,
    "sonIslenenMs" BIGINT NOT NULL,
    "sonra" TEXT,
    "sonraMs" BIGINT,
    "durum" "SkTrainIzlemeDurum" NOT NULL DEFAULT 'IZLENIYOR',
    "olusturuldu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTrainIzleme_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkTrainIzleme_turId_key" ON "SkTrainIzleme"("turId");
CREATE INDEX IF NOT EXISTS "SkTrainIzleme_durum_idx" ON "SkTrainIzleme"("durum");
CREATE INDEX IF NOT EXISTS "SkTrainIzleme_seferId_idx" ON "SkTrainIzleme"("seferId");

DO $$ BEGIN
    ALTER TABLE "SkTrainIzleme" ADD CONSTRAINT "SkTrainIzleme_turId_fkey" FOREIGN KEY ("turId") REFERENCES "SkTrainTur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Hesap silinince izleme de silinir (User FK, öteki SkTrain* tablolarıyla aynı kova).
DO $$ BEGIN
    ALTER TABLE "SkTrainIzleme" ADD CONSTRAINT "SkTrainIzleme_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
