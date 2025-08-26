import prisma from '../../core/config/db';
import { validate } from '../../utils/validate';
import { createGameCommandSchema, updateGameCommandSchema } from './game.schema';
import { CreateGameCommand, UpdateGameCommand } from './game.types';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { ListResult, PageResult } from '../../core/rest/result';
import { Game } from '@prisma/client';

/** Oyun oluşturma use-case'i. */
export const createGame = async (data: CreateGameCommand) => {
  try {
    validate(createGameCommandSchema, data);
    const result = await prisma.game.create({
      data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyun güncelleme use-case'i. */
export const updateGame = async (data: UpdateGameCommand) => {
  try {
    validate(updateGameCommandSchema, data);
    const result = await prisma.game.update({
      where: { id: data.id },
      data,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyun silme use-case'i. */
export const deleteGame = async (id: string) => {
  try {
    const result = await prisma.game.delete({
      where: { id },
    });
    logger.info('GAME Deleted -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Tekil oyun sorgusu. */
export const getGame = async (id: string) => {
  try {
    const result = await prisma.game.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Game with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/**
 * Oyun listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
export const listGame = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    const where = buildWhere({
      search,
      query,
      searchFields: ['name', 'description'],
    });
    const orderBy = buildOrderBy(sort);
    const isPaged = page !== undefined && size !== undefined;

    const [items, totalItems] = await Promise.all([
      prisma.game.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.game.count({ where }),
    ]);

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Game> = {
        data: items,
        page: page!,
        size: safeSize,
        totalItems,
        totalPages,
        hasNextPage: page! < totalPages,
        hasPrevPage: page! > 1,
      };
      return pageResult;
    }

    const listResult: ListResult<Game> = {
      data: items,
      totalItems,
    };
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyuna bağlı item'lar. */
export const getGameItems = async (id: string) => {
  try {
    const items = await prisma.item.findMany({
      where: { gameId: id },
    });
    return items;
  } catch (error) {
    throw prismaProblems(error, 'RolePermission');
  }
};
