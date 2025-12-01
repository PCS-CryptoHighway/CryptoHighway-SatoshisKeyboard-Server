import { z } from 'zod';

export const signalAssetSchema = z.object({
  symbol: z.string().min(1),
  percentage: z.number().min(0).max(100),
});

export const createSignalRequestSchema = z.object({
  body: z.object({
    truePositionLabel: z.string().optional(),
    currentMarket: z.string(),
    marketTrend: z.string(),
    trendValue: z.number(),
    mediumTermProbability: z.string(),
    mtpiValue: z.number(),
    longTermProbability: z.string(),
    ltpiValue: z.number(),
    description: z.string(),
    assets: z.array(signalAssetSchema),
  }),
});

export const createSignalCommandSchema = z.object({
  truePositionLabel: z.string().optional(),
  currentMarket: z.string(),
  marketTrend: z.string(),
  trendValue: z.number(),
  mediumTermProbability: z.string(),
  mtpiValue: z.number(),
  longTermProbability: z.string(),
  ltpiValue: z.number(),
  description: z.string(),
  assets: z.array(signalAssetSchema).refine(
    assets => {
      const total = assets.reduce((sum, asset) => sum + asset.percentage, 0);
      return Math.abs(total - 100) < 0.1;
    },
    {
      message: 'Total percentage must be 100%',
    },
  ),
});
