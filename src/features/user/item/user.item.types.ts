import { JsonValue } from '@prisma/client/runtime/library';

export interface UserItemListView {
  id: string;
  userId: string;
  itemId: string;
  itemCode: string;
  quantity: number;
  availableQuantity: number;
  level?: number;
  consumable?: boolean;
  name: string;
  description: string;
  imageUrl: string;
  metadata: JsonValue;
  /// Veteran yaldızlama (kozmetik — kullanımla kazanılır, satılamaz).
  masteryCount?: number;
  gildedAt?: string | null;
  /**
   * Kopyanın KÖKENİ — `EARNED` | `PURCHASE` (GEREK-1353).
   *
   * ⚠ İstemci için GÖRÜNÜRLÜK alanı, yetki değil: `PURCHASE` bir kopya
   * hediye/takas/ilan edilemez ve o kapı `transferUserItem`in İÇİNDEDİR.
   * Bu alan yalnız oyuncunun kuralı ÇARPMADAN ÖNCE görmesini sağlar.
   *
   * 🔴 Alan mapRow'da vardı ama TİPTE YOKTU — yani cevap, sözleşmesinin
   * söylemediği bir şey taşıyordu. Tip bir belgedir; eksik beyan, bir gün
   * `include`u `select`e çeviren birinin alanı sessizce düşürmesidir.
   */
  origin?: string;
}

export interface UserItemDetailView extends UserItemListView {
  gameId?: string;
  categoryId?: string;
  game?: string;
  category?: string;
}

export interface UserGameItemView {
  id: string;
  itemCode: string;
  name: string;
  description: string;
  imageUrl: string;
  metadata: JsonValue;
  availableQuantity: number;
  categoryId?: string | null;
}

export interface EquippedGameItemView extends UserGameItemView {
  equippedSlot: number | null; // null = not equipped
}
