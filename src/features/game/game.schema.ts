import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

export const createGameRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required.'),
    description: z.string().min(1, 'Description is required.'),
    status: z.string().min(1, 'Status is required.'),
    icon: z.string().url('Icon must be a valid URL.'),
    game_code: z.string().min(1, 'Game code is required.'),
  }),
});

export const createGameCommandSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().min(1, 'Description is required.'),
  status: z.string().min(1, 'Status is required.'),
  icon: z.string().url('Icon must be a valid URL.'),
  game_code: z.string().min(1, 'Game code is required.'),
});

export const updateGameRequestSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, 'Name is required.').optional(),
      description: z.string().min(1, 'Description is required.').optional(),
      status: z.string().min(1, 'Status is required.').optional(),
      icon: z.string().url('Icon must be a valid URL.').optional(),
      game_code: z.string().min(1, 'Game code is required.').optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});

export const updateGameCommandSchema = z.object({
  id: z.string().min(1, 'ID is required.'),
  name: z.string().min(1, 'Name is required.').optional(),
  description: z.string().min(1, 'Description is required.').optional(),
  status: z.string().min(1, 'Status is required.').optional(),
  icon: z.string().url('Icon must be a valid URL.').optional(),
  game_code: z.string().min(1, 'Game code is required.').optional(),
});

export const deleteGameRequestSchema = idParamSchema;

export const getGameRequestSchema = idParamSchema;
