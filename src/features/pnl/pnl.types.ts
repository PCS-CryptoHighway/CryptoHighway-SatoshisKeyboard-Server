export interface PnLResponse {
  currentNetWorth: number;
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
  usdBalance: number;
  usdReserved: number;
  inventoryValue: number;
  total: number;
}

export type PnlPeriod = '24h' | '7d' | '30d' | 'all';

export interface UnifiedPnlStatsResponse {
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
