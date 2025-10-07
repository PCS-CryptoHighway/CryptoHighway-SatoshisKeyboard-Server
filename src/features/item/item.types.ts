import { z } from 'zod';
import {
  changeUserItemStatusCommandSchema,
  createItemCommandSchema,
  createItemRequestSchema,
  deleteItemRequestSchema,
  getItemRequestSchema,
  updateItemCommandSchema,
  updateItemRequestSchema,
} from './item.schema';
import { UserItemStatus } from '@prisma/client';

export type CreateItemRequest = z.infer<typeof createItemRequestSchema>;
export type CreateItemCommand = z.infer<typeof createItemCommandSchema>;

export type UpdateItemRequest = z.infer<typeof updateItemRequestSchema>;
export type UpdateItemCommand = z.infer<typeof updateItemCommandSchema>;

export type DeleteItemRequest = z.infer<typeof deleteItemRequestSchema>;
export type GetItemRequest = z.infer<typeof getItemRequestSchema>;

export type ChangeUserItemStatusCommand = z.infer<typeof changeUserItemStatusCommandSchema>;

export type ItemView = {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  game: string;
  category: string;
};

export type UserItemView = {
  quantity: number;
  availableQuantity: number;
  userId: string;
  itemId: string;
} & ItemView;
