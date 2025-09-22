import { StoreItemBidStatus, GameCurrency } from '@prisma/client';

export interface StoreItemBidView {
  id: string;
  itemId: string;
  itemName: string;
  itemDescription: string;
  itemImageUrl: string;
  itemPrice: string;
  bid: string;
  currency: GameCurrency;
  createdAt: Date;
  updatedAt: Date;
  status: StoreItemBidStatus;
}
