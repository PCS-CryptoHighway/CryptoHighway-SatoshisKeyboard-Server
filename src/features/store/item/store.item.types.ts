import z from 'zod';
import {
  createStoreItemCommandSchema,
  createStoreItemRequestSchema,
  getStoreItemRequestSchema,
} from './store.item.schema';
import { deleteItemRequestSchema } from '../../item/item.schema';

export type CreateStoreItemRequest = z.infer<typeof createStoreItemRequestSchema>;
export type CreateStoreItemCommand = z.infer<typeof createStoreItemCommandSchema>;

export type DeleteStoreItemRequest = z.infer<typeof deleteItemRequestSchema>;
export type GetStoreItemRequest = z.infer<typeof getStoreItemRequestSchema>;
