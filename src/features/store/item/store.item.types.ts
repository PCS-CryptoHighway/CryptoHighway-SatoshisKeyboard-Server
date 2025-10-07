import z from 'zod';
import {
  createStoreItemCommandSchema,
  createStoreItemRequestSchema,
  getStoreItemRequestSchema,
} from './store.item.schema';
import { deleteItemRequestSchema } from '../../item/item.schema';
import { GameCurrency, StoreItemStatus } from '@prisma/client';

export type CreateStoreItemRequest = z.infer<typeof createStoreItemRequestSchema>;
export type CreateStoreItemCommand = z.infer<typeof createStoreItemCommandSchema>;

export type DeleteStoreItemRequest = z.infer<typeof deleteItemRequestSchema>;
export type GetStoreItemRequest = z.infer<typeof getStoreItemRequestSchema>;

export type StoreItemListView = {
  id: string;
  sellerId: string;
  name: string;
  description: string;
  imageUrl: string;
  quantity: number;
  price: string;
  currency: GameCurrency;
  createdAt: Date;
  note?: string;
};
