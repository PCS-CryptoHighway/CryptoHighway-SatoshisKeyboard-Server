import { PaymentProvider, Platform } from '@prisma/client';
import { z } from 'zod';

const googleReceiptSchema = z.object({
  provider: z.literal(PaymentProvider.GOOGLE),
  productId: z.string().min(1),
  purchaseToken: z.string().min(1),
  packageName: z.string().min(1),
  isSandbox: z.boolean().optional(),
});

const appleReceiptSchema = z
  .object({
    provider: z.literal(PaymentProvider.APPLE),
    transactionId: z.string().optional(),
    signedTransactionInfo: z.string().optional(),
    appAccountToken: z.string().uuid().optional(),
    originalTransactionId: z.string().optional(),
    isSandbox: z.boolean().optional(),
  })
  .refine(val => !!val.transactionId || !!val.signedTransactionInfo, {
    message: 'Either transactionId or signedTransactionInfo must be provided',
  });

const receiptSchema = z.union([googleReceiptSchema, appleReceiptSchema]);

const basePurchaseSchema = {
  provider: z.nativeEnum(PaymentProvider),
  platform: z.nativeEnum(Platform),
  storeProductId: z.string().min(1, 'Store Product Id is required'),
  receipt: receiptSchema,
};

export const purchaseItemSchema = z.object({
  body: z.object({
    ...basePurchaseSchema,
    rotationItemId: z.string().uuid('Rotation Item Id must be a valid uuid'),
    quantity: z.number().int().positive('Quantity must be > 0'),
  }),
});

export const purchaseTopupSchema = z.object({
  body: z.object({
    ...basePurchaseSchema,
  }),
});
