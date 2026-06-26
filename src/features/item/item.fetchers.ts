import { Category, Game, Item } from '@prisma/client';
import { getGame } from '../game/game.service';
import { getCategory } from '../category/category.service';

export interface ItemIncludeMap {
  game: Game | null;
  category: Category | null;
}

export const itemIncludeFetchers = {
  // FIX (audit MEDIUM): Item.gameId/categoryId nullable (String?). null iken getGame('')/
  // getCategory('') çağrılıp 404 fırlatıyordu → game/category'si olmayan item'ın tüm fetch'i
  // bozuluyordu. FK null ise null döndür (relation zaten Game?/Category? — opsiyonel).
  game: async (item: Item): Promise<Game | null> => {
    if (!item.gameId) return null;
    return await getGame(item.gameId);
  },
  category: async (item: Item): Promise<Category | null> => {
    if (!item.categoryId) return null;
    return await getCategory(item.categoryId);
  },
};
