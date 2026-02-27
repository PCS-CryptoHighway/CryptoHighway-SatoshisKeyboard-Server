import { JsonValue } from '@prisma/client/runtime/library';

export interface UserItemListView {
  id: string;
  userId: string;
  itemId: string;
  quantity: number;
  availableQuantity: number;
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
  categoryId?: string | null;
}

export interface EquippedGameItemView extends UserGameItemView {
  equippedSlot: number | null; // null = not equipped
}
