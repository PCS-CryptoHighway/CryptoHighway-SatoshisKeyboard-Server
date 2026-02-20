import { z } from 'zod';
import {
  createMarketOrderRequestSchema,
  createMarketOrderCommandSchema,
  cancelMarketOrderRequestSchema,
  getMarketQuoteRequestSchema,
  marketBuyRequestSchema,
  marketSellRequestSchema,
} from './market.order.schema';
import {
  MarketOrderSide,
  MarketOrderStatus,
  MarketOrderType,
  TradeQuoteAsset,
} from '@prisma/client';

export type CreateMarketOrderRequest = z.infer<typeof createMarketOrderRequestSchema>;
export type CreateMarketOrderCommand = z.infer<typeof createMarketOrderCommandSchema>;
export type CancelMarketOrderRequest = z.infer<typeof cancelMarketOrderRequestSchema>;
export type GetMarketQuoteRequest = z.infer<typeof getMarketQuoteRequestSchema>;
export type MarketBuyRequest = z.infer<typeof marketBuyRequestSchema>;
export type MarketSellRequest = z.infer<typeof marketSellRequestSchema>;

export type MarketOrderView = {
  id: string;
  userId: string;
  tradePairId: string;
  side: MarketOrderSide;
  type: MarketOrderType;
  status: MarketOrderStatus;
  price: string | null;
  quantity: number;
  filledQuantity: number;
  remainingQty: number;
  expiresAt: Date | null;
  createdAt: Date;
  filledAt: Date | null;
  cancelledAt: Date | null;
};

export type TradePairView = {
  id: string;
  baseItemId: string;
  baseItemName: string;
  baseItemImageUrl: string | null;
  quoteAsset: TradeQuoteAsset;
  quoteItemId: string | null;
  quoteItemName: string | null;
  quoteItemImageUrl: string | null;
  status: string;
  minQuantity: number;
  lastPrice: string | null;
  volume24h: string;
  priceChange24h: string;
  high24h: string | null;
  low24h: string | null;
};

export type MarketQuoteResult = {
  tradePairId: string;
  side: MarketOrderSide;
  quantity: number;
  estimatedPrice: string;
  estimatedTotal: string;
  availableQuantity: number;
  fills: Array<{
    price: string;
    quantity: number;
    total: string;
  }>;
};

export type OrderBookEntry = {
  price: string;
  quantity: number;
  orderCount: number;
};

export type MarketSnapshotView = {
  tradePairId: string;
  baseItemName: string;
  quoteAsset: TradeQuoteAsset;
  lastPrice: string | null;
  volume24h: string;
  priceChange24h: string;
  high24h: string | null;
  low24h: string | null;
  bestBid: string | null;
  bestAsk: string | null;
  bids: OrderBookEntry[];
  asks: OrderBookEntry[];
  availableForSale: number;
  availableForBuy: number;
};
