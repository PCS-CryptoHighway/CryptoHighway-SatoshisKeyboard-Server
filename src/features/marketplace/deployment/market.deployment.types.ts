import { z } from 'zod';
import {
  createMarketOrderRequestSchema,
  createMarketOrderCommandSchema,
  cancelMarketOrderRequestSchema,
  getMarketQuoteRequestSchema,
  marketBuyRequestSchema,
  marketSellRequestSchema,
} from './market.deployment.schema';
import {
  MarketDeploymentSide,
  MarketDeploymentStatus,
  MarketDeploymentType,
  NetworkQuoteAsset,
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
  techNetworkId: string;
  side: MarketDeploymentSide;
  type: MarketDeploymentType;
  status: MarketDeploymentStatus;
  price: string | null;
  quantity: number;
  filledQuantity: number;
  remainingQty: number;
  expiresAt: Date | null;
  createdAt: Date;
  filledAt: Date | null;
  cancelledAt: Date | null;
  /**
   * OYUNCUYA GÖRÜNEN KİMLİK (2026-08-17) — yalnız `listUserOrders` doldurur.
   *
   * "EMİRLERİM" yüzeyi bu alanlar olmadan satırda `techNetworkId` uuid'si
   * göstermek zorunda kalırdı; motorun §3.3 kuralı (ÜRÜN ≠ ÇÖZÜM) sistemin
   * iç kimliğini oyuncuya dayatmayı yasaklar. Opsiyonel çünkü create/cancel
   * yanıtları bu bilgiyi taşımaz ve taşımak zorunda değil.
   */
  baseItemName?: string;
  baseItemImageUrl?: string | null;
  baseItemCode?: string | null;
};

export type TradePairView = {
  id: string;
  baseItemId: string;
  baseItemName: string;
  baseItemImageUrl: string | null;
  /// iOS ItemIcon yerel pixel-art eşlemesi (2026-07-16)
  baseItemCode: string | null;
  quoteAsset: NetworkQuoteAsset;
  quoteItemId: string | null;
  quoteItemName: string | null;
  quoteItemImageUrl: string | null;
  quoteItemCode: string | null;
  status: string;
  minQuantity: number;
  lastPrice: string | null;
  volume24h: string;
  priceChange24h: string;
  high24h: string | null;
  low24h: string | null;
};

export type MarketQuoteResult = {
  techNetworkId: string;
  side: MarketDeploymentSide;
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
  techNetworkId: string;
  baseItemName: string;
  quoteAsset: NetworkQuoteAsset;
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
