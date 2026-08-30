-- Tier upgrade/crossgrade grant'leri için ayrı reason (subscription-purchase
-- upgrade branch'i; idempotency (subscriptionId, UPGRADE, monthIndex=tierLevel)).
ALTER TYPE "SubscriptionGrantReason" ADD VALUE 'UPGRADE';
