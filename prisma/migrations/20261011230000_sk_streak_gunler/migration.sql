-- SK (2.0) · Daily Streak gün defteri (dal `sk-streak-gunler`, 2026-10-08;
-- `PLAN-STREAK-GUNLER-2026-10-08.md` K1–K3).
-- `UserMissionProgress` yalnız sayacı taşır; hangi günlerin sayıldığı hiçbir
-- yerde durmuyordu → M0 "LAST 28 DAYS" istemcide türetiliyordu. Bu tablo
-- `recordActivity`nin saydığı her günü BİR satırla kaydeder (tek yazar, aynı
-- işlem). `GET /sk/streak` `days[]` buradan okur; bu göçün `_prisma_migrations`
-- `finished_at` anı defterin kapsam başlangıcıdır (`daysSince`): öncesi "—".
--
-- 🔒 YALNIZ EKLEME: yeni tablo. Hiçbir sütun, değer, indeks silinmez ya da
--   daraltılmaz; veri yazılmaz (geriye dönük doldurma yok — sayaç penceresi
--   okunurken uygulanır, K3).
-- ⚠ Ad: orkestra göç defteri `…220000_sk_rozet_pasif_uyku` → bu göç `20261011230000`.
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`);
--   `0_baseline` aynası aynı tabloyu taşır (`tests/ops/kurulum-tabani.test.ts`).

CREATE TABLE IF NOT EXISTS "UserStreakDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserStreakDay_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserStreakDay_userId_day_key" ON "UserStreakDay"("userId", "day");
CREATE INDEX IF NOT EXISTS "UserStreakDay_day_idx" ON "UserStreakDay"("day");

DO $$ BEGIN
    ALTER TABLE "UserStreakDay" ADD CONSTRAINT "UserStreakDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
