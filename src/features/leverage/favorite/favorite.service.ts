import prisma from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { addFavoriteCoinCommandSchema } from './favorite.schema';

export const addFavoriteCoin = async (data: unknown) => {
  try {
    const parsed = validate(addFavoriteCoinCommandSchema, data);
    const { coin, userId } = parsed;
    const favoriteCoin = await prisma.favoriteCoin.upsert({
      where: { userId_coin: { userId, coin } },
      update: {
        createdAt: new Date(),
      },
      create: {
        coin,
        userId,
        createdAt: new Date(),
      },
    });
    return favoriteCoin;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FavoriteCoin');
  }
};

export const getFavoriteCoins = async (userId: string) => {
  try {
    const favoriteCoins = await prisma.favoriteCoin.findMany({
      where: { userId },
      orderBy: {
        createdAt: 'asc',
      },
    });
    return favoriteCoins;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FavoriteCoin');
  }
};

export const removeFavoriteCoin = async (userId: string, coin: string) => {
  try {
    const favoriteCoin = await prisma.favoriteCoin.delete({
      where: { userId_coin: { userId, coin } },
    });
    return favoriteCoin;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FavoriteCoin');
  }
};
