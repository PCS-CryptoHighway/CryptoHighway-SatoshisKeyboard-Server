import { z } from 'zod';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { ErrorCode, HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import {
  configSchemas,
  createConfigurationCommandSchema,
  updateConfigurationCommandSchema,
} from './configuration.schema';
import { CreateConfigurationCommand, UpdateConfigurationCommand } from './configuration.types';
import { ListItemRequest } from '../../core/types/schema';
import { ListResult, PageResult } from '../../core/rest/result';
import { Configuration, Prisma } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';
import { buildWhere } from '../../utils/filter-parser';

/** Konfigürasyon oluşturma use-case'i. */
export const createConfiguration = async (data: CreateConfigurationCommand) => {
  try {
    ensurePermission('configuration/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('configuration.create.start', { key: data.key });
    const parsed = validate(createConfigurationCommandSchema, data);
    const result = await prisma.configuration.create({
      data: {
        key: parsed.key,
        data: parsed.data,
      },
    });
    logger.info('configuration.create.success', { id: result.id, key: result.key });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

/** Konfigürasyon güncelleme use-case'i. */
export const updateConfiguration = async (data: UpdateConfigurationCommand) => {
  try {
    ensurePermission('configuration/UPDATE', { allowRoles: ['ADMIN'] });
    logger.debug('configuration.update.start', { id: data.id });
    const parsed = validate(updateConfigurationCommandSchema, data);
    const result = await prisma.configuration.update({
      where: { id: data.id },
      data: parsed,
    });
    logger.info('configuration.update.success', { id: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

/** Konfigürasyon silme use-case'i. */
export const deleteConfiguration = async (id: string) => {
  try {
    ensurePermission('configuration/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('configuration.delete.start', { id });
    const result = await prisma.configuration.delete({
      where: { id },
    });
    logger.info('configuration.delete.success', { id: result.id, key: result.key });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

/** Tekil konfigürasyon sorgusu. */
export const getConfiguration = async (id: string) => {
  try {
    ensurePermission('configuration/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('configuration.get.start', { id });
    const result = await prisma.configuration.findUnique({
      where: { id },
    });
    if (!result)
      throw new HttpError(
        404,
        `Configuration with id: ${id} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

//FIXME: yeni dynamic query yapısına göre güncellenecek
/**
 * Konfigürasyon listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
export const listConfiguration = async (req: ListItemRequest) => {
  const { search, query, page = 1, size = 10, sort } = req.query;
  try {
    ensurePermission('configuration/QUERY', { allowRoles: ['ADMIN'] });
    logger.debug('configuration.list.start', { search, query, page, size, sort });

    const where = buildWhere({
      search,
      query,
      searchFields: ['key'],
    }) as Prisma.ConfigurationWhereInput;

    // FIX (audit): kullanıcı 'sort' girdisi doğrudan Prisma orderBy key'ine geçiyordu
    // (allowlist yok → orderBy key injection). Yalnız bilinen alanlara izin ver.
    const ALLOWED_SORT_KEYS = new Set(['key', 'createdAt', 'updatedAt', 'id']);
    const parsedOrderBy =
      typeof sort === 'string' && sort.length > 0
        ? sort
            .split(',')
            .map(part => part.trim())
            .filter(Boolean)
            .map(part => {
              const [key, dir] = part.split(':');
              return { key, dir: (dir?.toLowerCase() === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc' };
            })
            .filter(o => ALLOWED_SORT_KEYS.has(o.key))
            .map(o => ({ [o.key]: o.dir }))
        : [];
    const orderBy = parsedOrderBy.length > 0 ? parsedOrderBy : undefined;

    const isPaged = page !== undefined && size !== undefined;
    const [items, totalItems] = await Promise.all([
      prisma.configuration.findMany({
        where,
        ...(orderBy ? { orderBy } : {}),
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.configuration.count({ where }),
    ]);

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Configuration> = {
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

    const listResult: ListResult<Configuration> = {
      data: items,
      totalItems,
    };
    logger.info('configuration.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

/** Anahtara göre konfigürasyon değeri. */
export async function getConfigurationByKey(key: string) {
  try {
    ensurePermission('configuration/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('configuration.get_by_key.start', { key });
    const row = await prisma.configuration.findUnique({ where: { key } });
    if (!row)
      throw new HttpError(
        404,
        `Configuration with key: ${key} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    logger.info('configuration.get_by_key.success', { id: row.id, key: row.key });
    return { key: row.key, data: row.data };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
}
