import { JsonValue } from '@prisma/client/runtime/library';

export interface UserItemListView {
  id: string;
  userId: string;
  itemId: string;
  itemCode: string;
  quantity: number;
  availableQuantity: number;
  level?: number;
  consumable?: boolean;
  name: string;
  description: string;
  imageUrl: string;
  metadata: JsonValue;
}

export interface UserItemDetailView extends UserItemListView {
  gameId?: string;
  categoryId?: string;
  game?: string;
  category?: string;
}

export interface UserGameItemView {
  id: string;
  itemCode: string;
  name: string;
  description: string;
  imageUrl: string;
  metadata: JsonValue;
  availableQuantity: number;
  categoryId?: string | null;
}

export interface EquippedGameItemView extends UserGameItemView {
  equippedSlot: number | null; // null = not equipped
}
