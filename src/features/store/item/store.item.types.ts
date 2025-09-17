import z from 'zod';
import {
  createStoreItemCommandSchema,
  createStoreItemRequestSchema,
  getStoreItemRequestSchema,
} from './store.item.schema';
import { deleteItemRequestSchema } from '../../item/item.schema';
import { ItemView } from '../../item/item.types';

export type CreateStoreItemRequest = z.infer<typeof createStoreItemRequestSchema>;
export type CreateStoreItemCommand = z.infer<typeof createStoreItemCommandSchema>;

export type DeleteStoreItemRequest = z.infer<typeof deleteItemRequestSchema>;
export type GetStoreItemRequest = z.infer<typeof getStoreItemRequestSchema>;

export type StoreItemView = {
  id: string;
  itemId: string;
  sellerId: string;
} & Omit<ItemView, 'id'>;
