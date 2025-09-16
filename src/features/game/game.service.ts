import prisma from '../../core/config/db';
import { validate } from '../../utils/validate';
import { createGameCommandSchema, updateGameCommandSchema } from './game.schema';
import { CreateGameCommand, UpdateGameCommand } from './game.types';
import { ErrorCode, HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';
import { ListResult, PageResult } from '../../core/rest/result';
import { Game } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';

/** Oyun oluşturma use-case'i. */
export const createGame = async (data: CreateGameCommand) => {
  try {
    ensurePermission('game/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('game.create.start', { name: data.name });
    validate(createGameCommandSchema, data);
    const result = await prisma.game.create({
      data,
    });
    logger.info('game.create.success', { gameId: result.id });
    return result;
  } catch (error) {
    logger.error('game.create.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyun güncelleme use-case'i. */
export const updateGame = async (data: UpdateGameCommand) => {
  try {
    ensurePermission('game/UPDATE', { allowRoles: ['ADMIN'] });
    logger.debug('game.update.start', { id: data.id });
    validate(updateGameCommandSchema, data);
    const result = await prisma.game.update({
      where: { id: data.id },
      data,
    });
    logger.info('game.update.success', { gameId: result.id });
    return result;
  } catch (error) {
    logger.error('game.update.failed', { error, id: data.id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyun silme use-case'i. */
export const deleteGame = async (id: string) => {
  try {
    ensurePermission('game/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('game.delete.start', { id });
    const result = await prisma.game.delete({
      where: { id },
    });
    logger.info('game.delete.success', { gameId: result.id });
  } catch (error) {
    logger.error('game.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Tekil oyun sorgusu. */
export const getGame = async (id: string) => {
  try {
    ensurePermission('game/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('game.get.start', { id });
    const result = await prisma.game.findUnique({
      where: { id },
    });
    if (!result)
      throw new HttpError(
        404,
        `Game with id: ${id} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    return result;
  } catch (error) {
    logger.error('game.get.failed', { error, id });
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
    ensurePermission('game/QUERY', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('game.list.start', { search, query, page, size, sort });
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
    logger.info('game.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    logger.error('game.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyuna bağlı item'lar. */
export const getGameItems = async (id: string) => {
  try {
    ensurePermission('game/ITEMS_READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('game.items.start', { id });
    const items = await prisma.item.findMany({
      where: { gameId: id },
    });
    logger.info('game.items.success', { id, count: items.length });
    return items;
  } catch (error) {
    throw prismaProblems(error, 'RolePermission');
  }
};
