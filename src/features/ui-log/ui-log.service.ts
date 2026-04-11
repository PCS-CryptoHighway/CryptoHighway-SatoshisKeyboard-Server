import prisma from '../../core/config/db';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { validate } from '../../utils/validate';
import { createUiLogRequestSchema, listUiLogQuerySchema } from './ui-log.schema';
import logger from '../../core/config/logger';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy } from '../../utils/deployment-by';
import { buildWhere } from '../../utils/filter-parser';
import { listWithCursorKeyset } from '../../utils/cursor-helper';

export const createUiLog = async (data: unknown, requestUserId?: string) => {
  try {
    const { message, stack, url, userAgent, appVersion, locale, meta, userId } = validate(
      createUiLogRequestSchema,
      { body: data },
    ).body;

    const finalUserId = requestUserId || userId || null;

    const log = await prisma.uiErrorLog.create({
      data: {
        message,
        stack,
        url,
        userAgent,
        appVersion,
        locale,
        meta,
        userId: finalUserId ?? undefined,
      },
    });

    logger.info('uiErrorLog.created', { id: log.id, userId: finalUserId ?? 'anonymous' });
    return log;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UiErrorLog');
  }
};

export const listUiLogs = async (req: ListItemRequest) => {
  try {
    logger.info('uiErrorLog.list.start', { req });
    const { cursor, limit, query, sort } = req.query;
    const where = buildWhere({ query });
    const orderByRaw = buildOrderBy(sort, []);
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.uiErrorLog.findMany,
      sortCfg: [],
      cursorDefaults: [],
      where,
      orderByRaw,
      cursor,
      limit,
    });
    logger.info('uiErrorLog.list.success', { result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UiErrorLog');
  }
};
