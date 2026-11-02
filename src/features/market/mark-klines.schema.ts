/**
 * `GET /market/mark-klines` sorgu + cevap sözleşmesi (S-P08g · P08-PLAN §4 S3).
 *
 * P08'in grafiği USDⓈ-M perpetual **mark** fiyatıyla çizilir (KARAR 40: tasfiye
 * tetiği mark). Spot `/market/klines` üstüne çizilen LIQ çizgisi başka birimde
 * kalırdı. Kapsam P08'in piyasası (`tasfiyeEki.seferTanimi` BTCUSDT); başka
 * perp dersi doğarsa listeye eklenir — spot kapsamı (`coin-kapsami.ts`) perp
 * kapsamı değildir. Aralıklar spot ucuyla aynı küme (Binance mark klines aynı
 * aralıkları taşır); varsayılan pilotun grafiği: 1h × 60.
 */
import { z } from 'zod';

import { KLINE_ARALIK_MS, KLINE_LIMIT_UST, type KlineAraligi } from './klines.schema';

/** Mark mumu açılan perp piyasaları (spot sembolü; kaynakta `<sembol>USDT`). */
export const PERP_MARK_KAPSAMI = ['BTC'] as const;
export const MARK_KLINES_ARALIK_VARSAYILAN: KlineAraligi = '1h';
export const MARK_KLINES_LIMIT_VARSAYILAN = 60;

const ARALIKLAR = Object.keys(KLINE_ARALIK_MS) as [KlineAraligi, ...KlineAraligi[]];

export const markKlinesSorguSemasi = z.object({
  symbol: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.enum(PERP_MARK_KAPSAMI)),
  interval: z.enum(ARALIKLAR).default(MARK_KLINES_ARALIK_VARSAYILAN),
  limit: z.coerce.number().int().min(1).max(KLINE_LIMIT_UST).default(MARK_KLINES_LIMIT_VARSAYILAN),
});

export type MarkKlinesSorgusu = z.infer<typeof markKlinesSorguSemasi>;
export const markKlinesIstekSemasi = z.object({ query: markKlinesSorguSemasi });

/** Cevap gövdesi `data` (istemci aynası I-P08a bunu çözer; test gerçek cevabı buna karşı doğrular). */
export const markKlinesCevapSemasi = z
  .object({
    symbol: z.enum(PERP_MARK_KAPSAMI),
    interval: z.enum(ARALIKLAR),
    source: z.literal('binance-usdm-mark'),
    /** Eskiden yeniye; SON mum süren saattir (closeTime gelecekte) — close'u canlı fiyat değildir, canlı nokta `gorunurDurum.markFiyat`. */
    candles: z
      .array(
        z
          .object({
            openTime: z.number().int(),
            open: z.number().positive(),
            high: z.number().positive(),
            low: z.number().positive(),
            close: z.number().positive(),
            /** Mark mumunda hacim yoktur (kaynak "0"); alan klines biçimi için durur. */
            volume: z.literal(0),
            closeTime: z.number().int(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export type MarkKlinesCevabi = z.infer<typeof markKlinesCevapSemasi>;
