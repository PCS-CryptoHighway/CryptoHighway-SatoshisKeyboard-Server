import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';

const marketOrderExpiryInputSchema = z.union([
  z.literal('never'),
  z.string().datetime('expiresAt must be a valid ISO datetime'),
]);

// ===================== REQUEST SCHEMAS =====================

export const createMarketOrderRequestSchema = z.object({
  body: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    side: z.enum(['BUY', 'SELL']),
    type: z.enum(['LIMIT', 'MARKET']),
    price: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'price must be a positive number',
      })
      .optional(),
    quantity: z.number().int().min(1, 'quantity must be at least 1'),
    // Backward-compatible phase: optional for old clients. Missing => never.
    expiresAt: marketOrderExpiryInputSchema.optional(),
  }),
});

export const cancelMarketOrderRequestSchema = idParamSchema;

export const getMarketQuoteRequestSchema = z.object({
  query: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    side: z.enum(['BUY', 'SELL']),
    quantity: z.coerce.number().int().min(1, 'quantity must be at least 1'),
    // FIX (P3): kayma sınırı — verilirse tahmin sınır içi defteri sayar
    // (BUY→maxPrice tavanı, SELL→minPrice tabanı). İkisi de OPSİYONEL:
    // göndermeyen eski istemciler eski (sınırsız) tahmini alır.
    maxPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'maxPrice must be a positive number',
      })
      .optional(),
    minPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'minPrice must be a positive number',
      })
      .optional(),
  }),
});

export const marketBuyRequestSchema = z.object({
  body: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    quantity: z.number().int().min(1, 'quantity must be at least 1'),
    maxPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'maxPrice must be a positive number',
      })
      .optional(),
  }),
});

export const marketSellRequestSchema = z.object({
  body: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    quantity: z.number().int().min(1, 'quantity must be at least 1'),
    minPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'minPrice must be a positive number',
      })
      .optional(),
  }),
});

// ===================== COMMAND SCHEMAS =====================

export const createMarketOrderCommandSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  techNetworkId: z.string().min(1, 'techNetworkId is required'),
  side: z.enum(['BUY', 'SELL']),
  type: z.enum(['LIMIT', 'MARKET']),
  price: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'price must be a positive number',
    })
    .transform(val => new Prisma.Decimal(val))
    .optional(),
  quantity: z.number().int().min(1, 'quantity must be at least 1'),
  // FIX (audit #14): MARKET slippage sınırları. marketBuy/marketSell bunları string→Decimal
  // transform edip geçirir → burada zaten-Decimal kabul edilir (LIMIT createOrder'da undefined).
  maxPrice: z.instanceof(Prisma.Decimal).optional(),
  minPrice: z.instanceof(Prisma.Decimal).optional(),
  expiresAt: marketOrderExpiryInputSchema
    .optional()
    .transform(val => (val && val !== 'never' ? new Date(val) : null)),
}).superRefine((data, ctx) => {
  if (data.type === 'LIMIT' && data.expiresAt && data.expiresAt.getTime() <= Date.now()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['expiresAt'],
      message: 'expiresAt must be in the future',
    });
  }
});

export const cancelMarketOrderCommandSchema = z.object({
  orderId: z.string().uuid('orderId must be a valid UUID'),
  userId: z.string().min(1, 'userId is required'),
});

export const marketBuyCommandSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  techNetworkId: z.string().min(1, 'techNetworkId is required'),
  quantity: z.number().int().min(1, 'quantity must be at least 1'),
  maxPrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'maxPrice must be a positive number',
    })
    .transform(val => new Prisma.Decimal(val))
    .optional(),
});

export const marketSellCommandSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  techNetworkId: z.string().min(1, 'techNetworkId is required'),
  quantity: z.number().int().min(1, 'quantity must be at least 1'),
  minPrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'minPrice must be a positive number',
    })
    .transform(val => new Prisma.Decimal(val))
    .optional(),
});
