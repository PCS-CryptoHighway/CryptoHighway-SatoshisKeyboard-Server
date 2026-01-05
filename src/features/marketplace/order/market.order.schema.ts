import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';

// ===================== REQUEST SCHEMAS =====================

export const createMarketOrderRequestSchema = z.object({
  body: z.object({
    tradePairId: z.string().uuid('tradePairId must be a valid UUID'),
    side: z.enum(['BUY', 'SELL']),
    type: z.enum(['LIMIT', 'MARKET']),
    price: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'price must be a positive number',
      })
      .optional(),
    quantity: z.number().int().min(1, 'quantity must be at least 1'),
  }),
});

export const cancelMarketOrderRequestSchema = idParamSchema;

export const getMarketQuoteRequestSchema = z.object({
  query: z.object({
    tradePairId: z.string().uuid('tradePairId must be a valid UUID'),
    side: z.enum(['BUY', 'SELL']),
    quantity: z.coerce.number().int().min(1, 'quantity must be at least 1'),
  }),
});

export const marketBuyRequestSchema = z.object({
  body: z.object({
    tradePairId: z.string().uuid('tradePairId must be a valid UUID'),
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
    tradePairId: z.string().uuid('tradePairId must be a valid UUID'),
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
  tradePairId: z.string().uuid('tradePairId must be a valid UUID'),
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
});

export const cancelMarketOrderCommandSchema = z.object({
  orderId: z.string().uuid('orderId must be a valid UUID'),
  userId: z.string().min(1, 'userId is required'),
});

export const marketBuyCommandSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  tradePairId: z.string().uuid('tradePairId must be a valid UUID'),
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
  tradePairId: z.string().uuid('tradePairId must be a valid UUID'),
  quantity: z.number().int().min(1, 'quantity must be at least 1'),
  minPrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'minPrice must be a positive number',
    })
    .transform(val => new Prisma.Decimal(val))
    .optional(),
});
