-- ODA DAVETİ + GİZLİLİK (2026-08-27)
--
-- 🔴 `joinRoom` katılım için YALNIZ `photonRoomId` istiyordu ve o id'yi
-- İSTEMCİ seçiyor. Odaya girmenin tek şartı bir dizeyi bilmekti.
--
-- ⚠ VARSAYILAN `PRIVATE` ve bu bir KARAR: deponun kendi ilkesi
-- (`LFA_ONLY_LAUNCH` yorumu) "güvenli default = reddet" diyor. Var olan
-- odalar da PRIVATE'e düşer — `/photon` prod'da mount EDİLMİYOR
-- (LFA_ONLY_LAUNCH=true, ölçüldü), yani canlı oda yok ve göç kimseyi
-- kapı dışında bırakmıyor.

CREATE TYPE "RoomVisibility" AS ENUM ('PRIVATE', 'PUBLIC');
CREATE TYPE "RoomInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

ALTER TABLE "Room" ADD COLUMN "visibility" "RoomVisibility" NOT NULL DEFAULT 'PRIVATE';

CREATE TABLE "RoomInvite" (
    "id"           TEXT NOT NULL,
    "photonRoomId" TEXT NOT NULL,
    "fromUserId"   TEXT NOT NULL,
    "toUserId"     TEXT NOT NULL,
    "status"       "RoomInviteStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt"  TIMESTAMP(3),
    CONSTRAINT "RoomInvite_pkey" PRIMARY KEY ("id")
);

-- Bir oyuncuya aynı oda için TEK davet — ikincisi spam olurdu.
CREATE UNIQUE INDEX "RoomInvite_photonRoomId_toUserId_key" ON "RoomInvite"("photonRoomId", "toUserId");
CREATE INDEX "RoomInvite_toUserId_status_idx" ON "RoomInvite"("toUserId", "status");

ALTER TABLE "RoomInvite" ADD CONSTRAINT "RoomInvite_photonRoomId_fkey"
  FOREIGN KEY ("photonRoomId") REFERENCES "Room"("photonRoomId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoomInvite" ADD CONSTRAINT "RoomInvite_fromUserId_fkey"
  FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoomInvite" ADD CONSTRAINT "RoomInvite_toUserId_fkey"
  FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
