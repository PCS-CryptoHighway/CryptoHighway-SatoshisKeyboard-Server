-- AV DEFTERİ (THE HUNT) — beyan edilen hedefin kalıcı kaydı.
--
-- ⚠ SATIR SİLİNMEZ, BOŞALIR: hedef bırakılınca `hedefTuru`/`hedefKodu` NULL'a
--   düşer ama satır kalır — varlığı "bu slot bir kez kullanıldı" demektir ve
--   ilk-bildirim bedelsizliği bir daha doğmaz.
-- ⚠ `@@unique(userId, slot)`: aynı slota iki hedef YAPISAL olarak imkânsız.
-- ⚠ IDEMPOTENT: `0_baseline` aynı tabloyu yaratıyor (taze klon tek dosyadan
--   doğsun diye) ve bu göç ondan SONRA koşuyor. `IF NOT EXISTS` olmadan taze
--   kutu 'relation already exists' ile düşer — ilk koşumda tam bu oldu.
CREATE TABLE IF NOT EXISTS "UserHunt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "hedefTuru" TEXT,
    "hedefKodu" TEXT,
    "categoryId" TEXT,
    "ilkMesafe" DECIMAL(65,0),
    "ilanTarihi" TIMESTAMP(3),
    "hakGunu" TEXT,
    "menzilBildirildi" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserHunt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserHunt_userId_slot_key" ON "UserHunt"("userId", "slot");
CREATE INDEX IF NOT EXISTS "UserHunt_userId_idx" ON "UserHunt"("userId");

DO $$ BEGIN
    ALTER TABLE "UserHunt" ADD CONSTRAINT "UserHunt_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
