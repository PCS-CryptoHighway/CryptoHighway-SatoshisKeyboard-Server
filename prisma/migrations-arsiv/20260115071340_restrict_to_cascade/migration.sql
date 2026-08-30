-- DropForeignKey
ALTER TABLE "StoreItem" DROP CONSTRAINT "StoreItem_itemId_fkey";

-- DropForeignKey
ALTER TABLE "StoreItem" DROP CONSTRAINT "StoreItem_userItemId_fkey";

-- DropForeignKey
ALTER TABLE "TopUp" DROP CONSTRAINT "TopUp_storeProductId_fkey";

-- DropForeignKey
ALTER TABLE "UserSubscription" DROP CONSTRAINT "UserSubscription_subscriptionPlanId_fkey";

-- AddForeignKey
ALTER TABLE "TopUp" ADD CONSTRAINT "TopUp_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSubscription" ADD CONSTRAINT "UserSubscription_subscriptionPlanId_fkey" FOREIGN KEY ("subscriptionPlanId") REFERENCES "SubscriptionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
