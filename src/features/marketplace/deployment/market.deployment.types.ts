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
  /**
   * 🔴 İLANIN SAHİBİ BİR OYUNCU MU, EV Mİ? (PK-ekonomi-11)
   *
   * KUSUR NEYDİ: kervan yüzeyi sistem tüccarının ilanını oyuncu ilanından
   * AYIRMIYORDU. Oyuncu, karşısında bir insan olduğunu sanarak pazarlık
   * ediyordu; oysa `system_caravan_trader` EVİN KENDİSİDİR. Bu, "sahte
   * kıtlık yok" ve "authenticity" yasalarının aynı ailesinden bir sessiz
   * yanılsamadır: yalan söylenmiyor ama gerçek de söylenmiyor.
   *
   * ⚠ TEK KAYNAK: `VENDOR_ID` sabiti (`vendor-liquidity.config.ts`). İkinci
   *   bir kimlik listesi yazılmaz — kural iki yerde dururken biri sessizce
   *   ayrışır ([[feedback_mutasyon_yesil_kalirsa]]).
   */
  sellerKind: 'PLAYER' | 'VENDOR';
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
  /**
   * 🔴 `lastPrice` TAZE Mİ? (2026-08-21, envanter [54])
   *
   * `update24hStats` 24 saatte işlem görmeyen bir çiftte `volume24h`,
   * `priceChange24h`, `high24h`, `low24h` alanlarını sıfırlar/nullar ama
   * `lastPrice`a DOKUNMAZ — eski değer olduğu gibi kalır ve ekranda "son
   * fiyat" diye görünür.
   *
   * PROD ÖLÇÜMÜ (salt-okur): 42 aktif çiftin **40'ı** 24 saatte işlem
   * görmemiş, **26'sı bayat `lastPrice` taşıyor**. Yaşlar 38 saatten
   * **626 saate** (26 gün) kadar — örn. `lastPrice=7`, son işlem 26 gün
   * önce; `lastPrice=40000`, 24 gün önce. Sayı gerçek ama BAĞLAMI yalan.
   *
   * Bu alan yeni bir kolon GEREKTİRMEZ: `high24h == null` zaten "son 24
   * saatte hiç işlem yok" demektir (aynı iş o alanı nullıyor). Türetilmiş
   * gerçek, ikinci bir yazma yolu açmadan taşınır.
   */
  lastPriceStale: boolean;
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
  /// Bkz. `TradePairView.lastPriceStale` — aynı gerçek, aynı türetme.
  /// İKİZ: tek yüzeyde düzeltilen kusur diğerinde yaşar.
  lastPriceStale: boolean;
  bestBid: string | null;
  bestAsk: string | null;
  bids: OrderBookEntry[];
  asks: OrderBookEntry[];
  availableForSale: number;
  availableForBuy: number;
};
