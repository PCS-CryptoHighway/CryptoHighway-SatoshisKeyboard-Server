export interface UserItemListView {
  id: string;
  userId: string;
  itemId: string;
  quantity: number;
  availableQuantity: number;
  name: string;
  description: string;
  imageUrl: string;
}

export interface UserItemDetailView extends UserItemListView {
  gameId: string;
  categoryId: string;
  game: string;
  category: string;
}
