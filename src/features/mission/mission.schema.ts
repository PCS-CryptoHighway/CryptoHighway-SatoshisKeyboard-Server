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
    // #495: panel «Mevcut sinyali güncelle»de boş Yön = null = temizle (sütun nullable).
    truePositionLabel: z.string().nullable().optional(),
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
  // #495: panel «Mevcut sinyali güncelle»de boş Yön = null = temizle (sütun nullable).
  truePositionLabel: z.string().nullable().optional(),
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
      // #496: boş liste = «varlıklara dokunma» (servis `[]`i yok sayar) — toplam denetimi yok.
      if (!assets || assets.length === 0) return true;
      const total = assets.reduce((sum, asset) => sum + asset.percentage, 0);
      return Math.abs(total - 100) < 0.1;
    },
    {
      message: 'Total percentage must be 100%',
    },
  ),
});

/**
 * OYUNCU DAĞITIMI — `POST /intel/execute` gövdesi (2026-09-10, cuzdan-havuz ① "boruyu bağla").
 *
 * iOS `ApplySignalSheet` oyuncuya varlık başına yüzde kaydırıcısı veriyor ve
 * "Total must be 100%" diye kapı koyuyordu; kaydırılan yüzdeler cihazda
 * ÖLÜYORDU — istek gövdesiz atılıyor, sunucu sinyalin varsayılan yüzdeleriyle
 * pozisyon açıyordu ([[feedback_ios_once_gelir]]: SwiftUI eksiltilmez, backend
 * geliştirilir). Gövde İSTEĞE BAĞLIDIR: gövdesiz istek = eski davranış
 * (sinyal varsayılanı); gövdeli istek = oyuncunun dağıtımı. Sembol kümesi ve
 * toplam kontrolü serviste (`uygulaOyuncuDagitimi`), döngünün gerçek varlık
 * listesine karşı yapılır — şema yalnız biçimi sınar.
 */
export const executeSignalRequestSchema = z.object({
  body: z
    .object({
      allocations: z
        .array(
          z.object({
            symbol: z.string().trim().min(1).max(20),
            percentage: z.number().finite().min(0).max(100),
          }),
        )
        .min(1)
        .max(20)
        .optional(),
    })
    .optional(),
});
export type ExecuteSignalBody = z.infer<typeof executeSignalRequestSchema>['body'];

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

