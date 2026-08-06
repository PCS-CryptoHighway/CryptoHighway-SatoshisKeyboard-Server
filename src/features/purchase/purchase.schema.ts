import { z } from 'zod';
import { PaymentProvider, PurchaseType } from '@prisma/client';

const baseRequestSchema = z.object({
  provider: z.nativeEnum(PaymentProvider),
  receipt: z.string(),
});

const itemRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.ITEM),
  caravanItemId: z.string().min(1, 'Invalid Caravan Item ID'),
  topupId: z.undefined().optional(), // ITEM ise topupId olmamalı
});

const topupRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.TOPUP),
  topupId: z.string().min(1, 'Invalid Topup ID'),
  caravanItemId: z.undefined().optional(), // TOPUP ise caravanItemId olmamalı
});

/**
 * PACK isteği — çok-içerikli paket (Starter Pack, Genesis Founder…).
 *
 * KAPI KAPALIYDI (canlı hata, 2026-08-07): Aşağıdaki union'da yalnız ITEM ve
 * TOPUP vardı. Oysa PACK, komut şemasında (`packPurchaseCommandSchema`),
 * serviste (`purchase.service.ts` PACK dalı, PackDefinition köprüsü dahil) ve
 * istemcide (`PurchaseService.purchasePack`, `type: "PACK"`) BAŞTAN SONA
 * yazılmıştı. Eksik olan tek şey HTTP kapısıydı: her paket isteği servise
 * varmadan doğrulayıcıda ölüyor ve kullanıcı
 * "body.type: Invalid discriminator value. Expected 'ITEM' | 'TOPUP'"
 * görüyordu. Yani özellik tamamdı, kapısı açılmamıştı.
 *
 * Kardeşleriyle aynı desen: diğer iki kimlik alanı BULUNMAMALI — yanlış
 * alanla gelen istek sessizce başka bir yola sapmasın.
 */
const packRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.PACK),
  packProductId: z.string().min(1, 'Invalid Pack Product ID'),
  caravanItemId: z.undefined().optional(),
  topupId: z.undefined().optional(),
});

export const createPurchaseRequestSchema = z.object({
  body: z.discriminatedUnion('type', [
    itemRequestSchema,
    topupRequestSchema,
    packRequestSchema,
  ]),
});

// --- COMMAND ŞEMASI (Servis Katmanı için) ---
const baseCommandSchema = z.object({
  userId: z.string(),
  provider: z.nativeEnum(PaymentProvider),
  receipt: z.string(),
});

export const itemPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.ITEM),
  caravanItemId: z.string(),
});

export const topupPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.TOPUP),
  topupId: z.string(),
});

/// FAZ-1 — çok-içerikli paket satın alma (Genesis Founder vb.).
/// packProductId = Apple/Google product id (istemci StoreKit'ten bilir).
export const packPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.PACK),
  packProductId: z.string(),
});

export const createPurhaseCommandSchema = z.discriminatedUnion('type', [
  itemPurchaseCommandSchema,
  topupPurchaseCommandSchema,
  packPurchaseCommandSchema,
]);

export type PurchaseCommand = z.infer<typeof createPurhaseCommandSchema>;
