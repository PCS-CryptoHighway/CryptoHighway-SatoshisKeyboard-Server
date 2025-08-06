import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { Decimal, Param } from '@prisma/client/runtime/library';

export const createRotationRequestSchema = z.object({
  body: z.object({
    type: z.enum(['WEEKLY', 'DAILY']),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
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
      const diffInMs = end.getTime() - start.getTime();
      const diffInDays = diffInMs / (1000 * 60 * 60 * 24);
      if (data.type === 'DAILY') return diffInDays === 1;
      if (data.type === 'WEEKLY') return diffInDays === 7;
      return true;
    },
    {
      message: 'For DAILY type, the rotation must be exactly 1 day. For WEEKLY, it must be 7 days.',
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
