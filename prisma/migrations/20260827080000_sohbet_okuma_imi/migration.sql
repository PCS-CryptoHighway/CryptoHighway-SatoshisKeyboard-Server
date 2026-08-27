-- SOHBET OKUMA İMİ (2026-08-27)
--
-- 🔴 DM indi ama bir mesaj geldiğinde oyuncunun bunu ÖĞRENME YOLU YOKTU:
-- bildirim yok, okunmamış sayacı yok, gelen kutusu yok. Tek yol Profil →
-- Arkadaşlar → o kişiyi bulup açmaktı. Özellik vardı, YARISI EKSİKTİ.
--
-- ⚠ İm KULLANICI+KANAL başına: okunmamışlık KİŞİSEL bir durumdur, mesajın
-- bir özelliği değil.
CREATE TABLE "ChatRead" (
    "id"         TEXT NOT NULL,
    "userId"     TEXT NOT NULL,
    "channel"    TEXT NOT NULL,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"  TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChatRead_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChatRead_userId_channel_key" ON "ChatRead"("userId", "channel");
CREATE INDEX "ChatRead_userId_idx" ON "ChatRead"("userId");
ALTER TABLE "ChatRead" ADD CONSTRAINT "ChatRead_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
