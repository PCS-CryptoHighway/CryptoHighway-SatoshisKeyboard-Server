import { z } from 'zod';
import { PaymentProvider, PurchaseType } from '@prisma/client';

const baseRequestSchema = z.object({
  provider: z.nativeEnum(PaymentProvider),
  receipt: z.string(),
});

const itemRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.ITEM),
  caravanItemId: z.string().min(1, 'Invalid Caravan Item ID'),
  topupId: z.undefined().optional(), // ITEM ise topupId olmamalı
});

const topupRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.TOPUP),
  topupId: z.string().min(1, 'Invalid Topup ID'),
  caravanItemId: z.undefined().optional(), // TOPUP ise caravanItemId olmamalı
});

export const createPurchaseRequestSchema = z.object({
  body: z.discriminatedUnion('type', [itemRequestSchema, topupRequestSchema]),
});

// --- COMMAND ŞEMASI (Servis Katmanı için) ---
const baseCommandSchema = z.object({
  userId: z.string(),
  provider: z.nativeEnum(PaymentProvider),
  receipt: z.string(),
});

export const itemPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.ITEM),
  caravanItemId: z.string(),
});

export const topupPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.TOPUP),
  topupId: z.string(),
});

/// FAZ-1 — çok-içerikli paket satın alma (Genesis Founder vb.).
/// packProductId = Apple/Google product id (istemci StoreKit'ten bilir).
export const packPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.PACK),
  packProductId: z.string(),
});

export const createPurhaseCommandSchema = z.discriminatedUnion('type', [
  itemPurchaseCommandSchema,
  topupPurchaseCommandSchema,
  packPurchaseCommandSchema,
]);

export type PurchaseCommand = z.infer<typeof createPurhaseCommandSchema>;
