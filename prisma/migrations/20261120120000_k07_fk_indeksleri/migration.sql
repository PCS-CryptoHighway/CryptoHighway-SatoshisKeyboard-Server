-- #204 (K07) · FK / sıralama indeksleri (dal `sk-k07-indeks`, 2026-11-19)
-- Friend.friendId · MissionAsset.missionId · Prompt.userId: ON DELETE CASCADE
-- FK'leri indekssizdi → her kullanıcı/görev silmesi tabloyu sıralı tarıyordu.
-- Mission.createdAt: `findFirst({ orderBy: { createdAt: 'desc' } })`.
--
-- 🔒 YALNIZ EKLEME: dört indeks; hiçbir sütun, değer, indeks silinmez ya da
--   değişmez; veri yazılmaz. ⚠ IDEMPOTENT (`IF NOT EXISTS`); `0_baseline`
--   aynası aynı dört adı taşır.
-- ⚠ KİLİT: `CREATE INDEX` tabloyu yazmaya karşı kilitler. Prisma göçü işlem
--   içinde koştuğu için `CONCURRENTLY` KULLANILMAZ. Prod tablosu büyükse
--   (özellikle "Friend") deploy düşük trafikte yapılmalı — canlı adım.

CREATE INDEX IF NOT EXISTS "Friend_friendId_idx" ON "Friend"("friendId");
CREATE INDEX IF NOT EXISTS "MissionAsset_missionId_idx" ON "MissionAsset"("missionId");
CREATE INDEX IF NOT EXISTS "Prompt_userId_idx" ON "Prompt"("userId");
CREATE INDEX IF NOT EXISTS "Mission_createdAt_idx" ON "Mission"("createdAt");
