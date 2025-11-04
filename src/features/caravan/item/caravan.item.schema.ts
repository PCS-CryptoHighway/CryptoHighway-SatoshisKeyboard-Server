import { z } from 'zod';
import { CaravanItemStatus } from '@prisma/client';
import { tomorrowUtc00, toUtcMidnight } from '../../../utils/time';

const DAY_MS = 24 * 60 * 60 * 1000;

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
    status: z.nativeEnum(CaravanItemStatus).optional(),
    startsAt: z.any().transform(toUtcMidnight),
    endsAt: z.any().transform(toUtcMidnight),
  })
  .superRefine((v, ctx) => {
    const start = v.startsAt as Date;
    const end = v.endsAt as Date;

    if (isNaN(start.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startsAt must be a valid date',
        path: ['startsAt'],
      });
    }
    if (isNaN(end.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endsAt must be a valid date',
        path: ['endsAt'],
      });
    }
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return;

    if (start.getTime() < tomorrowUtc00().getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startsAt only future dates can be entered',
        path: ['startsAt'],
      });
    }

    if (end.getTime() - start.getTime() < DAY_MS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endsAt must be at least 1 day after startsAt',
        path: ['endsAt'],
      });
    }
  })
  .transform(v => ({
    ...v,
    status: CaravanItemStatus.SCHEDULED,
  }));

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
    startsAt: z.any().transform(toUtcMidnight).optional(),
    endsAt: z.any().transform(toUtcMidnight).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.startsAt) {
      if (isNaN((v.startsAt as Date).getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'startsAt must be a valid date',
          path: ['startsAt'],
        });
      }
    }

    if (v.endsAt) {
      if (isNaN((v.endsAt as Date).getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'endsAt must be a valid date',
          path: ['endsAt'],
        });
      }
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
  })
  .transform(v => {
    if (v.status === CaravanItemStatus.ENDED) {
      v.endsAt = toUtcMidnight(new Date());
    }
    return v;
  });
