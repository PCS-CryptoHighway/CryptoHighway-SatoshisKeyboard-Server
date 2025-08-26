import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

/** Oyun oluşturma isteği şeması. */
export const createGameRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required.'),
    description: z.string().min(1, 'Description is required.'),
    status: z.enum(['ACTIVE', 'INACTIVE']),
    icon: z.string().url('Icon must be a valid URL.'),
    gameCode: z.string().min(1, 'Game code is required.'),
  }),
});

/** Oyun oluşturma komutu şeması. */
export const createGameCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().min(1, 'Description is required.'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  icon: z.string().url('Icon must be a valid URL.'),
  gameCode: z.string().min(1, 'Game code is required.'),
});

/** Oyun güncelleme isteği şeması. */
export const updateGameRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is required.').optional(),
      description: z.string().min(1, 'Description is required.').optional(),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
      icon: z.string().url('Icon must be a valid URL.').optional(),
      gameCode: z.string().min(1, 'Game code is required.').optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

/** Oyun güncelleme komutu şeması. */
export const updateGameCommandSchema = z.object({
  id: z.string().min(1, 'ID is required.'),
  name: z.string().min(1, 'Name is required.').optional(),
  description: z.string().min(1, 'Description is required.').optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  icon: z.string().url('Icon must be a valid URL.').optional(),
  gameCode: z.string().min(1, 'Game code is required.').optional(),
});

export const deleteGameRequestSchema = idParamSchema;

export const getGameRequestSchema = idParamSchema;
