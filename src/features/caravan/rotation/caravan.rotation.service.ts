import prisma from '../../../core/config/db';
import { validate } from '../../../utils/validate';
import {
  addRotationItemsCommandSchema,
  createRotationCommandSchema,
  deleteRotationItemsCommandSchema,
  updateRotationCommandSchema,
} from './caravan.rotation.schema';
import {
  AddRotationItemsCommand,
  CreateRotationCommand,
  DeleteRotationItemsCommand,
  UpdateRotationCommand,
} from './caravan.rotation.types';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { buildOrderBy, buildWhere } from '../../../utils/filterParser';
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';

//TODO: iş kuralları yazılacak ve test edilecek

export const createRotation = async (data: CreateRotationCommand) => {
  try {
    const parsed = validate(createRotationCommandSchema, data);
    const result = await prisma.caravanRotation.create({
      data: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

export const updateRotation = async (data: UpdateRotationCommand) => {
  try {
    const parsed = validate(updateRotationCommandSchema, data);
    const result = await prisma.caravanRotation.update({
      where: { id: data.id },
      data: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

export const deleteRotation = async (id: string) => {
  try {
    const result = await prisma.caravanRotation.delete({
      where: { id },
    });
    logger.info('Rotation DELETED -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

export const getRotation = async (id: string) => {
  try {
    const result = await prisma.caravanRotation.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Rotation with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

export const listRotation = async (req: ListItemRequest) => {
  const { search, query, page = 1, size = 10, sort } = req.query;
  try {
    const where = buildWhere({
      search,
      query,
      searchFields: ['name'],
    });
    const orderBy = buildOrderBy(sort);
    const [items, totalItems] = await Promise.all([
      prisma.caravanRotation.findMany({
        where,
        orderBy,
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.caravanRotation.count({ where }),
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
    throw prismaProblems(error, 'Rotation');
  }
};

export const addRotationItems = async (data: AddRotationItemsCommand) => {
  try {
    const parsed = validate(addRotationItemsCommandSchema, data);
    const { rotationId, items } = parsed;
    const result = await prisma.caravanRotationItem.createMany({
      data: items.map(item => ({
        rotationId,
        ...item,
      })),
      skipDuplicates: true,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'caravanRotationItem');
  }
};

export const deleteRotationItems = async (data: DeleteRotationItemsCommand) => {
  try {
    const parsed = validate(deleteRotationItemsCommandSchema, data);
    const { rotationId, itemIds, all } = parsed;

    if (all) {
      await prisma.caravanRotationItem.deleteMany({
        where: { rotationId },
      });
    }
    if (itemIds && itemIds.length > 0) {
      const result = await prisma.caravanRotationItem.deleteMany({
        where: {
          rotationId,
          itemId: { in: itemIds },
        },
      });
      return result;
    }
    throw new HttpError(400, 'You must provide itemIds or set all: true');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

export const getCurrentRotation = async () => {
  const now = new Date();

  try {
    const result = await prisma.caravanRotation.findFirst({
      where: {
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: {
        startsAt: 'desc', // En güncel başlayan rotation gelsin
      },
    });

    if (!result) {
      throw new HttpError(404, 'No active rotation found');
    }

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};
