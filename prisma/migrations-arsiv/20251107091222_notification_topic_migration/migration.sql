/*
  Warnings:

  - The values [MARKET,FRIEND] on the enum `NotificationTopic` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "NotificationTopic_new" AS ENUM ('SYSTEM', 'MARKETPLACE', 'TRADE', 'MARKETING', 'SOCIAL');
ALTER TABLE "UserNotificationPreference" ALTER COLUMN "allowedTopics" DROP DEFAULT;
ALTER TABLE "UserNotificationPreference" ALTER COLUMN "allowedTopics" TYPE "NotificationTopic_new"[] USING ("allowedTopics"::text::"NotificationTopic_new"[]);
ALTER TABLE "NotificationCampaign" ALTER COLUMN "includeTopics" TYPE "NotificationTopic_new"[] USING ("includeTopics"::text::"NotificationTopic_new"[]);
ALTER TABLE "NotificationCampaign" ALTER COLUMN "excludeTopics" TYPE "NotificationTopic_new"[] USING ("excludeTopics"::text::"NotificationTopic_new"[]);
ALTER TABLE "NotificationDelivery" ALTER COLUMN "topic" TYPE "NotificationTopic_new" USING ("topic"::text::"NotificationTopic_new");
ALTER TYPE "NotificationTopic" RENAME TO "NotificationTopic_old";
ALTER TYPE "NotificationTopic_new" RENAME TO "NotificationTopic";
DROP TYPE "NotificationTopic_old";
ALTER TABLE "UserNotificationPreference" ALTER COLUMN "allowedTopics" SET DEFAULT ARRAY['SYSTEM', 'MARKETPLACE', 'TRADE', 'MARKETING', 'SOCIAL']::"NotificationTopic"[];
COMMIT;

-- AlterTable
ALTER TABLE "UserNotificationPreference" ALTER COLUMN "allowedTopics" SET DEFAULT ARRAY['SYSTEM', 'MARKETPLACE', 'TRADE', 'MARKETING', 'SOCIAL']::"NotificationTopic"[];
