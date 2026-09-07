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
  /**
   * KAZANIM İZİ — `UNKNOWN` | `PURCHASED_CASH` | `GRANT_SUB` |
   * `PURCHASED_GOLD` | `EARNED_EVENT` | `EARNED_DROP` | `EARNED_RANK`
   * (PK-doktrin-09). Rozet YALNIZ `EARNED_*` izde basılır.
   *
   * ⚠ `origin`in İKİZİ DEĞİL, TERS YÖNLÜ ikinci bir kafes: `origin`
   * "satılabilir mi" (para güvenliği, karışımda EN KISITLAYICI yapışır),
   * bu "kazanıldı mı" (mülkiyet kanıtı, EN GÜÇLÜ KAZANIM yapışır).
   * Sözlük ve çökme kuralı: `./kazanim.ts`.
   */
  acquisition?: string;
  /** Rozetin altındaki satır ("Sezon 3 · Rütbe 12"). `UNKNOWN` izde YOK. */
  sourceLabel?: string | null;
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
