import { GameCurrency } from '@prisma/client';

export interface StoreSaleView {
  id: string;
  sellerId: string;
  buyerId: string;
  storeItemId: string;
  storeItemName: string;
  storeItemDescription: string;
  storeItemImageUrl: string;
  storeItemPrice: string;
  storeItemSoldPrice?: string | null;
  storeItemCurrency: GameCurrency;
  createdAt: Date;
}
