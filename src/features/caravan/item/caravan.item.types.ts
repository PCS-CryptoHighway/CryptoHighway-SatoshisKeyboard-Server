export interface CaravanItemModel {
  id: string;
  itemId: string;
  name: string;
  imageUrl: string;
  defaultPrice: number;
  defaultPriceCurrency: string;
  googleProductId: string;
  appleProductId: string;
  startsAt: Date;
  endsAt: Date;
}
