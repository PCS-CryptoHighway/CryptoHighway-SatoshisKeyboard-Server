-- MALİ KAYIT ARŞİVİ (2026-08-21)
-- Hesap silindiğinde `Purchase` satırları Cascade ile gidiyordu; gizlilik
-- politikası §5 tam bunun istisnasını yazıyor ama kod onu kullanmıyordu.
-- Arşiv KİŞİSEL VERİ TAŞIMAZ: userId yok, hash de yok — yalnız Apple'ın kendi
-- işlem kimlikleri, tutar ve zaman. Bir iade webhook'unu eşleştirmeye yeter,
-- kişiye geri götürmeye yetmez.
--
-- ADDITIVE: yalnız yeni tablo. Mevcut hiçbir satıra dokunulmaz.
CREATE TABLE IF NOT EXISTS "PurchaseArchive" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT,
    "provider" "PaymentProvider" NOT NULL,
    "productRef" TEXT,
    "type" "PurchaseType" NOT NULL,
    "status" "PurchaseStatus" NOT NULL,
    "priceUsd" DECIMAL(10,2),
    "localPrice" DECIMAL(12,2),
    "localCurrency" TEXT,
    "purchasedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    CONSTRAINT "PurchaseArchive_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PurchaseArchive_originalTransactionId_idx" ON "PurchaseArchive"("originalTransactionId");
CREATE INDEX IF NOT EXISTS "PurchaseArchive_transactionId_idx" ON "PurchaseArchive"("transactionId");
CREATE INDEX IF NOT EXISTS "PurchaseArchive_archivedAt_idx" ON "PurchaseArchive"("archivedAt");
