import { GameCurrency, StoreItemBidStatus } from '@prisma/client';

export interface UserStoreItemBidView {
  id: string;
  storeItemId: string;
  bidderId: string;
  bidderUsername: string;
  bidderAvatarUrl: string;
  bid: string;
  currency: GameCurrency;
  createdAt: Date;
  storeItemName: string;
  storeItemDescription: string;
  storeItemImageUrl: string;
  storeItemPrice: string;
  storeItemCurrency: GameCurrency;
  status: StoreItemBidStatus;
}
