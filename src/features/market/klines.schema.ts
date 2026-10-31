/**
 * `GET /market/klines` sorgu sözleşmesi (M6 · S-web-2).
 *
 * Sembol İLAN EDİLEN kapsamdan (`coin-kapsami.ts`) — kapsam büyürse bu uç
 * kendiliğinden büyür, ikinci bir liste yazılmaz. Aralıklar Binance spot
 * kline aralıkları; `1s` (TTL yarım saniye olurdu) ve `1M` (takvim ayı,
 * sabit süresi yok) bilerek dışarıda.
 */
import { z } from 'zod';

import { ILAN_EDILEN_COINLER } from './coin-kapsami';

/** Aralık → milisaniye. Redis TTL bunun yarısıdır. */
export const KLINE_ARALIK_MS = {
  '1m': 60_000,
  '3m': 3 * 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '30m': 30 * 60_000,
  '1h': 3_600_000,
  '2h': 2 * 3_600_000,
  '4h': 4 * 3_600_000,
  '6h': 6 * 3_600_000,
  '8h': 8 * 3_600_000,
  '12h': 12 * 3_600_000,
  '1d': 86_400_000,
  '3d': 3 * 86_400_000,
  '1w': 7 * 86_400_000,
} as const;

export type KlineAraligi = keyof typeof KLINE_ARALIK_MS;

const ARALIKLAR = Object.keys(KLINE_ARALIK_MS) as [KlineAraligi, ...KlineAraligi[]];

/** Binance'in tek istekteki üst sınırı 1000. */
export const KLINE_LIMIT_UST = 1000;
export const KLINE_LIMIT_VARSAYILAN = 500;

// Express tekrarlanan anahtarı DİZİ verir (`?symbol=BTC&symbol=ETH`);
// `z.string()` diziyi reddeder → 400, 500 değil (chart-query-array dersi).
export const klinesSorguSemasi = z.object({
  symbol: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.enum(ILAN_EDILEN_COINLER as unknown as [string, ...string[]])),
  // Aralık BÜYÜK/KÜÇÜK HARF DUYARLIDIR ('1m' dakika, '1M' ay) — normalize yok.
  interval: z.enum(ARALIKLAR).default('1m'),
  limit: z.coerce.number().int().min(1).max(KLINE_LIMIT_UST).default(KLINE_LIMIT_VARSAYILAN),
  // R3-PLAN (g): isteğe bağlı başlangıç (ms, Binance'in kendi `startTime`ı; P05 tur tekrarı). Yalnız
  // ondalık rakam dizisi: `z.coerce` boş dizeyi 0'a çevirirdi (`?startTime=` sessizce 1970) — burada 400.
  startTime: z
    .string()
    .regex(/^\d{1,16}$/)
    .transform(Number)
    .pipe(z.number().int().min(0).max(Number.MAX_SAFE_INTEGER))
    .optional(),
});

export type KlinesSorgusu = z.infer<typeof klinesSorguSemasi>;

/** `validator` middleware'inin beklediği biçim (req'in tamamı). */
export const klinesIstekSemasi = z.object({ query: klinesSorguSemasi });
