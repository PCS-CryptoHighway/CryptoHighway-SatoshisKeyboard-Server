import { z } from 'zod';
import { idParamSchema } from '../../core/types/schema';

/** Permission oluşturma isteği/komutu şemaları. */
export const createPermissionRequestSchema = z.object({
  body: z.object({
    resourceName: z.string().min(1, 'Resource Name is required'),
    action: z.string().min(1, 'Action is required'),
  }),
});
export const createPermissionCommandSchema = z.object({
  resourceName: z.string().min(1, 'Resource Name is required'),
  action: z.string().min(1, 'Action is required'),
});

/** Permission güncelleme isteği/komutu şemaları. */
export const updatePermissionRequestSchema = z.object({
  body: z
    .object({
      resourceName: z.string().min(1).optional(),
      action: z.string().min(1).optional(),
    })
    .strict(),
  params: idParamSchema.shape.params,
});
export const updatePermissionCommandSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  resourceName: z.string().min(1).optional(),
  action: z.string().min(1).optional(),
});

export const permissionIdParamSchema = idParamSchema;
