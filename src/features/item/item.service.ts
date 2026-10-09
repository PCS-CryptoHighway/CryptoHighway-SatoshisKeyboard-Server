import prisma, { Tx } from '../../core/config/db';
import logger from '../../core/config/logger';
import { validate } from '../../utils/validate';
import { createItemCommandSchema, updateItemCommandSchema } from './item.schema';
import { CreateItemCommand, UpdateItemCommand } from './item.types';
import { ErrorCode, HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { ListItemRequest } from '../../core/types/schema';
import { Item } from '@prisma/client';
import { ListResult, PageResult } from '../../core/rest/result';
import { ensurePermission } from '../../core/services/permission.service';
import { rulesService } from '../../core/services/rules.service';
import { UserItemRemoveCtx } from './item.rule';
import { ItemOrigin } from '../user/item/user.item.service';
import { ItemAcquisition } from '../user/item/kazanim';
import { cinsAd, hydrateRows } from '../../core/i18n/content-hydrate';

/** Item oluşturma use-case'i. */
export const createItem = async (data: unknown) => {
  try {
    ensurePermission('item/CREATE', { allowRoles: ['ADMIN'] });
    const parsed = validate(createItemCommandSchema, data);
    logger.debug('item.create.start', { name: parsed.name });
    const result = await prisma.item.create({
      data: {
        ...parsed,
      },
    });
    logger.info('item.create.success', { itemId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/** Item güncelleme use-case'i. */
export const updateItem = async (data: UpdateItemCommand) => {
  try {
    ensurePermission('item/UPDATE', { allowRoles: ['ADMIN'] });
    logger.debug('item.update.start', { id: data.id });
    validate(updateItemCommandSchema, data);
    const result = await prisma.item.update({
      where: { id: data.id },
      data,
    });
    logger.info('item.update.success', { itemId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/** Item silme use-case'i. */
export const deleteItem = async (id: string) => {
  try {
    ensurePermission('item/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('item.delete.start', { id });
    const result = await prisma.item.delete({ where: { id } });
    logger.info('item.delete.success', { itemId: result.id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/** Tekil item sorgusu. */
export const getItem = async (id: string, locale?: string) => {
  try {
    ensurePermission('item/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('item.get.start', { id });
    const result = await prisma.item.findUnique({
      where: { id },
      include: {
        category: { select: { name: true } },
        game: { select: { name: true } },
      },
    });
    if (!result)
      throw new HttpError(
        404,
        `item with id: ${id} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );

    const { category, game, categoryId, gameId, ...rest } = result;

    const view = {
      ...rest,
      category: category?.name ?? null,
      game: game?.name ?? null,
    };

    // S-06 dalga-2 — item detayı (iOS GET /items/:id) içerik i18n.
    await hydrateRows('ITEM', locale, [view],
      v => v.id,
      (v, tr) => { if (tr.description) v.description = tr.description; });
    view.name = cinsAd(view.itemCode, view.name, locale); // Blok 166 · KARAR 57 d

    return view;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

//FIXME: yeni dynamic query yapısına göre güncellenecek
/**
 * Item listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
export const listItem = async (
  req: ListItemRequest,
  locale?: string,
): Promise<PageResult<Item> | ListResult<Item>> => {
  const { search, query, page, size, sort } = req.query;
  try {
    ensurePermission('item/QUERY', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('item.list.start', { search, query, page, size, sort });
    const isPaged = page !== undefined && size !== undefined;

    const [items, totalItems] = await Promise.all([
      prisma.item.findMany({
        ...(isPaged ? { skip: (page! - 1) * size!, take: size! } : {}),
      }),
      prisma.item.count(),
    ]);

    // S-06 dalga-2 — katalog listesi içerik i18n (EN yolunda sıfır sorgu).
    await hydrateRows('ITEM', locale, items,
      it => it.id,
      (it, tr) => { if (tr.description) it.description = tr.description; });
    for (const it of items) it.name = cinsAd(it.itemCode, it.name, locale); // Blok 166 · KARAR 57 d

    if (isPaged) {
      const safeSize = Math.max(size!, 1);
      const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));

      const pageResult: PageResult<Item> = {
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

    const listResult: ListResult<Item> = {
      data: items,
      totalItems,
    };
    logger.info('item.list.success', { count: items.length, totalItems });
    return listResult;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

export const addItemToUser = async (
  db: Tx = prisma,
  userId: string,
  itemId: string,
  level: number = 0,
  /**
   * 🔴 CANLI PARA KAPISI (2026-09-07, PK-doktrin-09 ölçümünde bulundu).
   * Bu satır ESKİDEN kökeni HİÇ YAZMIYORDU ve şema varsayılanı `EARNED`di —
   * yani `PurchaseType.ITEM`, yani GERÇEK PARAYLA alınan bir nesne, `EARNED`
   * doğuyordu ve `createStoreItem`in `origin === 'PURCHASE'` kapısından
   * SERBESTÇE geçiyordu: nakit→Gold aklama rayı AÇIKTI.
   *
   * ⚠ Ve bu, aynı gün "kapandı" denen rayın İKİNCİ KAPISIDIR: sabah yalnız
   *   `addUserItemByCode` zorunlu hâle getirilmişti. `UserItem` satırı üreten
   *   16 yerin 15'i o fonksiyondan GEÇMİYOR ([[feedback_arac_kapsami]] —
   *   kapsamı ölçülmemiş araç "denetleniyor" sandırır). Sayım ve nöbet:
   *   `tools/kapi/useritem_koken_kapisi.py`.
   */
  origin: ItemOrigin,
  acquisition: ItemAcquisition,
) => {
  try {
    logger.debug('item.add.to.user.start', { userId, itemId, level, origin });
    const userItem = await db.userItem.upsert({
      where: { user_item_unique_user_item: { userId, itemId, level } },
      update: {
        quantity: { increment: 1 },
        ...(origin === 'PURCHASE' ? { origin: 'PURCHASE' } : {}),
      },
      create: { userId, itemId, level, quantity: 1, origin, acquisition },
    });
    logger.info('item.add.to.user.success', { userId, itemId, level });
    return userItem;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

export const addItemToUserWithQuantity = async (
  db: Tx = prisma,
  userId: string,
  itemId: string,
  quantity: number,
  level: number = 0,
  /** Köken ZORUNLU — gerekçenin tamamı `addItemToUser`in başlığındadır. */
  origin: ItemOrigin,
  acquisition: ItemAcquisition,
) => {
  try {
    logger.debug('item.add.to.user.with.quantity.start', {
      userId, itemId, quantity, level, origin,
    });
    const userItem = await db.userItem.upsert({
      where: { user_item_unique_user_item: { userId, itemId, level } },
      update: {
        quantity: { increment: quantity },
        ...(origin === 'PURCHASE' ? { origin: 'PURCHASE' } : {}),
      },
      create: { userId, itemId, level, quantity, origin, acquisition },
    });
    logger.info('item.add.to.user.with.quantity.success', { userId, itemId, quantity, level });
    return userItem;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

export const removeItemFromUser = async (db: Tx = prisma, id: string) => {
  try {
    logger.debug('item.remove.from.user.start', { id });
    const existing = await db.userItem.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new HttpError(404, 'UserItem not found');

    const [ok, err] = await rulesService.runRules<UserItemRemoveCtx>('userItem.remove', {
      userItemId: id,
      userItem: existing,
    });
    if (!ok) throw err;

    // burası FK yüzünden fail ederse zaten prismaProblems map’ler
    const deleted = await db.userItem.delete({ where: { id } });

    logger.info('item.remove.from.user.success', { id });
    return deleted;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};
