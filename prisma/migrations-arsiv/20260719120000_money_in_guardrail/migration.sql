-- MONEY IN guardrail — additive (elle yazılmış; shadow-db bozuk).
-- Purchase.packId: PACK alımlarının PackDefinition köprüsü — spend-velocity
-- hesabı + pack-spesifik non-consumable kontrolü (starter_099 founder'ı bozmasın).

-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN "packId" TEXT;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_packId_fkey" FOREIGN KEY ("packId") REFERENCES "PackDefinition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Purchase_packId_idx" ON "Purchase"("packId");
