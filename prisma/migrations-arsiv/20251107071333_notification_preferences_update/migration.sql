/*
  Warnings:

  - You are about to drop the column `allowMarket` on the `UserNotificationPreference` table. All the data in the column will be lost.
  - You are about to drop the column `allowMarketing` on the `UserNotificationPreference` table. All the data in the column will be lost.
  - You are about to drop the column `allowSystem` on the `UserNotificationPreference` table. All the data in the column will be lost.
  - You are about to drop the column `allowTrade` on the `UserNotificationPreference` table. All the data in the column will be lost.
  - Made the column `userId` on table `DeviceToken` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "DeviceToken" ALTER COLUMN "userId" SET NOT NULL;

-- AlterTable
ALTER TABLE "UserNotificationPreference" DROP COLUMN "allowMarket",
DROP COLUMN "allowMarketing",
DROP COLUMN "allowSystem",
DROP COLUMN "allowTrade",
ADD COLUMN     "allowedTopics" "NotificationTopic"[];
