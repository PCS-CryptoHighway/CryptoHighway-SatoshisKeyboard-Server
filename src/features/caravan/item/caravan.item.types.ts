export interface CaravanItemModel {
  id: string;
  itemId: string;
  storeProductId: string;
  status: string;
  name: string;
  imageUrl: string;
  defaultPrice: string;
  defaultPriceCurrency: string;
  googleProductId: string;
  appleProductId: string;
  startsAt: Date;
  endsAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
