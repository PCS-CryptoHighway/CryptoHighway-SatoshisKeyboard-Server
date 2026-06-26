export interface RewardItemPayload {
  type: 'ITEM';
  // FIX (audit HIGH): grant addUserItemByCode KULLANIR (item KODU). Eski alan adı 'itemId'
  // idi ama reward.service `reward.itemCode` okuyordu → ITEM ödülü undefined kod ile
  // kırılıyordu (FIRST_N item ödülü çalışmıyordu). itemCode'a hizalandı.
  itemCode: string;
  quantity: number;
}

export interface RewardCurrencyPayload {
  type: 'P1X' | 'GOLD'; // (eski 'GOLD' | 'GOLD' duplicate typo idi)
  amount: string; // Decimal string
}

export type RewardPayload = RewardItemPayload | RewardCurrencyPayload;

export interface RewardEventPayload {
  type: string;
  userId: string;
  data?: any;
}
