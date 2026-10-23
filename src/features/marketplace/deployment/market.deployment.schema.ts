import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';
import { emirPenceresiGecerli } from './emir-penceresi';

const marketOrderExpiryInputSchema = z.union([
  z.literal('never'),
  z.string().datetime('expiresAt must be a valid ISO datetime'),
]);

/* ──────────────────────────────────────────────────────────────────────────
 * FİYAT DOĞRULAMASI — SÜTUNUN GERÇEĞİNE BAĞLI (2026-08-21)
 *
 * ═══ KAPATILAN İKİ KUSUR — ikisi de POSTGRES'E SORULARAK ölçüldü ═══
 * Eski kapı yedi yerde aynıydı: `!isNaN(Number(val)) && Number(val) > 0`.
 * `Number()` bir FLOAT dönüşümüdür ve `Prisma.Decimal` ile aynı şeyi
 * söylemez. Ölçüm (`SELECT CAST(… AS numeric(36,6))`, yerel PG):
 *
 *   "0.0000001" → refine GEÇER → DB'de **0.000000**   ← SESSİZCE SIFIRLANDI
 *   "0.0000004" → refine GEÇER → DB'de **0.000000**   ← SESSİZCE SIFIRLANDI
 *   "1e30"      → refine GEÇER → PG **numeric overflow**  ← yakalanmamış 500
 *   "Infinity"  → refine GEÇER → PG **numeric overflow**  ← yakalanmamış 500
 *
 * 🔴 BİRİNCİSİ BİR EKONOMİ DELİĞİDİR: `price > 0` kapısı sıfır fiyatı
 *    engellediğini SANIYOR, ama ondalık sütunda 6 basamağa yuvarlanınca
 *    fiyat 0 oluyor. SELL tarafında fiyat hiçbir bakiye kapısından geçmez
 *    (rezerve edilen ITEM'dır) → **fiyatı 0 olan satış ilanı** doğar ve
 *    alıcı item'ı BEDAVA alır. Yani "çiftlik hesap → item → ana hesap"
 *    hattının P1X maliyeti sıfıra iner — `assertLinkedAccount`ın kesmeye
 *    çalıştığı şeyin ödeme tarafı buradan sızıyordu.
 *    *(BUY tarafı bu deliği taşımaz: `reserveFunds` önce bakiye sorar ve
 *    yetmezse 409 döner — doğru sonuç, ama doğru sebeple değil.)*
 *
 * 🔴 İKİNCİSİ, deponun kayıtlı "dış girdide tip daraltılır" dersinin ikizi:
 *    doğrulanmamış girdi canlıda 500 üretir.
 *
 * ═══ KAPI ARTIK SÜTUNU OKUR ══════════════════════════════════════════════
 * `MarketDeployment.price / maxPrice / minPrice` üçü de `@db.Decimal(36, 6)`.
 * Sınırlar o tanımdan TÜRETİLİR, elle yazılmaz — şema değişirse kapı da
 * değişir ve iki gerçek ayrışamaz.
 * ────────────────────────────────────────────────────────────────────────── */
const FIYAT_TOPLAM_BASAMAK = 36; // @db.Decimal(36, 6) → precision
const FIYAT_ONDALIK = 6; //                        → scale
const EN_KUCUK_FIYAT = new Prisma.Decimal(10).pow(-FIYAT_ONDALIK); // 0.000001
const FIYAT_TAVANI = new Prisma.Decimal(10).pow(FIYAT_TOPLAM_BASAMAK - FIYAT_ONDALIK); // 1e30

/**
 * Fiyat dizesi sütuna OLDUĞU GİBİ sığıyor mu? Yuvarlanarak "sığmak" sığmak
 * değildir — oyuncunun yazdığı fiyat ile deftere giren fiyat aynı olmalı.
 */
export const fiyatDizesiGecerli = (ham: string): boolean => {
  let d: Prisma.Decimal;
  try {
    d = new Prisma.Decimal(ham);
  } catch {
    return false; // "abc", "  1 ", "" — Decimal'in kendi kapısı
  }
  if (!d.isFinite()) return false; // Infinity / NaN → PG overflow
  if (d.gte(FIYAT_TAVANI)) return false; // sütun taşması (bugün 500)
  // ⚠ AŞAĞIDAKİ İKİ KAPI DAVRANIŞSAL OLARAK EŞDEĞERDİR — ve bu BİLEREK böyle.
  // `0 < d < 0.000001` olan her sayının ondalık basamağı zaten 6'yı aşar, yani
  // ikisi de tek başına aynı kümeyi reddeder. Biri diğerinin YEDEĞİdir: ondalık
  // kuralı bir gün gevşetilirse alt sınır tutar, alt sınır silinirse ondalık
  // kuralı tutar. Mutasyon turunda ölçüldü — `EN_KUCUK_FIYAT`i `0`a indirmek
  // süiti YEŞİL bıraktı, çünkü diğer kapı yakalıyordu. Gölgelenen bir kapı
  // "ölü kod" gibi görünür; bu ikisi ölü değil, ÜST ÜSTE. Bu yüzden nöbet
  // ikisinin de KODDA olduğunu ayrıca denetliyor (`fiyat-siniri.test.ts`).
  if (d.lt(EN_KUCUK_FIYAT)) return false; // 0, negatif, ve 6 basamakta sıfırlananlar
  if (d.decimalPlaces() > FIYAT_ONDALIK) return false; // sessiz yuvarlama yok
  return true;
};

const FIYAT_MESAJI =
  `price must be a positive number with at most ${FIYAT_ONDALIK} decimal places, ` +
  `below 1e${FIYAT_TOPLAM_BASAMAK - FIYAT_ONDALIK}`;

