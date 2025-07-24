import { Category, Item } from '@prisma/client';
import { getCategoryItems } from './category.service';

export interface CategoryIncludeMap {
  items: Item[];
}

export const categoryIncludeFetchers = {
  items: async (category: Category): Promise<Item[]> => {
    return await getCategoryItems(category.id);
  },
};
