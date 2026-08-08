-- MİSAFİR B3 — silinmeden sağ çıkan erken-kullanıcı çapası (FK'sız, bilinçli)
CREATE TABLE "EarlyUserGrantAnchor" (
    "id" TEXT NOT NULL,
    "emailHash" TEXT NOT NULL,
    "segment" "EarlyUserSegment" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EarlyUserGrantAnchor_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EarlyUserGrantAnchor_emailHash_key" ON "EarlyUserGrantAnchor"("emailHash");
