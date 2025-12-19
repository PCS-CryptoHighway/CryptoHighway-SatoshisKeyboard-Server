import { Category, Game, Item } from '@prisma/client';
import { getGame } from '../game/game.service';
import { getCategory } from '../category/category.service';

export interface ItemIncludeMap {
  game: Game;
  category: Category;
}

export const itemIncludeFetchers = {
  game: async (item: Item): Promise<Game> => {
    return await getGame(item.gameId ?? '');
  },
  category: async (item: Item): Promise<Category> => {
    return await getCategory(item.categoryId ?? '');
  },
};
