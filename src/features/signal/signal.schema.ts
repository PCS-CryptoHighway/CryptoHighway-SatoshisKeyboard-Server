import { z } from 'zod';

export const createSignalRequestSchema = z.object({
  body: z.object({
    truePosition: z.string(),
    btcPercentage: z.number(),
    ethPercentage: z.number(),
    cashPercentage: z.number(),
    currentMarket: z.string(),
    marketTrend: z.string(),
    trendValue: z.number(),
    mediumTermProbability: z.string(),
    mtpiValue: z.number(),
    longTermProbability: z.string(),
    ltpiValue: z.number(),
    description: z.string(),
  }),
});

export const createSignalCommandSchema = z.object({
  truePosition: z.string(),
  btcPercentage: z.number(),
  ethPercentage: z.number(),
  cashPercentage: z.number(),
  currentMarket: z.string(),
  marketTrend: z.string(),
  trendValue: z.number(),
  mediumTermProbability: z.string(),
  mtpiValue: z.number(),
  longTermProbability: z.string(),
  ltpiValue: z.number(),
  description: z.string(),
});
