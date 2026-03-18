import { z } from 'zod';
import { CaravanItemStatus } from '@prisma/client';

const DAY_MS = 24 * 60 * 60 * 1000;

const parseDateValue = (value: unknown) => {
  const parsed = value instanceof Date ? new Date(value) : new Date(String(value));
  return parsed;
};

const validDateRefinement = (value: Date, ctx: z.RefinementCtx, field: string) => {
  if (Number.isNaN(value.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `${field} must be a valid date`,
      path: [field],
    });
  }
};

export const createCaravanItemRequestSchema = z.object({
  body: z.object({
    storeProductId: z.string().min(1, 'storeProductId is required'),
    itemId: z.string().min(1, 'itemId is required'),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  }),
});

export const createCaravanItemCommandSchema = z
  .object({
    storeProductId: z.string().min(1, 'storeProductId is required'),
    itemId: z.string().min(1, 'itemId is required'),
    startsAt: z.any().transform(parseDateValue),
    endsAt: z.any().transform(parseDateValue),
  })
  .superRefine((v, ctx) => {
    const start = v.startsAt as Date;
    const end = v.endsAt as Date;

    validDateRefinement(start, ctx, 'startsAt');
    validDateRefinement(end, ctx, 'endsAt');
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return;
    }

    if (end.getTime() - start.getTime() < DAY_MS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endsAt must be at least 1 day after startsAt',
        path: ['endsAt'],
      });
    }
  });

export const updateCaravanItemRequestSchema = z.object({
  body: z.object({
    status: z.nativeEnum(CaravanItemStatus).optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
  }),
});

export const updateCaravanItemCommandSchema = z
  .object({
    id: z.string().min(1),
    status: z.nativeEnum(CaravanItemStatus).optional(),
    startsAt: z.any().transform(parseDateValue).optional(),
    endsAt: z.any().transform(parseDateValue).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.startsAt) {
      validDateRefinement(v.startsAt as Date, ctx, 'startsAt');
    }

    if (v.endsAt) {
      validDateRefinement(v.endsAt as Date, ctx, 'endsAt');
    }

    if (v.startsAt && v.endsAt) {
      const start = v.startsAt as Date;
      const end = v.endsAt as Date;
      if (end.getTime() - start.getTime() < DAY_MS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'endsAt must be at least 1 day after startsAt',
          path: ['endsAt'],
        });
      }
    }
  });
