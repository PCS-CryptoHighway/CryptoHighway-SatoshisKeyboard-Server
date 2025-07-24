import prisma from '../../core/config/db';
import { validate } from '../../utils/validate';
import { createGameCommandSchema, updateGameCommandSchema } from './game.schema';
import { CreateGameCommand, UpdateGameCommand } from './game.types';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, buildWhere } from '../../utils/filterParser';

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

export const listGame = async (req: ListItemRequest) => {
  const { search, query, page, size, sort } = req.query;
  try {
    const where = buildWhere({
      search,
      query,
      searchFields: ['name', 'description'],
    });
    const orderBy = buildOrderBy(sort);
    const [items, totalItems] = await Promise.all([
      prisma.game.findMany({
        where,
        orderBy,
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.game.count({ where }),
    ]);

    const totalPages = Math.ceil(totalItems / size);

    return {
      data: items,
      page,
      size,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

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
