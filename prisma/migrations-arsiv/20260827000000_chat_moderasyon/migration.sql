-- SOHBET + MODERASYON — ÜÇÜ BİRDEN (M2, 2026-08-27)
--
-- ═══ NEDEN ÜÇÜ AYNI MIGRATION'DA ════════════════════════════════════════
-- App Store 1.2 (UGC): kullanıcı içeriği taşıyan bir uygulama **filtre +
-- rapor + engelleme** üçünü BİRDEN taşımak zorundadır. Biri eksikse özellik
-- reddedilir — ve "sonra ekleriz" demek, chat'i açık bırakıp red riskini
-- taşımak demektir.
--
-- Bu yüzden `ChatMessage` tek başına doğmaz. Filtre zaten kodda
-- (`src/utils/profane.ts`, EN + TR sözlük); eksik olan iki tablo burada.
--
-- ═══ SİLME YOK, GİZLEME VAR ═════════════════════════════════════════════
-- `ChatMessage.hiddenAt` — moderasyon mesajı GİZLER, silmez
-- ([[feedback_transform_dont_delete]]). Silinen mesaj raporun kanıtını da
-- siler ve tekrar eden bir kullanıcıyı görünmez kılar; ikinci raporda
-- "ilk kez" gibi görünür.
--
-- ═══ ENGELLEME ÇİFT YÖNLÜ UYGULANIR ═════════════════════════════════════
-- Satır tek yönlü (`blocker` → `blocked`) ama SERVİS iki yönlü okur:
-- engelleyen, engellenenin mesajını görmez VE engellenen, engelleyene DM
-- atamaz. Tek yönlü uygulanırsa engelleme bir tercih olur, bir KORUMA değil.

CREATE TABLE IF NOT EXISTS "ChatMessage" (
  "id"        TEXT NOT NULL,
  "channel"   TEXT NOT NULL,
  "senderId"  TEXT NOT NULL,
  "body"      VARCHAR(300) NOT NULL,
  "hiddenAt"  TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "UserBlock" (
  "id"        TEXT NOT NULL,
  "blockerId" TEXT NOT NULL,
  "blockedId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserBlock_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ChatReport" (
  "id"         TEXT NOT NULL,
  "messageId"  TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "reason"     TEXT NOT NULL,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatReport_pkey" PRIMARY KEY ("id")
);

-- Kanal okuması zaman sıralı; sohbet her zaman "son N mesaj" sorar.
CREATE INDEX IF NOT EXISTS "ChatMessage_channel_createdAt_idx" ON "ChatMessage"("channel", "createdAt");
-- Bir kullanıcının tüm mesajları — moderasyon incelemesi bunu sorar.
CREATE INDEX IF NOT EXISTS "ChatMessage_senderId_createdAt_idx" ON "ChatMessage"("senderId", "createdAt");

-- 🔴 Aynı kullanıcı aynı kişiyi iki kez engelleyemez; aksi hâlde "engelli mi"
-- sorgusu satır SAYISINA bakan bir yerde yanlış cevap verirdi.
CREATE UNIQUE INDEX IF NOT EXISTS "UserBlock_blockerId_blockedId_key" ON "UserBlock"("blockerId", "blockedId");
-- "Beni kim engelledi" — DM kapısı bunu sorar.
CREATE INDEX IF NOT EXISTS "UserBlock_blockedId_idx" ON "UserBlock"("blockedId");

-- 🔴 Aynı kullanıcı aynı mesajı İKİ KEZ raporlayamaz. Yoksa tek kişi bir
-- mesajı istediği kadar "çok raporlanmış" gösterebilirdi — moderasyon
-- kuyruğunu tek başına doldurmak bir saldırı yüzeyidir.
CREATE UNIQUE INDEX IF NOT EXISTS "ChatReport_messageId_reporterId_key" ON "ChatReport"("messageId", "reporterId");
CREATE INDEX IF NOT EXISTS "ChatReport_messageId_idx" ON "ChatReport"("messageId");

ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_senderId_fkey"
  FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockerId_fkey"
  FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockedId_fkey"
  FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatReport" ADD CONSTRAINT "ChatReport_messageId_fkey"
  FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatReport" ADD CONSTRAINT "ChatReport_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
