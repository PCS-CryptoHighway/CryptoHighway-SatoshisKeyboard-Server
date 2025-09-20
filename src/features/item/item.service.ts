import prisma, { Tx } from '../../core/config/db';
import logger from '../../core/config/logger';
import { validate } from '../../utils/validate';
import {
  changeUserItemStatusCommandSchema,
  createItemCommandSchema,
  updateItemCommandSchema,
} from './item.schema';
import {
  ChangeUserItemStatusCommand,
  CreateItemCommand,
  UpdateItemCommand,
  UserItemView,
} from './item.types';
import { ErrorCode, HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { ListItemRequest } from '../../core/types/schema';
import { Item, UserItemStatus } from '@prisma/client';
import { ListResult, PageResult } from '../../core/rest/result';
import { ensurePermission } from '../../core/services/permission.service';
import { rulesService } from '../../core/services/rules.service';
import { UserItemRemoveCtx } from './item.rule';

/** Item oluşturma use-case'i. */
export const createItem = async (data: CreateItemCommand) => {
  try {
    ensurePermission('item/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('item.create.start', { name: data.name });
    validate(createItemCommandSchema, data);
    const result = await prisma.item.create({
      data,
    });
    logger.info('item.create.success', { itemId: result.id });
    return result;
  } catch (error) {
    logger.error('item.create.failed', { error });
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
    logger.error('item.update.failed', { error, id: data.id });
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
    logger.error('item.delete.failed', { error, id });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

/** Tekil item sorgusu. */
export const getItem = async (id: string) => {
  try {
    ensurePermission('item/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('item.get.start', { id });
    const result = await prisma.item.findUnique({
      where: { id },
    });
    if (!result)
      throw new HttpError(
        404,
        `item with id: ${id} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    return result;
  } catch (error) {
    logger.error('item.get.failed', { error, id });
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
    logger.error('item.list.failed', { error });
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};
//FIXME userItemId formatına geri dönecek
export const getUserItemById = async (
  db: Tx = prisma,
  userItemId: string,
): Promise<UserItemView> => {
  try {
    logger.debug('userItem.get.start', { userItemId });
    const userItem = await db.userItem.findUnique({
      where: { id: userItemId },
      select: {
        userId: true,
        status: true,
        item: {
          select: {
            id: true,
            name: true,
            description: true,
            imageUrl: true,
            game: { select: { name: true } },
            category: { select: { name: true } },
          },
        },
      },
    });
    if (!userItem) {
      throw new HttpError(
        404,
        `user item ${userItemId} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    }
    ensurePermission('item/OWN_READ', {
      ownerId: userItem.userId,
      allowRoles: ['USER'],
    });
    const view: UserItemView = {
      userId: userItem.userId,
      itemId: userItem.item.id,
      status: userItem.status,
      name: userItem.item.name,
      description: userItem.item.description,
      imageUrl: userItem.item.imageUrl,
      game: userItem.item.game.name,
      category: userItem.item.category.name,
    };
    logger.info('userItem.get.success', { userItemId });
    return view;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItem');
  }
};

export const changeUserItemStatus = async (
  db: Tx = prisma,
  command: ChangeUserItemStatusCommand,
) => {
  try {
    const data = changeUserItemStatusCommandSchema.parse(command);
    logger.debug('userItem.status.change.start', {
      ...data,
    });
    const exists = await db.userItem.findUnique({
      where: { id: data.userItemId },
      select: { userId: true, itemId: true },
    });
    if (!exists) {
      throw new HttpError(
        404,
        `user item ${data.userItemId} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    }
    ensurePermission('item/OWN_UPDATE', {
      ownerId: exists.userId,
      allowRoles: ['USER'],
    });
    const updated = await db.userItem.update({
      where: { id: data.userItemId },
      data: { status: data.status },
    });
    logger.info('userItem.status.change.success', { ...data });
    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

export const addItemToUser = async (db: Tx = prisma, userId: string, itemId: string) => {
  try {
    ensurePermission('item/ADD_TO_USER');
    logger.debug('item.add.to.user.start', { userId, itemId });
    const userItem = await db.userItem.create({
      data: { userId, itemId },
    });
    logger.info('item.add.to.user.success', { userId, itemId });
    return userItem;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};

export const removeItemFromUser = async (db: Tx = prisma, id: string) => {
  try {
    ensurePermission('item/REMOVE_FROM_USER');
    logger.debug('item.remove.from.user.start', { id });

    // kural için status’u yükle
    const existing = await db.userItem.findUnique({
      where: { id },
      select: { id: true, status: true },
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

export const changeUserItemOwner = async (
  db: Tx = prisma,
  userItemId: string,
  toUserId: string,
) => {
  try {
    ensurePermission('item/CHANGE_OWNER');
    logger.debug('item.change.owner.start', { userItemId, toUserId });
    const existing = await db.userItem.findUnique({
      where: { id: userItemId },
      select: { id: true, status: true },
    });
    if (!existing) throw new HttpError(404, 'UserItem not found');

    const [ok, err] = await rulesService.runRules<UserItemRemoveCtx>('userItem.changeOwner', {
      userItemId: userItemId,
      userItem: existing,
    });
    if (!ok) throw err;
    const userItem = await db.userItem.update({
      where: { id: userItemId },
      data: { userId: toUserId },
    });
    logger.info('item.change.owner.success', { userItemId, toUserId });
    return userItem;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Item');
  }
};
