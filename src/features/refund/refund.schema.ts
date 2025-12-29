import { z } from 'zod';
import { RefundReason } from '@prisma/client';

export const processRefundCommandSchema = z.object({
  purchaseId: z.string().uuid(),
  reason: z.nativeEnum(RefundReason),
  googleOrderId: z.string().optional(),
  notificationType: z.number().int().optional(),
});

export const listRefundsQuerySchema = z.object({
  take: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().uuid().optional(),
});

// Google Play RTDN Notification Types for Voided Purchases
export const GOOGLE_NOTIFICATION_TYPES = {
  SUBSCRIPTION_RECOVERED: 1,
  SUBSCRIPTION_RENEWED: 2,
  SUBSCRIPTION_CANCELED: 3,
  SUBSCRIPTION_PURCHASED: 4,
  SUBSCRIPTION_ON_HOLD: 5,
  SUBSCRIPTION_IN_GRACE_PERIOD: 6,
  SUBSCRIPTION_RESTARTED: 7,
  SUBSCRIPTION_PRICE_CHANGE_CONFIRMED: 8,
  SUBSCRIPTION_DEFERRED: 9,
  SUBSCRIPTION_PAUSED: 10,
  SUBSCRIPTION_PAUSE_SCHEDULE_CHANGED: 11,
  SUBSCRIPTION_REVOKED: 12,
  SUBSCRIPTION_EXPIRED: 13,

  // One-time products
  ONE_TIME_PRODUCT_PURCHASED: 1,
  ONE_TIME_PRODUCT_CANCELED: 2,
} as const;

// Voided purchase notification type
export const VOIDED_PURCHASE_TYPE = 2; // For oneTimeProductNotification
