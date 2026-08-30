-- DropIndex
DROP INDEX "NotificationCampaign_scheduledAt_idx";

-- DropIndex
DROP INDEX "NotificationCampaign_status_idx";

-- DropIndex
DROP INDEX "NotificationDelivery_queuedAt_idx";

-- DropIndex
DROP INDEX "NotificationDelivery_status_idx";

-- AlterTable
ALTER TABLE "NotificationCampaign" ALTER COLUMN "type" SET DEFAULT 'ONE_OFF',
ALTER COLUMN "status" SET DEFAULT 'SCHEDULED',
ALTER COLUMN "includeTopics" SET DEFAULT ARRAY['MARKETING']::"NotificationTopic"[],
ALTER COLUMN "excludeTopics" SET DEFAULT ARRAY[]::"NotificationTopic"[];

-- CreateIndex
CREATE INDEX "NotificationCampaign_status_scheduledAt_idx" ON "NotificationCampaign"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "NotificationDelivery_status_queuedAt_idx" ON "NotificationDelivery"("status", "queuedAt");
