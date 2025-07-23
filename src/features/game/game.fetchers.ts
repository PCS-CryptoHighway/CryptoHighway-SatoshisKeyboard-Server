import { Game, Item } from '@prisma/client';
import { getGameItems } from './game.service';

export interface GameIncludeMap {
  items: Item[];
}

export const gameIncludeFetchers = {
  items: async (game: Game): Promise<Item[]> => {
    return await getGameItems(game.id);
  },
};
