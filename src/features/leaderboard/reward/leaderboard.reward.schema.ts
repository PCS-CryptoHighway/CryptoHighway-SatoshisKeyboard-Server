import { z } from 'zod';
import { LeaderboardPeriodType } from '@prisma/client';

export const rewardItemSchema = z.object({
  // FIX (audit MEDIUM): 'GOLD' enum'da iki kez vardı (kopya). P1X/GOLD/ITEM kanonik.
  type: z.enum(['P1X', 'GOLD', 'ITEM']),
  amount: z.number().min(0),
  itemCode: z.string().optional(), // Required if type is ITEM
});

export const rewardTierSchema = z.object({
  minRank: z.number().int().min(1),
  maxRank: z.number().int().min(1),
  rewards: z.array(rewardItemSchema),
});

export const createRewardConfigSchema = z.object({
  body: z.object({
    // Tahta kümesi burada değil serviste denetlenir (`odul-tahtasi.ts`,
    // KARAR 74): tek kaynak `ACTIVE_LEADERBOARDS`; kümede olmayan ad 400
    // `BOARD_NOT_REWARDABLE`. zod `enum` tuple ister, kopya liste doğururdu.
    leaderboardId: z.string().min(1),
    periodType: z.nativeEnum(LeaderboardPeriodType),
    isActive: z.boolean().optional(),
    tiers: z.array(rewardTierSchema).min(1),
  }),
});

export const updateRewardConfigSchema = z.object({
  body: z.object({
    isActive: z.boolean().optional(),
    tiers: z.array(rewardTierSchema).optional(),
  }),
  params: z.object({
    id: z.string().uuid(),
  }),
});

export const listDistributionsSchema = z.object({
  query: z.object({
    leaderboardId: z.string().min(1).optional(),
    periodType: z.nativeEnum(LeaderboardPeriodType).optional(),
    /**
     * ISO string (UTC) – filtreleme için başlangıç tarihi.
     * periodStart alanına göre filtreler.
     */
    from: z.string().datetime().optional(),
    /**
     * ISO string (UTC) – filtreleme için bitiş tarihi.
     * periodStart alanına göre filtreler.
     */
    to: z.string().datetime().optional(),
  }),
});

export const manualDistributionSchema = z.object({
  body: z.object({
    leaderboardId: z.string().min(1),
    periodType: z.nativeEnum(LeaderboardPeriodType),
    offsetDays: z.number().int().optional().default(1), // 1 = yesterday
  }),
});
