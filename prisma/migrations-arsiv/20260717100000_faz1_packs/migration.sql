-- AlterEnum
ALTER TYPE "PurchaseType" ADD VALUE 'PACK';

-- CreateTable
CREATE TABLE "PackDefinition" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "appleProductId" TEXT NOT NULL,
    "googleProductId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "itemsJson" JSONB,
    "priceUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "founderWindowHours" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PackDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PackDefinition_key_key" ON "PackDefinition"("key");
CREATE UNIQUE INDEX "PackDefinition_appleProductId_key" ON "PackDefinition"("appleProductId");
CREATE UNIQUE INDEX "PackDefinition_googleProductId_key" ON "PackDefinition"("googleProductId");
