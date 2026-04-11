import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { ListItemRequest } from '../../../core/types/schema';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import {
  createNotificationTemplateCommandSchema,
  createNotificationTemplateVariantCommandSchema,
} from './template.schema';
import { buildOrderBy } from '../../../utils/deployment-by';
import {
  NOTIFICATION_TEMPLATE_SORT_CFG,
  NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS,
  NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG,
  NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS,
} from './template.config';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { buildWhere } from '../../../utils/filter-parser';
import { Prisma } from '@prisma/client';

export const createNotificationTemplate = async (data: unknown) => {
  try {
    const parsed = validate(createNotificationTemplateCommandSchema, data);
    const result = await prisma.notificationTemplate.create({
      data: { ...parsed, data: parsed.data ?? Prisma.JsonNull },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationTemplate');
  }
};

export const createNotificationTemplateVariant = async (data: unknown) => {
  try {
    const parsed = validate(createNotificationTemplateVariantCommandSchema, data);
    const result = await prisma.templateVariant.create({
      data: { ...parsed, data: parsed.data ?? Prisma.JsonNull },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TemplateVariant');
  }
};

export const getNotificationTemplates = async (request: ListItemRequest) => {
  try {
    logger.debug('notification.template.get.start', { request });
    const { cursor, limit, sort, query, search } = request.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['key', 'title', 'body'],
    });
    const orderByRaw = buildOrderBy(
      sort,
      NOTIFICATION_TEMPLATE_SORT_CFG,
      NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.notificationTemplate.findMany,
      sortCfg: NOTIFICATION_TEMPLATE_SORT_CFG,
      cursorDefaults: NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('notification.template.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationTemplate');
  }
};

export const getNotificationVariantTemplates = async (
  request: ListItemRequest,
  templateId: string,
) => {
  try {
    logger.debug('notification.template.get.start', { request, templateId });
    const { cursor, limit, sort, query, search } = request.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['locale', 'title', 'body'],
    });
    const orderByRaw = buildOrderBy(
      sort,
      NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG,
      NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.templateVariant.findMany,
      sortCfg: NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG,
      cursorDefaults: NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS,
      where: {
        ...baseWhere,
        templateId,
      },
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('notification.template.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationTemplate');
  }
};

export const getNotificationTemplateById = async (id: string) => {
  try {
    logger.debug('notification.template.get.start', { id });
    const result = await prisma.notificationTemplate.findUnique({
      where: { id },
      include: {
        variants: true,
      },
    });
    if (!result)
      throw new HttpError(
        404,
        `Notification template with id: ${id} not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationTemplate');
  }
};

export const getNotificationTemplateByKey = async (key: string) => {
  try {
    logger.debug('notification.template.get.start', { key });
    const result = await prisma.notificationTemplate.findUnique({
      where: { key },
      include: {
        variants: true,
      },
    });
    if (!result)
      throw new HttpError(
        404,
        `Notification template with key: ${key} not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'NotificationTemplate');
  }
};

type RenderedContent = {
  title: string;
  body: string;
  dataJson: Prisma.JsonValue | null;
  deepLink: string | null;
  imageUrl: string | null;
  sound: string | null;
};

export const getRenderedTemplateMap = async (
  templateId: string | null | undefined,
  locales: string[],
): Promise<Map<string, RenderedContent>> => {
  const contentMap = new Map<string, RenderedContent>();

  if (!templateId) {
    return contentMap;
  }

  const template = await prisma.notificationTemplate.findUnique({
    where: { id: templateId },
    include: {
      variants: {
        where: {
          locale: { in: locales },
        },
      },
    },
  });

  if (!template) {
    return contentMap;
  }

  const defaultContent: RenderedContent = {
    title: template.title,
    body: template.body,
    dataJson: template.data,
    deepLink: template.deepLink,
    imageUrl: template.imageUrl,
    sound: template.sound,
  };

  const variantsMap = new Map(template.variants.map(v => [v.locale, v]));

  for (const locale of locales) {
    const variant = variantsMap.get(locale);
    if (variant) {
      contentMap.set(locale, {
        title: variant.title,
        body: variant.body,
        dataJson: variant.data,
        deepLink: variant.deepLink,
        imageUrl: variant.imageUrl,
        sound: variant.sound,
      });
    } else {
      contentMap.set(locale, defaultContent);
    }
  }

  return contentMap;
};
