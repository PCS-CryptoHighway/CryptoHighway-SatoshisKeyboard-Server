import { z } from 'zod';
import { CaravanItemStatus } from '@prisma/client';
import { tomorrowUtc00, toUtcMidnight } from '../../../utils/time';

const DAY_MS = 24 * 60 * 60 * 1000;

export const createCaravanItemRequestSchema = z.object({
  body: z.object({
    itemId: z.string(),
    storeProductId: z.string(),
    status: z.nativeEnum(CaravanItemStatus),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  }),
});

export const createCaravanItemCommandSchema = z
  .object({
    itemId: z.string().min(1),
    storeProductId: z.string().min(1),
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
        message: 'startsAt geçerli bir gün olmalı',
        path: ['startsAt'],
      });
    }
    if (isNaN(end.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endsAt geçerli bir gün olmalı',
        path: ['endsAt'],
      });
    }
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return;

    if (start.getTime() < tomorrowUtc00().getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startsAt yalnızca geleceğe girilebilir (en erken yarın UTC 00:00)',
        path: ['startsAt'],
      });
    }

    if (end.getTime() - start.getTime() < DAY_MS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endsAt, startsAt tarihinden en az 1 gün sonra olmalı',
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
    status: z.nativeEnum(CaravanItemStatus),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  }),
});

export const updateCaravanItemCommandSchema = z
  .object({
    id: z.string().uuid(),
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
        message: 'startsAt geçerli bir gün olmalı',
        path: ['startsAt'],
      });
    }
    if (isNaN(end.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endsAt geçerli bir gün olmalı',
        path: ['endsAt'],
      });
    }
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return;

    if (start.getTime() < tomorrowUtc00().getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startsAt yalnızca geleceğe girilebilir (en erken yarın UTC 00:00)',
        path: ['startsAt'],
      });
    }
    if (end.getTime() - start.getTime() < DAY_MS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endsAt, startsAt tarihinden en az 1 gün sonra olmalı',
        path: ['endsAt'],
      });
    }
  })
  .transform(v => ({
    ...v,
    status: CaravanItemStatus.SCHEDULED,
  }));
