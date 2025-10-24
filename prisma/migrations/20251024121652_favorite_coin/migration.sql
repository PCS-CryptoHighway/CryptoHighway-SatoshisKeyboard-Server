-- CreateTable
CREATE TABLE "FavoriteCoin" (
    "userId" TEXT NOT NULL,
    "coin" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FavoriteCoin_pkey" PRIMARY KEY ("userId","coin")
);

-- CreateIndex
CREATE INDEX "FavoriteCoin_userId_idx" ON "FavoriteCoin"("userId");

-- CreateIndex
CREATE INDEX "FavoriteCoin_userId_createdAt_idx" ON "FavoriteCoin"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "FavoriteCoin" ADD CONSTRAINT "FavoriteCoin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
