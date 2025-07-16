import { z } from 'zod';
import {
  createItemCommandSchema,
  createItemRequestSchema,
  deleteItemRequestSchema,
  getItemRequestSchema,
  updateItemCommandSchema,
  updateItemRequestSchema,
} from './item.schema';

export type CreateItemRequest = z.infer<typeof createItemRequestSchema>;
export type CreateItemCommand = z.infer<typeof createItemCommandSchema>;

export type UpdateItemRequest = z.infer<typeof updateItemRequestSchema>;
export type UpdateItemCommand = z.infer<typeof updateItemCommandSchema>;

export type DeleteItemRequest = z.infer<typeof deleteItemRequestSchema>;
export type GetItemRequest = z.infer<typeof getItemRequestSchema>;
