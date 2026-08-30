-- CreateEnum
CREATE TYPE "SubscriptionGrantReason" AS ENUM ('EARLY_ADOPTER', 'FIRST_PURCHASE', 'MONTHLY_RENEWAL', 'RESTORE');

-- CreateTable
CREATE TABLE "SubscriptionGrantLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "reason" "SubscriptionGrantReason" NOT NULL,
    "monthIndex" INTEGER NOT NULL,
    "tierLevel" INTEGER NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionGrantLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionGrantLog_subscriptionId_reason_monthIndex_key" ON "SubscriptionGrantLog"("subscriptionId", "reason", "monthIndex");

-- CreateIndex
CREATE INDEX "SubscriptionGrantLog_userId_idx" ON "SubscriptionGrantLog"("userId");

-- CreateIndex
CREATE INDEX "SubscriptionGrantLog_grantedAt_idx" ON "SubscriptionGrantLog"("grantedAt");

-- AddForeignKey
ALTER TABLE "SubscriptionGrantLog" ADD CONSTRAINT "SubscriptionGrantLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionGrantLog" ADD CONSTRAINT "SubscriptionGrantLog_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "UserSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
