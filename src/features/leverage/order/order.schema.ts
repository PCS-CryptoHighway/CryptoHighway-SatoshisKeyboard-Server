import { OrderSource, OrderType, PositionMode, PositionSide } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import z from 'zod';

export const createOrderRequestSchema = z
  .object({
    body: z
      .object({
        symbol: z
          .string()
          .min(1, 'Symbol is required')
          .transform(s => s.toUpperCase().trim()),
        side: z.nativeEnum(PositionSide),
        type: z.nativeEnum(OrderType),

        // Not: optional, ama boş string gelirse invalid olsun
        price: z.preprocess(v => (v === '' ? undefined : v), z.coerce.string().optional()),

        mode: z.literal(PositionMode.MARKET), // TODO: Add crypto market mode

        marginUsd: z.coerce.string().refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
          message: 'Margin must be greater than 0',
        }),

        leverage: z.number().int().min(1, 'Leverage must be >= 1').max(1000, 'Leverage too high'),
      })
      .strict(),
  })
  .superRefine(({ body }, ctx) => {
    const { type, price } = body;

    if (type === 'LIMIT' && (price == null || String(price).trim() === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price is required for LIMIT orders',
        path: ['body', 'price'],
      });
    }

    if (type === 'MARKET' && price != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price must not be provided for MARKET orders',
        path: ['body', 'price'],
      });
    }
  });

/** ---------- COMMAND ---------- */
export const createOrderCommandSchema = z
  .object({
    symbol: z
      .string()
      .min(1)
      .transform(s => s.toUpperCase().trim()),
    side: z.nativeEnum(PositionSide),
    type: z.nativeEnum(OrderType),
    mode: z.nativeEnum(PositionMode),

    price: z
      .preprocess(v => (v === '' ? undefined : v), z.string().optional())
      .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'Price must be a positive number',
      })
      .transform(v => (v ? new Decimal(v) : undefined)),

    marginUsd: z
      .string()
      .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'Margin must be a positive number',
      })
      .transform(v => new Decimal(v)),

    leverage: z.number().int().min(1).max(1000),

    userId: z.string().min(1),
    source: z.nativeEnum(OrderSource),
  })
  .superRefine((cmd, ctx) => {
    if (cmd.type === 'LIMIT' && !cmd.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price required for LIMIT orders',
        path: ['price'],
      });
    }
    if (cmd.type === 'MARKET' && cmd.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price not allowed for MARKET orders',
        path: ['price'],
      });
    }
  })
  .transform(cmd => ({
    ...cmd,
    sizeUsd: cmd.marginUsd.mul(cmd.leverage),
  }));

export const editOrderRequestSchema = z.object({
  body: z.object({
    takeProfitPrice: z.preprocess(v => (v === '' ? undefined : v), z.string().optional()),
    stopLossPrice: z.preprocess(v => (v === '' ? undefined : v), z.string().optional()),
  }),
});

export const editOrderCommandSchema = z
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
