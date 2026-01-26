import { z } from 'zod';
import { SubscriptionStatus, PaymentProvider } from '@prisma/client';

export const createUserSubscriptionRequestSchema = z.object({
  body: z.object({
    userId: z.string().min(1, 'User ID is required'),
    subscriptionPlanId: z.string().min(1, 'Subscription plan ID is required'),
    storeProductId: z.string().optional(),
    originalTransactionId: z.string().optional(),
    latestTransactionId: z.string().optional(),
    platform: z.nativeEnum(PaymentProvider).optional(),
    startsAt: z.string().datetime().optional(),
    expiresAt: z.string().datetime().optional(),
    isAutoRenewing: z.boolean().optional(),
  }),
});

export const createUserSubscriptionCommandSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  subscriptionPlanId: z.string().min(1, 'Subscription plan ID is required'),
  storeProductId: z.string().optional(),
  originalTransactionId: z.string().optional(),
  latestTransactionId: z.string().optional(),
  platform: z.nativeEnum(PaymentProvider).optional(),
  startsAt: z.date().optional(),
  expiresAt: z.date().optional(),
  isAutoRenewing: z.boolean().optional(),
});

export const updateUserSubscriptionRequestSchema = z.object({
  body: z.object({
    status: z.nativeEnum(SubscriptionStatus).optional(),
    expiresAt: z.string().datetime().optional(),
    isAutoRenewing: z.boolean().optional(),
    cancelledAt: z.string().datetime().optional(),
  }),
  params: z.object({
    id: z.string().min(1, 'Subscription ID is required'),
  }),
});

export const updateUserSubscriptionCommandSchema = z.object({
  id: z.string().min(1, 'Subscription ID is required'),
  status: z.nativeEnum(SubscriptionStatus).optional(),
  expiresAt: z.date().optional(),
  isAutoRenewing: z.boolean().optional(),
  cancelledAt: z.date().optional(),
});

