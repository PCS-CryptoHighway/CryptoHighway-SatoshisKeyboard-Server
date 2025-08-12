import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { Decimal } from '@prisma/client/runtime/library';

const DD_MM_YYYY = /^\d{2}-\d{2}-\d{4}$/;

export const createRotationRequestSchema = z.object({
  body: z.object({
    type: z.enum(['WEEKLY', 'DAILY']),

    startsAt: z
      .string()
      .regex(DD_MM_YYYY, 'startsAt must be a date in DD-MM-YYYY format')
      .refine(str => {
        const [day, month, year] = str.split('-').map(Number);
        const dt = new Date(Date.UTC(year, month - 1, day));
        return (
          dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day
        );
      }, 'startsAt must be a valid calendar date'),
  }),
});

export const createRotationCommandSchema = z
  .object({
    type: z.enum(['WEEKLY', 'DAILY']),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  })
  .refine(data => new Date(data.startsAt) < new Date(data.endsAt), {
    message: 'startsAt must be before endsAt',
    path: ['startsAt'],
  })
  .refine(
    data => {
      const start = new Date(data.startsAt);
      const end = new Date(data.endsAt);
      const diffMs = end.getTime() - start.getTime();
      const dayMs = 24 * 60 * 60 * 1000;
      if (data.type === 'DAILY') return diffMs === 1 * dayMs;
      if (data.type === 'WEEKLY') return diffMs === 7 * dayMs;
      return true;
    },
    {
      message: 'For DAILY: exactly 1 day; for WEEKLY: exactly 7 days.',
      path: ['endsAt'],
    },
  );

export const updateRotationRequestSchema = z.object({
  body: z.object({
    type: z.enum(['WEEKLY', 'DAILY']).optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
  }),
  params: idParamSchema.shape.params,
});

export const updateRotationCommandSchema = z
  .object({
    id: z.string().min(1, 'ID is required'),
    type: z.enum(['WEEKLY', 'DAILY']).optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
  })
  .refine(
    data => {
      if (data.startsAt && data.endsAt) {
        return new Date(data.startsAt) < new Date(data.endsAt);
      }
      return true;
    },
    {
      message: 'startsAt must be before endsAt',
      path: ['startsAt'],
    },
  )
  .refine(
    data => {
      if (data.type && data.startsAt && data.endsAt) {
        const start = new Date(data.startsAt);
        const end = new Date(data.endsAt);
        const diffInMs = end.getTime() - start.getTime();
        const diffInDays = diffInMs / (1000 * 60 * 60 * 24);
        if (data.type === 'DAILY') return diffInDays === 1;
        if (data.type === 'WEEKLY') return diffInDays === 7;
      }
      return true;
    },
    {
      message: 'For DAILY type, the rotation must be exactly 1 day. For WEEKLY, it must be 7 days.',
      path: ['endsAt'],
    },
  );

export const deleteRotationRequestSchema = idParamSchema;
export const getRotationRequestSchema = idParamSchema;

export const addRotationItemsRequestSchema = z.object({
  body: z.object({
    items: z
      .array(
        z.object({
          itemId: z.string().min(1, 'Item ID is required'),
          price: z
            .string()
            .min(1, 'Price is required')
            .refine(val => !isNaN(Number(val)), {
              message: 'Price must be a valid number',
            })
            .refine(val => Number(val) > 0, {
              message: 'Price must be greater than 0',
            }),
          currency: z.string().min(1, 'Currency is required'),
          stock: z.number().int().nonnegative().optional(),
        }),
      )
      .min(1, 'At least one item must be provided'),
  }),
  params: idParamSchema.shape.params,
});

export const addRotationItemsCommandSchema = z.object({
  rotationId: z.string().min(1, 'Rotation ID is required'),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1, 'Item ID is required'),
        price: z
          .string()
          .min(1, 'Price is required')
          .refine(val => !isNaN(Number(val)), {
            message: 'Price must be a valid number',
          })
          .refine(val => Number(val) > 0, {
            message: 'Price must be greater than 0',
          })
          .transform(val => new Decimal(val)),
        currency: z.string().min(1, 'Currency is required'),
        stock: z.number().int().nonnegative().optional(),
      }),
    )
    .min(1, 'At least one item must be provided'),
});

export const deleteRotationItemsRequestSchema = z.object({
  body: z.object({
    itemIds: z.array(z.string().min(1, 'Item ID cannot be blank')).optional(),
    all: z.boolean().optional(),
  }),
  params: idParamSchema.shape.params,
});

export const deleteRotationItemsCommandSchema = z.object({
  rotationId: z.string().min(1, 'Rotation ID is required'),
  itemIds: z.array(z.string().min(1, 'Item ID cannot be blank')).optional(),
  all: z.boolean().optional(),
});
