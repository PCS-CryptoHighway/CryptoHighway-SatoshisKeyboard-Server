-- MİSAFİR S1 (MISAFIR_GIRIS_TASARIM §2.0) — şema temeli, davranış değişikliği YOK.
-- email nullable: Postgres unique index birden çok NULL'a izin verir (misafirler çakışmaz).
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;

-- Misafir tespitinin TEK okuma noktası (K2). default false → mevcut herkes "bağlı".
ALTER TABLE "User" ADD COLUMN "isGuest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "linkedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "identityNamedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "renameCount" INTEGER NOT NULL DEFAULT 0;

-- BACKFILL (ZORUNLU, aynı migration): mevcut kullanıcılar ismini kayıt
-- hunisinde zaten seçti — bu satır olmazsa hepsine ikinci bir "bedava isim"
-- hakkı doğar.
UPDATE "User" SET "identityNamedAt" = "createdAt" WHERE "identityNamedAt" IS NULL;

-- Kapı + budama sorguları bu bayrağı tarar.
CREATE INDEX "User_isGuest_idx" ON "User"("isGuest");
