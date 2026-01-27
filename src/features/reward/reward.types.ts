export interface RewardItemPayload {
  type: 'ITEM';
  itemId: string;
  quantity: number;
}

export interface RewardCurrencyPayload {
  type: 'USD' | 'PCS' | 'GOLD';
  amount: string; // Decimal string
}

export type RewardPayload = RewardItemPayload | RewardCurrencyPayload;

export interface RewardEventPayload {
  type: string;
  userId: string;
  data?: any;
}
