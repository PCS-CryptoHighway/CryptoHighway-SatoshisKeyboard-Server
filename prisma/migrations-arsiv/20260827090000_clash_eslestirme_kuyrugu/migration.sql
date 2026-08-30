-- CLASH EŞLEŞTİRME KUYRUĞU (2026-08-27)
--
-- 🔴 Maç kurmanın TEK yolu doğrudan meydan okumaydı: rakibinin kimliğini
-- bilmen gerekiyordu. 57 kullanıcının tamamı tanıdık; dışarıdan gelen bir
-- oyuncunun meydan okuyacağı kimse yok. Rekabetçi bir mod GİRİLEMİYORSA
-- bir mod değildir.
--
-- ⚠ `userId` BİRİNCİL ANAHTAR ⇒ katılım idempotent; bir oyuncu kuyrukta iki
-- kez duramaz (ve kendisiyle eşleşemez).
CREATE TABLE "ClashQueue" (
    "userId"   TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "points"   INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ClashQueue_pkey" PRIMARY KEY ("userId")
);
CREATE INDEX "ClashQueue_joinedAt_idx" ON "ClashQueue"("joinedAt");
ALTER TABLE "ClashQueue" ADD CONSTRAINT "ClashQueue_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