/** Tek kaynak — yedi çağrı yeri aynı kapıyı kullanır (ikiz kusur doğmasın). */
const fiyatDizesi = (alan: string) =>
  z.string().refine(fiyatDizesiGecerli, { message: FIYAT_MESAJI.replace('price', alan) });

/* ──────────────────────────────────────────────────────────────────────────
 * ADET — İKİ BİÇİM, TEK KAPI (KARAR 25 · G4)
 * Genel ağda adet tamsayı `number` (≥ 1) — bayt bayt eski kural. Coin ağında
 * adet METİN ("0.5", en çok 8 ondalık; `coin-birimi.ts` tek ölçek). Hangi
 * ağın hangi biçimi istediğine servis, ağın kendisine bakarak karar verir
 * (`coin-emri.ts`); burada yalnız biçim doğrulanır. Sayı yazılmış bir coin
 * adedi ya da metin yazılmış bir eşya adedi 400'dür — ikisi de "ikinci birim".
 * ────────────────────────────────────────────────────────────────────────── */
const COIN_ADET_DESENI = /^\d+(?:\.\d{1,8})?$/;
const adetSemasi = z.union([
  z.number().int().min(1, 'quantity must be at least 1'),
  z.string().regex(COIN_ADET_DESENI, 'coin quantity must be a decimal string with at most 8 decimals'),
]);

// ===================== REQUEST SCHEMAS =====================

export const createMarketOrderRequestSchema = z.object({
  body: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    side: z.enum(['BUY', 'SELL']),
    type: z.enum(['LIMIT', 'MARKET']),
    price: fiyatDizesi('price').optional(),
    quantity: adetSemasi,
    // Backward-compatible phase: optional for old clients. Missing => never.
    expiresAt: marketOrderExpiryInputSchema.optional(),
  }),
});

export const cancelMarketOrderRequestSchema = idParamSchema;

export const getMarketQuoteRequestSchema = z.object({
  query: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    side: z.enum(['BUY', 'SELL']),
    // Sorgu dizesi hep metindir: tamsayı ("3") ya da coin metni ("0.5"); ağa göre servis çözer.
    quantity: z.string().regex(COIN_ADET_DESENI, 'quantity must be a positive number with at most 8 decimals'),
    // FIX (P3): kayma sınırı — verilirse tahmin sınır içi defteri sayar
    // (BUY→maxPrice tavanı, SELL→minPrice tabanı). İkisi de OPSİYONEL:
    // göndermeyen eski istemciler eski (sınırsız) tahmini alır.
    maxPrice: fiyatDizesi('maxPrice').optional(),
    minPrice: fiyatDizesi('minPrice').optional(),
  }),
});

export const marketBuyRequestSchema = z.object({
  body: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    quantity: adetSemasi,
    maxPrice: fiyatDizesi('maxPrice').optional(),
  }),
});

export const marketSellRequestSchema = z.object({
  body: z.object({
    techNetworkId: z.string().min(1, 'techNetworkId is required'),
    quantity: adetSemasi,
    minPrice: fiyatDizesi('minPrice').optional(),
  }),
});

// ===================== COMMAND SCHEMAS =====================

export const createMarketOrderCommandSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  techNetworkId: z.string().min(1, 'techNetworkId is required'),
  side: z.enum(['BUY', 'SELL']),
  type: z.enum(['LIMIT', 'MARKET']),
  price: fiyatDizesi('price')
    .transform(val => new Prisma.Decimal(val))
    .optional(),
  quantity: adetSemasi,
  // FIX (audit #14): MARKET slippage sınırları. marketBuy/marketSell bunları string→Decimal
  // transform edip geçirir → burada zaten-Decimal kabul edilir (LIMIT createOrder'da undefined).
  maxPrice: z.instanceof(Prisma.Decimal).optional(),
  minPrice: z.instanceof(Prisma.Decimal).optional(),
  // KARAR 130 (a): ilanı açan geçit (`createStoreItem`) oyuncunun SEÇTİĞİ satırı
  // söyler; SELL rezervasyonu yalnız o satırı kilitler. Eskiden şema bu alanı
  // sessizce atıyordu ve rezervasyon kendi +0 satırını arıyordu.
  reservedItemId: z.string().min(1).optional(),
  expiresAt: marketOrderExpiryInputSchema
    .optional()
    .transform(val => (val && val !== 'never' ? new Date(val) : null)),
}).superRefine((data, ctx) => {
  // 🔴 PK-compliance-31 (2026-09-07) — TEK KONTROL "gelecekte mi" İDİ.
  // Yani sunucu bir emri **3000 yılına** kadar açık bırakmayı kabul ediyordu;
  // pencereleri tanımlayan tek şey İSTEMCİYDİ ve ayrışmayı ölçen hiçbir kapı
  // yoktu. Kanon artık `emir-penceresi.ts`te ve İKİ depo onu okuyor.
  if (data.type === 'LIMIT') {
    const sonuc = emirPenceresiGecerli(data.expiresAt ?? null, new Date());
    if (!sonuc.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: sonuc.message,
      });
    }
  }
});

export const cancelMarketOrderCommandSchema = z.object({
  orderId: z.string().uuid('orderId must be a valid UUID'),
  userId: z.string().min(1, 'userId is required'),
});

export const marketBuyCommandSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  techNetworkId: z.string().min(1, 'techNetworkId is required'),
  quantity: adetSemasi,
  maxPrice: fiyatDizesi('maxPrice')
    .transform(val => new Prisma.Decimal(val))
    .optional(),
});

export const marketSellCommandSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  techNetworkId: z.string().min(1, 'techNetworkId is required'),
  quantity: adetSemasi,
  minPrice: fiyatDizesi('minPrice')
    .transform(val => new Prisma.Decimal(val))
    .optional(),
});
