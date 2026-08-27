-- RIFT ÇEKİRDEĞİ — derinlik + anahtar (2026-08-27)
--
-- 🔴 `Room.tier` üç kademe tanımlıyordu ve ÜÇÜNE DE YAZAN KOD YOKTU
-- (ölçüldü: 0 isabet). Her oda TIER_1'di; TIER_2/TIER_3 ULAŞILAMAZDI.
-- Bu göç merdiveni KAZANILABİLİR yapar.
--
-- ⚠ ADDITIVE ve varsayılanlar bugünkü davranışla AYNI: `depth` 1'den
-- başlar, anahtar tablosu boş doğar ⇒ sessiz ekonomi hareketi YOK.

ALTER TABLE "Room" ADD COLUMN "depth" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "RiftKey" (
    "id"       TEXT NOT NULL,
    "userId"   TEXT NOT NULL,
    "tier"     TEXT NOT NULL,
    "earnedIn" TEXT NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RiftKey_pkey" PRIMARY KEY ("id")
);

-- Bir oyuncuya bir kademenin anahtarı BİR KEZ.
CREATE UNIQUE INDEX "RiftKey_userId_tier_key" ON "RiftKey"("userId", "tier");
CREATE INDEX "RiftKey_userId_idx" ON "RiftKey"("userId");

ALTER TABLE "RiftKey" ADD CONSTRAINT "RiftKey_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
