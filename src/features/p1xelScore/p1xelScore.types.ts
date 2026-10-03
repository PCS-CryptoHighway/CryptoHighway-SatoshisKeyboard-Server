export interface PnLResponse {
  currentNetWorth: number;
  /** Elde tutulup canlı fiyatı olmayan coinler — doluysa net değer eksik ölçüldü. */
  offlineCoins?: string[];
  pnl24h: {
    value: number;
    percentage: number;
  };
  pnl7d: {
    value: number;
    percentage: number;
  };
}

export interface NetWorthBreakdown {
  p1xBalance: number;
  p1xReserved: number;
  inventoryValue: number;
  total: number;
  /**
   * Elde tutulan (E8 > 0) ama canlı fiyatı OLMAYAN coinler (Server COIN dilimi,
   * 2026-10-02). Doluysa `inventoryValue` o coinleri İÇERMEZ ve toplam
   * ölçülemedi demektir: anlık görüntü YAZILMAZ (sahte PnL düşüşü olmasın).
   */
  offlineCoins: string[];
}

export type PnlPeriod = '24h' | '7d' | '30d' | 'all';

export interface UnifiedPnlStatsResponse {
  /** Elde tutulup canlı fiyatı olmayan coinler — doluysa net değer eksik ölçüldü. */
  offlineCoins?: string[];
  balance: {
    value: number;
    goldValue: number;
  };
  totalPnl: {
    value: number;
    percentage: number;
    trend: 'positive' | 'negative' | 'neutral';
  };
  unrealizedPnl: {
    value: number;
    percentage: number;
    trend: 'positive' | 'negative' | 'neutral';
  };
  realizedPnl: {
    value: number;
    percentage: number;
    trend: 'positive' | 'negative' | 'neutral';
  };
}
