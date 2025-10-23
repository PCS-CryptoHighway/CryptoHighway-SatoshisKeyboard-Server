import { PositionCloseReason, PositionSide } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import z from 'zod';
import { idParamSchema } from '../../../core/types/schema';

export const createPositionRequestSchema = z.object({
  body: z.object({
    symbol: z.string().min(1, 'Symbol is required'),
    side: z.enum(['LONG', 'SHORT']),
    leverage: z.number().min(1, 'Leverage must be greater than 0'),
    marginUsd: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'sizeUsd must be a positive number',
    }),
    stopLossPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'stopLossPrice must be a positive number',
      })
      .optional(),
    takeProfitPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'takeProfitPrice must be a positive number',
      })
      .optional(),
  }),
});

export const createPositionCommandSchema = z.object({
  symbol: z
    .string()
    .min(1, 'Symbol is required')
    .transform(val => val.toUpperCase()),
  side: z.nativeEnum(PositionSide),
  leverage: z.number().min(1, 'Leverage must be greater than 0'),

  sizeUsd: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'sizeUsd must be a positive number',
    })
    .transform(val => new Decimal(val)),

  marginUsd: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'marginUsd must be a positive number',
    })
    .transform(val => new Decimal(val)),

  userId: z.string().min(1, 'User ID is required'),

  stopLossPrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'stopLossPrice must be a positive number',
    })
    .optional()
    .transform(val => (val ? new Decimal(val) : undefined)),

  takeProfitPrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'takeProfitPrice must be a positive number',
    })
    .optional()
    .transform(val => (val ? new Decimal(val) : undefined)),
});

export const addOrderRequestSchema = z.object({
  body: z.object({
    stopLossPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'stopLossPrice must be a positive number',
      })
      .optional()
      .transform(val => (val ? new Decimal(val) : undefined)),

    takeProfitPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'takeProfitPrice must be a positive number',
      })
      .optional()
      .transform(val => (val ? new Decimal(val) : undefined)),
  }),
  params: idParamSchema,
});

export const addOrderCommandSchema = z.object({
  positionId: z.string().min(1, 'Position ID is required'),
  userId: z.string().min(1, 'User ID is required'),
  stopLossPrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'stopLossPrice must be a positive number',
    })
    .optional()
    .transform(val => (val ? new Decimal(val) : undefined)),
  takeProfitPrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'takeProfitPrice must be a positive number',
    })
    .optional()
    .transform(val => (val ? new Decimal(val) : undefined)),
});

export const closePositionCommandSchema = z.object({
  positionId: z.string().min(1, 'Position ID is required'),
  closePrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'closePrice must be a positive number',
    })
    .optional()
    .transform(val => (val ? new Decimal(val) : undefined)),
  closeReason: z.nativeEnum(PositionCloseReason),
  userId: z.string().min(1, 'User ID is required'),
});
