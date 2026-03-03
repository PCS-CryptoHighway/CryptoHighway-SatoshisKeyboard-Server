import {
  OrderSource,
  PositionCloseReason,
  PositionMode,
  PositionSide,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import z from 'zod';
import { idParamSchema } from '../../../core/types/schema';

export const createPositionCommandSchema = z
  .object({
    orderId: z.string().min(1, 'Order ID is required'),
    symbol: z
      .string()
      .min(1, 'Symbol is required')
      .transform(s => s.toUpperCase().trim()),
    side: z.nativeEnum(PositionSide),
    leverage: z.number().int().min(1, 'Leverage must be greater than 0').max(1000),
    mode: z.literal(PositionMode.MARKET), // TODO: Add crypto market mode
    marginUsd: z
      .string()
      .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'marginUsd must be a positive number',
      })
      .transform(v => new Decimal(v)),
    fee: z.number().int().min(0, 'Fee must be greater than 0').max(1000),
    entryPrice: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'entryPrice must be a positive number',
      })
      .transform(val => new Decimal(val)),
    userId: z.string().min(1, 'User ID is required'),
    source: z.nativeEnum(OrderSource).default(OrderSource.MARKETPLACE),
    stopLossPrice: z
      .preprocess(v => (v === '' ? undefined : v), z.string().optional())
      .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'stopLossPrice must be a positive number',
      })
      .transform(v => (v ? new Decimal(v) : undefined)),
    takeProfitPrice: z
      .preprocess(v => (v === '' ? undefined : v), z.string().optional())
      .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'takeProfitPrice must be a positive number',
      })
      .transform(v => (v ? new Decimal(v) : undefined)),
  })
  .strict()
  .transform(cmd => ({
    ...cmd,
    sizeUsd: cmd.marginUsd.mul(cmd.leverage),
  }));

export const addOrderRequestSchema = z.object({
  body: z.object({
    takeProfitPrice: z.preprocess(v => (v === '' ? undefined : v), z.string().optional()),
    stopLossPrice: z.preprocess(v => (v === '' ? undefined : v), z.string().optional()),
  }),
});

export const addOrderCommandSchema = z
  .object({
    takeProfitPrice: z
      .preprocess(v => (v === '' ? undefined : v), z.string().optional())
      .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'takeProfitPrice must be a positive number',
      })
      .transform(v => (v ? new Decimal(v) : undefined)),

    stopLossPrice: z
      .preprocess(v => (v === '' ? undefined : v), z.string().optional())
      .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'stopLossPrice must be a positive number',
      })
      .transform(v => (v ? new Decimal(v) : undefined)),
  })
  .superRefine(({ takeProfitPrice, stopLossPrice }, ctx) => {
    if (takeProfitPrice === undefined && stopLossPrice === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Nothing to update — no TP or SL provided',
        path: [],
      });
    }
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

export const closeAllPositionsSchema = z.object({
  side: z.nativeEnum(PositionSide).optional(),
});
