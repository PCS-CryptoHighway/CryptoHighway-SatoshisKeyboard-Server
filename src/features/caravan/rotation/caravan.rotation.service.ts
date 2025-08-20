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
  RotationEntity,
  UpdateRotationCommand,
} from './caravan.rotation.types';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { buildOrderBy, buildWhere } from '../../../utils/filterParser';
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';
import { rulesService } from '../../../core/services/rules.service';
import { toEntity, toUpdate } from './caravan.rotation.mapper';
import { ListResult, PageResult } from '../../../core/rest/result';
import { CaravanRotation } from '@prisma/client';

export const createRotation = async (data: CreateRotationCommand) => {
  try {
    const parsed = validate(createRotationCommandSchema, data);
    const entity = toEntity(parsed);
    const [ok, err] = await rulesService.runRules<RotationEntity>(
      'caravan.rotation.create',
      entity,
    );
    if (!ok) throw err ?? new HttpError(409, 'Rotation overlaps existing rotation');
    const result = await prisma.caravanRotation.create({ data: entity });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};

export const updateRotation = async (data: UpdateRotationCommand) => {
  try {
    const parsed = validate(updateRotationCommandSchema, data);
    const existing = await prisma.caravanRotation.findUnique({ where: { id: data.id } });
    if (!existing) throw new HttpError(404, `Rotation with id: ${data.id} is not found`);
    const entity = toUpdate(parsed, existing);
    const [ok, err] = await rulesService.runRules<RotationEntity>(
      'caravan.rotation.update',
      entity,
    );
    if (!ok) throw err ?? new HttpError(409, 'Rotation overlaps another rotation');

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
      searchFields: ['type'],
    });
    const orderBy = buildOrderBy(sort, 'startsAt');
    const isPaged = page !== undefined && size !== undefined;

    const [items, totalItems] = await Promise.all([
      prisma.caravanRotation.findMany({
        where,
        orderBy,
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.caravanRotation.count({ where }),
    ]);
    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<CaravanRotation> = {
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

    const listResult: ListResult<CaravanRotation> = {
      data: items,
      totalItems,
    };
    return listResult;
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
      return;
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
    console.log('current time -> ', now);
    const result = await prisma.caravanRotation.findFirst({
      where: {
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: {
        startsAt: 'desc',
      },
    });
    console.log('result -> ', result);
    if (!result) {
      throw new HttpError(404, 'No active rotation found');
    }
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Rotation');
  }
};
