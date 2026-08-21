-- SATIN ALMA OLAY KAYDI (2026-08-21)
-- "Para alındı, ürün yok" anının tek izi. Grant patlayınca `$transaction`
-- geri alınıyor ve `Purchase` satırı da yazılmıyordu — yani Apple parayı
-- almışken bizde HİÇBİR kalıcı kayıt kalmıyordu.
-- Bu tablo BİLEREK transaction DIŞINDA yazılır.
-- ADDITIVE: yalnız yeni tablo, mevcut satırlara dokunulmaz.
CREATE TABLE IF NOT EXISTS "PurchaseIncident" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT,
    "productRef" TEXT,
    "stage" TEXT NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "payloadJson" JSONB,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PurchaseIncident_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PurchaseIncident_transactionId_idx" ON "PurchaseIncident"("transactionId");
CREATE INDEX IF NOT EXISTS "PurchaseIncident_userId_createdAt_idx" ON "PurchaseIncident"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "PurchaseIncident_resolvedAt_idx" ON "PurchaseIncident"("resolvedAt");
