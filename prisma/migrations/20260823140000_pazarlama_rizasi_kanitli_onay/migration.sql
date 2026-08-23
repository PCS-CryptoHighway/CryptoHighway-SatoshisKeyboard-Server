-- PAZARLAMA RIZASI — KANITLI ONAY (READER_RUNBOOK §10 · seçenek C)
--
-- `UserNotificationPreference.allowedTopics` bir TERCİHTİR, bir RIZA KANITI
-- değil. Prod ölçümü: 43 kullanıcının 41'inde MARKETING açıktı ve HİÇBİRİ
-- bunu seçmemişti — varsayılan yazmıştı. Varsayılan açık olmak "opt-out"tur
-- ve KVKK/İYS'de geçerli rıza sayılmaz.
--
-- İYS kaydı altyapıdır: her alıcının onayını AYRI AYRI yüklemeyi ister.
-- Yüklenecek onay yoktu, çünkü kim/ne zaman/hangi metin TUTULMUYORDU.
--
-- Bu tablo o boşluğu kapatır. Geriye dönük VERİ DEĞİŞTİRİLMEZ: 41 satırdaki
-- açık bayrak yerinde kalır ama kanıtsız olduğu için gönderimi AÇMAZ —
-- kapı `getEligibleUserIdsForCampaign`de.
CREATE TABLE "MarketingConsent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "textVersion" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "iysUploadedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingConsent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MarketingConsent_userId_key" ON "MarketingConsent"("userId");
CREATE INDEX "MarketingConsent_revokedAt_idx" ON "MarketingConsent"("revokedAt");
CREATE INDEX "MarketingConsent_iysUploadedAt_idx" ON "MarketingConsent"("iysUploadedAt");

ALTER TABLE "MarketingConsent" ADD CONSTRAINT "MarketingConsent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
