import { z } from 'zod';

export const signalAssetSchema = z.object({
  symbol: z.string().min(1),
  percentage: z.number().min(0).max(100),
});

export const executeRuleSchema = z.object({
  label: z.string(),
  cohort: z.enum(['BEFORE_CUTOFF', 'AFTER_CUTOFF', 'NO_SESSION', 'ALL']),
  cutoffDate: z.string().optional(),
  action: z.enum(['APPLY_DISPLAYED', 'OVERRIDE_ASSETS', 'BLOCK']),
  overrideAssets: z.array(signalAssetSchema).optional(),
  blockMessage: z.string().optional(),
});

export const createSignalRequestSchema = z.object({
  body: z.object({
    truePositionLabel: z.string().optional(),
    warningLabel: z.string().optional(),
    reasoning: z.string().optional(),
    currentMarket: z.string(),
    marketTrend: z.string(),
    trendValue: z.number(),
    mediumTermProbability: z.string(),
    mtpiValue: z.number(),
    longTermProbability: z.string(),
    ltpiValue: z.number(),
    description: z.string(),
    executeAllowed: z.boolean().optional(),
    executeRules: z.array(executeRuleSchema).optional(),
    assets: z.array(signalAssetSchema),
  }),
});

export const createSignalCommandSchema = z.object({
  truePositionLabel: z.string().optional(),
  warningLabel: z.string().optional(),
  reasoning: z.string().optional(),
  currentMarket: z.string(),
  marketTrend: z.string(),
  trendValue: z.number(),
  mediumTermProbability: z.string(),
  mtpiValue: z.number(),
  longTermProbability: z.string(),
  ltpiValue: z.number(),
  description: z.string(),
  executeAllowed: z.boolean().optional(),
  executeRules: z.array(executeRuleSchema).optional(),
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

export const updateSignalRequestSchema = z.object({
  body: z.object({
    truePositionLabel: z.string().optional(),
    warningLabel: z.string().nullable().optional(),
    reasoning: z.string().nullable().optional(),
    currentMarket: z.string().optional(),
    marketTrend: z.string().optional(),
    trendValue: z.number().optional(),
    mediumTermProbability: z.string().optional(),
    mtpiValue: z.number().optional(),
    longTermProbability: z.string().optional(),
    ltpiValue: z.number().optional(),
    description: z.string().optional(),
    executeAllowed: z.boolean().optional(),
    executeRules: z.array(executeRuleSchema).optional(),
    assets: z.array(signalAssetSchema).optional(),
  }),
});

export const updateSignalCommandSchema = z.object({
  truePositionLabel: z.string().optional(),
  warningLabel: z.string().nullable().optional(),
  reasoning: z.string().nullable().optional(),
  currentMarket: z.string().optional(),
  marketTrend: z.string().optional(),
  trendValue: z.number().optional(),
  mediumTermProbability: z.string().optional(),
  mtpiValue: z.number().optional(),
  longTermProbability: z.string().optional(),
  ltpiValue: z.number().optional(),
  description: z.string().optional(),
  executeAllowed: z.boolean().optional(),
  executeRules: z.array(executeRuleSchema).optional(),
  assets: z.array(signalAssetSchema).optional().refine(
    (assets) => {
      if (!assets) return true;
      const total = assets.reduce((sum, asset) => sum + asset.percentage, 0);
      return Math.abs(total - 100) < 0.1;
    },
    {
      message: 'Total percentage must be 100%',
    },
  ),
});

export const getSignalHistoryRequestSchema = z.object({
  query: z.object({
    cursor: z.string().optional(),
    limit: z
      .string()
      .optional()
      .transform(v => (v ? parseInt(v, 10) : 20))
      .refine(v => Number.isInteger(v) && v > 0 && v <= 100, {
        message: 'Limit must be between 1 and 100',
      }),
    from: z
      .string()
      .optional()
      .refine(v => v === undefined || !Number.isNaN(new Date(v).getTime()), {
        message: 'from must be a valid date string',
      }),
    to: z
      .string()
      .optional()
      .refine(v => v === undefined || !Number.isNaN(new Date(v).getTime()), {
        message: 'to must be a valid date string',
      }),
    includeCurrent: z
      .string()
      .optional()
      .transform(v => v === 'true'),
  }),
});

const VALID_EMOJIS = ['⚡️', '🪖', '🔥'];

export const reactToSignalRequestSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    emoji: z.string().max(4).refine(v => VALID_EMOJIS.includes(v), {
      message: `Emoji must be one of: ${VALID_EMOJIS.join(', ')}`,
    }),
  }),
});

export const getSignalReactionsRequestSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

