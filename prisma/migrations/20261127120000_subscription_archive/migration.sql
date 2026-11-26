-- #382 · DERSLER KARAR 183 (2026-11-27) · silinen hesabın abonelik izi
-- Hesap silinince `UserSubscription` ve `SubscriptionGrantLog` cascade ile gider; abonelik yolu
-- `Purchase` yazmadığı için `PurchaseArchive`a da iz düşmez. Bu tablo silinen aboneliğin KİŞİSİZ
-- kopyasını tutar (hesap kimliği yok): mağaza kimliği, plan izi, silme anındaki hâl ve iki grant
-- çapası (ilk paket verildi mi · verilmiş en yüksek aylık sıra). Yeni hesap aynı mağaza kimliğini
-- sunduğunda abonelik buradan geri kurulur (`src/features/subscription/abonelik-arsivi.ts`).
--
-- 🔒 YALNIZ EKLEME: tek yeni tablo + iki indeks; mevcut enum tipleri (`PaymentProvider`,
--   `SubscriptionStatus`) kullanılır. Hiçbir tablo, sütun, değer değişmez; veri yazılmaz
--   (daha önce silinmiş hesapların aboneliği geriye dönük doldurulamaz — satırları yok).
-- ⚠ IDEMPOTENT (`IF NOT EXISTS`); `0_baseline` aynası aynı dilimde (tests/ops/kurulum-tabani.test.ts).

CREATE TABLE IF NOT EXISTS "SubscriptionArchive" (
    "id" TEXT NOT NULL,
    "originalTransactionId" TEXT NOT NULL,
    "latestTransactionId" TEXT,
    "platform" "PaymentProvider" NOT NULL,
    "subscriptionPlanId" TEXT,
    "tierLevel" INTEGER,
    "status" "SubscriptionStatus" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "grantAnchorAt" TIMESTAMP(3),
    "isAutoRenewing" BOOLEAN NOT NULL,
    "isTest" BOOLEAN,
    "firstPurchaseGrantedAt" TIMESTAMP(3),
    "lastMonthlyIndex" INTEGER,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    "reboundAt" TIMESTAMP(3),

    CONSTRAINT "SubscriptionArchive_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SubscriptionArchive_platform_originalTransactionId_idx" ON "SubscriptionArchive"("platform", "originalTransactionId");
CREATE INDEX IF NOT EXISTS "SubscriptionArchive_archivedAt_idx" ON "SubscriptionArchive"("archivedAt");
