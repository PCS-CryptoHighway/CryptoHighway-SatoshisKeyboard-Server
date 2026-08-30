-- CreateTable
CREATE TABLE "UiErrorLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "url" TEXT,
    "userAgent" TEXT,
    "appVersion" TEXT,
    "locale" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UiErrorLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UiErrorLog_createdAt_idx" ON "UiErrorLog"("createdAt");

-- CreateIndex
CREATE INDEX "UiErrorLog_userId_createdAt_idx" ON "UiErrorLog"("userId", "createdAt");
