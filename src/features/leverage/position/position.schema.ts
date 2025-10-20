import { PositionSide } from '@prisma/client';
import z from 'zod';

export const createPositionRequestSchema = z.object({
  body: z.object({
    symbol: z.string().min(1, 'Symbol is required'),
    side: z.enum(['LONG', 'SHORT']),
    leverage: z.number().min(1, 'Leverage must be greater than 0'),
    marginUsd: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'sizeUsd must be a positive number',
    }),
  }),
});

export const createPositionCommandSchema = z.object({
  symbol: z
    .string()
    .min(1, 'Symbol is required')
    .transform(val => val.toUpperCase()),
  side: z.nativeEnum(PositionSide),
  leverage: z.number().min(1, 'Leverage must be greater than 0'),
  sizeUsd: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'sizeUsd must be a positive number',
  }),
  marginUsd: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'marginUsd must be a positive number',
  }),
  userId: z.string().min(1, 'User ID is required'),
});
