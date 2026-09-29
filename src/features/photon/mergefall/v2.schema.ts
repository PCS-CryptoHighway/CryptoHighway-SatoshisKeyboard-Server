import { z } from 'zod';
import { BTC_FALL, BTC_FALL_POWERS, type BtcFallPower } from '../../sk-arena/btc-fall.rules';

/**
 * BTC Fall v2 gövde şeması — yalnız BİÇİM (M4 · S5-d). Biçim bozuksa 400 döner
 * ve koşu ACTIVE kalır (istemci düzeltip yeniden gönderebilir); biçimi doğru
 * ama fiziksel olarak imkânsız defter ise 400 DEĞİL, VOID'dir (`v2.denetim.ts`).
 *
 * Olay sayısı tavanı gövde sınırından türer: global `express.json()` 100 KB,
 * en kısa olay (`["m",1,0]`) 9 bayt → en çok ≈ 11.000 olay sığar; tavan onun
 * üstünde durur ki sınırı şema değil gövde koysun (tek sınır, tek yer).
 */
const t = z.number().int().nonnegative();
const kademe = z.number().int().min(1).max(BTC_FALL.maxTier);
const guc = z.enum(BTC_FALL_POWERS as unknown as [BtcFallPower, ...BtcFallPower[]]);

export const btcFallEventSchema = z.union([
  z.tuple([z.literal('d'), z.number().int().nonnegative(), kademe, z.number().min(0).max(1), t]),
  z.tuple([z.literal('m'), kademe, t]),
  z.tuple([z.literal('p'), guc, t]),
  z.tuple([z.literal('p'), guc, t, kademe]),
  z.tuple([z.literal('p'), guc, t, kademe, z.number().int().nonnegative()]),
]);

export const BTC_FALL_EN_COK_OLAY = 12_000;

export const startBtcFallCommandSchema = z.object({
  userId: z.string().min(1),
});
export type StartBtcFallCommand = z.infer<typeof startBtcFallCommandSchema>;

export const finishBtcFallCommandSchema = z.object({
  userId: z.string().min(1),
  mergefallId: z.string().min(1),
  events: z.array(btcFallEventSchema).max(BTC_FALL_EN_COK_OLAY),
});
export type FinishBtcFallCommand = z.infer<typeof finishBtcFallCommandSchema>;
