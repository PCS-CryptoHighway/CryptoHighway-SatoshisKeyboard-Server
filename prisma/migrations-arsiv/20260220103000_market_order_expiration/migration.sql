-- Add expiry support to marketplace limit orders
ALTER TABLE "MarketOrder"
ADD COLUMN "expiresAt" TIMESTAMP(3);

CREATE INDEX "MarketOrder_type_status_expiresAt_idx"
ON "MarketOrder"("type", "status", "expiresAt");

-- Notification template for expired marketplace orders
INSERT INTO "NotificationTemplate" (
  "id",
  "key",
  "title",
  "body",
  "data",
  "deepLink",
  "imageUrl",
  "sound",
  "createdById",
  "createdAt",
  "updatedAt"
)
VALUES (
  'marketplace-order-expired-template',
  'marketplace_order_expired',
  'Limit order expired',
  'Your {{pair}} {{side}} limit order expired and was cancelled automatically.',
  '{}'::jsonb,
  '/market/orders',
  NULL,
  NULL,
  NULL,
  NOW(),
  NOW()
)
ON CONFLICT ("key") DO UPDATE
SET
  "title" = EXCLUDED."title",
  "body" = EXCLUDED."body",
  "deepLink" = EXCLUDED."deepLink",
  "updatedAt" = NOW();
