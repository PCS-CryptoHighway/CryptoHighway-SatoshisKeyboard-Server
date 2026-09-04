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

  // Y-09 (2026-08-12) — VARYANTLARIN TAMAMI YÜKLENİR, `in: locales` DEĞİL.
  //
  // Eski sorgu yalnız CİHAZIN gönderdiği kodla birebir eşleşen satırı
  // çekiyordu. Cihaz `tr-CY` (Kıbrıs) ya da `tr` gönderdiğinde `tr-TR`
  // varyantı hiç YÜKLENMİYOR, dolayısıyla aşağıdaki eşleme onu bulamıyor
  // ve oyuncu İngilizce varsayılanı alıyordu — çeviri var, teslim ıskalıyor.
  // Şablon başına varyant sayısı bir avuç (bugün 2); hepsini çekmek ucuz.
  const template = await prisma.notificationTemplate.findUnique({
    where: { id: templateId },
    include: { variants: true },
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

  const variantsMap = new Map(template.variants.map(v => [v.locale.toLowerCase(), v]));

  /// Dil çözümleme merdiveni — dururken bir alta iner:
  ///   1. BİREBİR            `tr-TR` → `tr-TR`
  ///   2. AYNI DİL, farklı bölge  `tr-CY` / `tr` → `tr-TR`
  ///   3. İngilizce varyant  bilinmeyen dil → `en-US`
  ///   4. şablon varsayılanı
  /// Uydurma eşleme yok: yalnız DİL kodu tutuyorsa bölge farkı yok sayılır.
  const resolveVariant = (locale: string) => {
    const key = locale.toLowerCase();
    const exact = variantsMap.get(key);
    if (exact) return exact;

    const lang = key.split(/[-_]/)[0];
    for (const [vKey, v] of variantsMap) {
      if (vKey.split(/[-_]/)[0] === lang) return v;
    }
    for (const [vKey, v] of variantsMap) {
      if (vKey.split(/[-_]/)[0] === 'en') return v;
    }
    return undefined;
  };

  // 🔴 F25.15 (2026-09-04) — VARYANT BOŞSA ŞABLON VARSAYILANINA DÜŞÜLÜR.
  //
  // Ölçüldü: `leaderboard_reward` şablonunun satırına `deepLink=/inventory`
  // yazıldı; ilk gerçek bildirim `deepLink: null` ile çıktı. Sebep: teslim
  // burada VARYANTIN alanını okuyordu ve varyant satırında deepLink boştu.
  // Şablon-seviyesi değer hiçbir cihaza ulaşmıyordu — götürmeyen bildirim
  // bir çıkmazdır (alert sözleşmesinin kardeşi: "en az bir ilerleten
  // aksiyon"). Kural: varyantın DOLU alanı kazanır; boşsa şablonunki.
  // Başlık/gövde varyantta daima dolu (zorunlu sütun) — merdiven yalnız
  // isteğe bağlı alanlarda çalışır.
  for (const locale of locales) {
    const variant = resolveVariant(locale);
    if (variant) {
      contentMap.set(locale, {
        title: variant.title,
        body: variant.body,
        dataJson: variant.data ?? template.data,
        deepLink: variant.deepLink ?? template.deepLink,
        imageUrl: variant.imageUrl ?? template.imageUrl,
        sound: variant.sound ?? template.sound,
      });
    } else {
      contentMap.set(locale, defaultContent);
    }
  }

  return contentMap;
};
