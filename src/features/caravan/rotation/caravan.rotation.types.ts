import { z } from 'zod';
import {
  addRotationItemsCommandSchema,
  addRotationItemsRequestSchema,
  createRotationCommandSchema,
  createRotationRequestSchema,
  deleteRotationItemsCommandSchema,
  deleteRotationItemsRequestSchema,
  deleteRotationRequestSchema,
  getRotationRequestSchema,
  updateRotationCommandSchema,
  updateRotationRequestSchema,
} from './caravan.rotation.schema';

/** Rotation oluşturma istek tipi. */
export type CreateRotationRequest = z.infer<typeof createRotationRequestSchema>;
export type CreateRotationCommand = z.infer<typeof createRotationCommandSchema>;

export type UpdateRotationRequest = z.infer<typeof updateRotationRequestSchema>;
export type UpdateRotationCommand = z.infer<typeof updateRotationCommandSchema>;

export type DeleteRotationRequest = z.infer<typeof deleteRotationRequestSchema>;
export type GetRotationRequest = z.infer<typeof getRotationRequestSchema>;

export type AddRotationItemsRequest = z.infer<typeof addRotationItemsRequestSchema>;
export type AddRotationItemsCommand = z.infer<typeof addRotationItemsCommandSchema>;

export type DeleteRotationItemsRequest = z.infer<typeof deleteRotationItemsRequestSchema>;
export type DeleteRotationItemsCommand = z.infer<typeof deleteRotationItemsCommandSchema>;

/**
 * Kurallarda kullanılan domain entity.
 * Tarihler Date tipindedir, komutlardan dönüştürülür.
 */
export interface RotationEntity {
  id?: string;
  startsAt: Date;
  endsAt: Date;
  type: 'WEEKLY' | 'DAILY';
}

/**
 * Rotation item'larının API modeli. Join'lerden gelen alanları içerir.
 */
export interface CaravanRotationItemModel {
  id: string;
  itemId: string;
  name: string;
  imageUrl: string;
  itemCode: string;
  description: string;
  categoryId: string;
  category: string;
  stock: string;
  fiatAmount: string;
  fiatCurrency: string;
  googleProductId: string;
  appleProductId: string;
}
