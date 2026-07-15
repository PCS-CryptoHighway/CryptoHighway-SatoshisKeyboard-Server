import { Prisma } from '@prisma/client';
import { listItemRequestSchema } from '../../../core/types/schema';
import { z } from 'zod';
import { idParamSchema } from '../../../core/types/schema';

export const createStoreItemRequestSchema = z.object({
  body: z.object({
    userItemId: z.string().min(1, 'itemId is required'),
    price: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'price must be a positive number',
    }),
    quantity: z.number().min(1, 'quantity must be a positive number'),
    note: z.string().optional(),
  }),
});

export const createStoreItemCommandSchema = z.object({
  userItemId: z.string().min(1, 'userItemId is required'),
  sellerId: z.string().min(1, 'sellerId is required'),
  price: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'price must be a positive number',
  }),
  quantity: z.number().min(1, 'quantity must be a positive number'),
  note: z.string().optional(),
});

export const deleteStoreItemRequestSchema = idParamSchema;

export const getStoreItemRequestSchema = idParamSchema;

export const purchaseStoreItemRequestSchema = idParamSchema;

/**
 * Market-buy: cascading fill (en ucuz ACTIVE order'lardan başla).
 *
 * İki giriş yolu:
 *   A) Direct: itemCode + level (örn. dedicated "Buy Boost Scrolls" entry'si)
 *   B) Reference: referenceStoreItemId (per-order tap UX — backend itemCode+level'i resolve eder)
 *
 * En az birinin verilmesi zorunlu. İkisi birden verilirse referenceStoreItemId öncelikli.
 */
export const marketBuyRequestSchema = z.object({
  body: z.object({
    itemCode: z.string().min(1).optional(),
    level: z.number().int().min(0).optional(),
    referenceStoreItemId: z.string().min(1).optional(),
    quantity: z.number().int().min(1, 'quantity must be a positive integer'),
  }).refine(
    data => data.itemCode !== undefined || data.referenceStoreItemId !== undefined,
    { message: 'Either itemCode or referenceStoreItemId is required' },
  ),
});

export const bidStoreItemRequestSchema = idParamSchema.extend({
  body: z.object({
    bid: z.string().refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'bid must be a positive number',
    }),
    note: z.string().optional(),
  }),
});

export const bidStoreItemCommandSchema = z.object({
  storeItemId: z.string().min(1, 'storeItemId is required'),
  bidderId: z.string().min(1, 'bidderId is required'),
  bid: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'bid must be a positive number',
    })
    .transform(val => new Prisma.Decimal(val)),
  note: z.string().optional(),
});

// 2026-07-16 — Merchant Zone listesi için tolerant şema. Çekirdek şemanın
// sort'u 'alan:asc' formatı dayatıyor; iOS fiyat okları düz 'asc'/'desc'
// gönderir (ok'a basmak 400'e düşüyordu). gameId da çekirdekte olmadığından
// zod tarafından siliniyordu (oyun sekmeleri filtresiz kalıyordu).
export const listStoreItemsRequestSchema = listItemRequestSchema.extend({
  query: listItemRequestSchema.shape.query.extend({
    sort: z.string().optional(),
    gameId: z.string().optional(),
  }),
});
