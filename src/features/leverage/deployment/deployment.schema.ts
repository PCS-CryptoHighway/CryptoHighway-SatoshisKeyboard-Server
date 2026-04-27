import { DeploymentSource, DeploymentType, MissionMode, DeploymentSide } from '@prisma/client';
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
        // Plan §57 — Apple-safe input accept. iOS LONG/SHORT gönderir;
        // backward-compat ATTACK/REINFORCE legacy değerleri de hâlâ
        // kabul edilir. Preprocess normalize ATTACK/REINFORCE → DB enum.
        side: z.preprocess(
          (v) => v === 'LONG' ? 'ATTACK' : v === 'SHORT' ? 'REINFORCE' : v,
          z.nativeEnum(DeploymentSide),
        ),
        type: z.nativeEnum(DeploymentType),

        // Not: optional, ama boş string gelirse invalid olsun
        price: z.preprocess(v => (v === '' ? undefined : v), z.coerce.string().optional()),

        mode: z.literal(MissionMode.MARKET), // TODO: Add additional mission modes

        baseEnergy: z.coerce.string().refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
          message: 'Margin must be greater than 0',
        }),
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
    side: z.nativeEnum(DeploymentSide),
    type: z.nativeEnum(DeploymentType),
    mode: z.nativeEnum(MissionMode),

    price: z
      .preprocess(v => (v === '' ? undefined : v), z.string().optional())
      .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'Price must be a positive number',
      })
      .transform(v => (v ? new Decimal(v) : undefined)),

    baseEnergy: z
      .string()
      .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'Margin must be a positive number',
      })
      .transform(v => new Decimal(v)),

    powerMultiplier: z.number().int().min(1),

    userId: z.string().min(1),
    source: z.nativeEnum(DeploymentSource),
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
    energyP1x: cmd.baseEnergy.mul(cmd.powerMultiplier),
  }));

// editOrder schemas removed — SL/TP no longer supported
