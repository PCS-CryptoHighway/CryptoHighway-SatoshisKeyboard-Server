import { z } from 'zod';
import { ProductType, StoreProductStatus } from '@prisma/client';

export const createStoreProductRequestSchema = z.object({
  body: z.object({
    internalId: z.string().min(1, 'Internal ID is required'),
    googleProductId: z.string().min(1, 'Google Product ID is required'),
    appleProductId: z.string().min(1, 'Apple Product ID is required'),
    productType: z.nativeEnum(ProductType),
    managementName: z.string().min(1, 'Management Name is required'),
    status: z.nativeEnum(StoreProductStatus),
    priceTier: z.string().min(1, 'Price Tier is required'),
  }),
});

export const createStoreProductCommandSchema = z.object({
  internalId: z.string().min(1, 'Internal ID is required'),
  googleProductId: z.string().min(1, 'Google Product ID is required'),
  appleProductId: z.string().min(1, 'Apple Product ID is required'),
  productType: z.nativeEnum(ProductType),
  managementName: z.string().min(1, 'Management Name is required'),
  status: z.nativeEnum(StoreProductStatus),
  priceTier: z.string().min(1, 'Price Tier is required'),
});

export const updateStoreProductRequestSchema = z.object({
  body: z.object({
    productType: z.nativeEnum(ProductType).optional(),
    managementName: z.string().min(1, 'Management Name is required').optional(),
    status: z.nativeEnum(StoreProductStatus).optional(),
    priceTier: z.string().min(1, 'Price Tier is required').optional(),
    googleProductId: z.string().min(1, 'Google Product ID cannot blank').optional(),
    appleProductId: z.string().min(1, 'Apple Product ID cannot blank').optional(),
  }),
});

export const updateStoreProductCommandSchema = z.object({
  id: z.string().min(1, 'ID is required'),
  productType: z.nativeEnum(ProductType).optional(),
  managementName: z.string().min(1, 'Management Name is required').optional(),
  status: z.nativeEnum(StoreProductStatus).optional(),
  priceTier: z.string().min(1, 'Price Tier is required').optional(),
  googleProductId: z.string().min(1, 'Google Product ID cannot blank').optional(),
  appleProductId: z.string().min(1, 'Apple Product ID cannot blank').optional(),
});
