-- DropForeignKey
ALTER TABLE "CaravanRotationItem" DROP CONSTRAINT "CaravanRotationItem_storeProductId_fkey";

-- AddForeignKey
ALTER TABLE "CaravanRotationItem" ADD CONSTRAINT "CaravanRotationItem_storeProductId_fkey" FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;
