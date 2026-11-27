-- #533 · «bir mağaza işlem kimliği en çok bir paket üretir» (2026-11-27) · abonelik işlem defteri
-- Paketin kilidi `SubscriptionGrantLog` (subscriptionId · reason · monthIndex) bir sayaçtır, ödemenin
-- kimliği değil: yükseltme ve süresi geçmiş dönüş paketi "son sıra + 1" ile yazıldığı için aynı mağaza
-- işlemi her sunulduğunda yeni bir paket doğuyordu (ölçüm: tests/subscription/islem-tek-paket.test.ts).
-- Bu tablo her mağaza işlemini BİR kez kaydeder (kişisiz: hesap kimliği yok, bağ yok); paketi bağlanmış
-- işlem hiçbir yoldan ikinci paketi üretmez (`src/features/subscription/grant/islem-defteri.ts`).
--
-- 🔒 YALNIZ EKLEME: tek yeni tablo + bir tekil indeks + bir indeks; mevcut enum tipleri
--   (`PaymentProvider`, `SubscriptionGrantReason`) kullanılır. Hiçbir tablo, sütun, değer değişmez;
--   veri yazılmaz (geçmiş işlemler geriye dönük doldurulmaz — satırın eski "son işlemi" ilk yeni
--   sunumda kodun kendisi tarafından deftere yazılır).
-- ⚠ IDEMPOTENT (`IF NOT EXISTS`); `0_baseline` aynası aynı dilimde (tests/ops/kurulum-tabani.test.ts).

CREATE TABLE IF NOT EXISTS "SubscriptionTransactionLedger" (
    "id" TEXT NOT NULL,
    "platform" "PaymentProvider" NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT NOT NULL,
    "grantReason" "SubscriptionGrantReason",
    "grantMonthIndex" INTEGER,
    "grantTierLevel" INTEGER,
    "grantedAt" TIMESTAMP(3),
    "source" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionTransactionLedger_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionTransactionLedger_platform_transactionId_key" ON "SubscriptionTransactionLedger"("platform", "transactionId");
CREATE INDEX IF NOT EXISTS "SubscriptionTransactionLedger_platform_originalTransactionI_idx" ON "SubscriptionTransactionLedger"("platform", "originalTransactionId");
