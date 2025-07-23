import { z } from 'zod';
import {
  createCategoryRequestSchema,
  createCategoryCommandSchema,
  updateCategoryRequestSchema,
  updateCategoryCommandSchema,
  deleteCategoryRequestSchema,
  getCategoryRequestSchema,
} from './category.schema';

export type CreateCategoryRequest = z.infer<typeof createCategoryRequestSchema>;
export type CreateCategoryCommand = z.infer<typeof createCategoryCommandSchema>;

export type UpdateCategoryRequest = z.infer<typeof updateCategoryRequestSchema>;
export type UpdateCategoryCommand = z.infer<typeof updateCategoryCommandSchema>;

export type DeleteCategoryRequest = z.infer<typeof deleteCategoryRequestSchema>;
export type GetCategoryRequest = z.infer<typeof getCategoryRequestSchema>;
