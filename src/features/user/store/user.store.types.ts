import { GameCurrency, StoreItemBidStatus } from '@prisma/client';

// Kullanıcının bidlerinin listesini görüntülemek için kullanılır.
export interface StoreUserBidView {
  id: string;
  storeItemId: string;
  bid: string;
  currency: GameCurrency;
  createdAt: Date;
  storeItemName: string;
  storeItemDescription: string;
  storeItemImageUrl: string;
  storeItemPrice: string;
  storeItemCurrency: GameCurrency;
  storeItemQuantity: number;
  status: StoreItemBidStatus;
  note?: string;
}

// Kullanıcıya yapılan bidlerin listesini görüntülemek için kullanılır.
export interface StoreIncomingBidView extends StoreUserBidView, Bidder {}

interface Bidder {
  bidderId: string;
  bidderUsername: string;
  bidderAvatarUrl: string;
}

export interface UserStoreItemView {
  id: string;
  sellerId: string;
  name: string;
  description: string;
  imageUrl: string;
  price: string;
  currency: GameCurrency;
  createdAt: Date;
  quantity: number;
  note?: string;
}
