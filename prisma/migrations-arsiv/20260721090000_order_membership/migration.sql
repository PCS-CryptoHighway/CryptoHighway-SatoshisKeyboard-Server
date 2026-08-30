-- Order membership (ilk katılım işareti). Additive; idempotent.
CREATE TABLE IF NOT EXISTS "OrderMembership" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "order" TEXT NOT NULL,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderMembership_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "OrderMembership_userId_key" ON "OrderMembership"("userId");
