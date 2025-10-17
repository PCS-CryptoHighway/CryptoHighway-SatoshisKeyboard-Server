-- CreateTable
CREATE TABLE "StoreSales" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT,
    "buyerId" TEXT,
    "storeItemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreSales_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreSales_sellerId_createdAt_idx" ON "StoreSales"("sellerId", "createdAt");

-- CreateIndex
CREATE INDEX "StoreSales_buyerId_createdAt_idx" ON "StoreSales"("buyerId", "createdAt");

-- CreateIndex
CREATE INDEX "idx_storesales_createdAt_id" ON "StoreSales"("createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "StoreSales_sellerId_buyerId_storeItemId_key" ON "StoreSales"("sellerId", "buyerId", "storeItemId");

-- AddForeignKey
ALTER TABLE "StoreSales" ADD CONSTRAINT "StoreSales_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSales" ADD CONSTRAINT "StoreSales_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSales" ADD CONSTRAINT "StoreSales_storeItemId_fkey" FOREIGN KEY ("storeItemId") REFERENCES "StoreItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
