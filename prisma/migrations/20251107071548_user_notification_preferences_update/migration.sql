-- AlterTable
ALTER TABLE "UserNotificationPreference" ALTER COLUMN "allowedTopics" SET DEFAULT ARRAY['SYSTEM', 'MARKET', 'TRADE', 'MARKETING', 'FRIEND']::"NotificationTopic"[];
