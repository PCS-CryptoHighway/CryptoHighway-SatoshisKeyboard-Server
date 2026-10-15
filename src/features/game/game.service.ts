import prisma from '../../core/config/db';
import { validate } from '../../utils/validate';
import { createGameCommandSchema, updateGameCommandSchema } from './game.schema';
import { CreateGameCommand, UpdateGameCommand } from './game.types';
import { ErrorCode, HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy, toCursorOrderSpec } from '../../utils/deployment-by';
import { GAME_SORT_CFG, GAME_CURSOR_DEFAULTS } from './game.config';
import {
  normalizeCursorPayload,
  buildKeysetWhereGeneric,
  pickCursorFromRow,
} from '../../utils/keyset-where';
import { encodeCursor } from '../../utils/keyset-helpers';
import { Prisma } from '@prisma/client';
import { decodeCursor } from '../../utils/keyset-helpers';
import { buildWhere } from '../../utils/filter-parser';
import slugify from 'slugify';
import { hydrateRows } from '../../core/i18n/content-hydrate';

/**
 * Blok 326 — oyun açıklaması i18n (S-06 ITEM/MISSION kalıbı). Seed GAME_TR
 * satırlarını `ContentTranslation`a yazıyordu ama hiçbir uç giydirmiyordu.
 * [K] yasası: `name` çevrilmez, yalnız `description`. EN yolunda sıfır sorgu;
 * çevirisiz oyun EN kaynakta kalır.
 */
const giydirOyunlar = <T extends { id: string; description: string }>(rows: T[], locale?: string) =>
  hydrateRows('GAME', locale, rows, g => g.id, (g, tr) => {
    if (tr.description) g.description = tr.description;
  });

/** Oyun oluşturma use-case'i. */
export const createGame = async (data: CreateGameCommand) => {
  try {
    logger.debug('game.create.start', { name: data.name });
    validate(createGameCommandSchema, data);
    const result = await prisma.game.create({
      data: {
        ...data,
        slug: slugify(data.name, { lower: true }),
      },
    });
    logger.info('game.create.success', { gameId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyun güncelleme use-case'i. */
export const updateGame = async (data: UpdateGameCommand) => {
  try {
    logger.debug('game.update.start', { id: data.id });
    validate(updateGameCommandSchema, data);
    const result = await prisma.game.update({
      where: { id: data.id },
      data: {
        ...data,
        ...(data.name ? { slug: slugify(data.name, { lower: true }) } : {}),
      },
    });
    logger.info('game.update.success', { gameId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Oyun silme use-case'i. */
export const deleteGame = async (id: string) => {
  try {
    logger.debug('game.delete.start', { id });
    const result = await prisma.game.delete({
      where: { id },
    });
    logger.info('game.delete.success', { gameId: result.id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

/** Tekil oyun sorgusu. `locale` verilirse açıklama o dilde (Blok 326). */
export const getGame = async (id: string, locale?: string) => {
  try {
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
    await giydirOyunlar([result], locale);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

export const getGameBySlug = async (slug: string) => {
  try {
    logger.debug('game.getBySlug.start', { slug });
    const result = await prisma.game.findUnique({
      where: { slug },
    });
    if (!result)
      throw new HttpError(
        404,
        `Game with slug: ${slug} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    logger.info('game.getBySlug.success', { gameId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

export const listGame = async (req: ListItemRequest, locale?: string) => {
  const { search, query, cursor, limit, sort } = req.query;
  try {
    logger.debug('game.list.start', { search, query, cursor, limit, sort });
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['name', 'description'],
    });
    const where = {
      ...baseWhere,
    };
    const orderByRaw = buildOrderBy(sort, GAME_SORT_CFG, GAME_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    // İmleç satırdan ÖNCE kodlandı (listWithCursorKeyset) — giydirme imleci bozmaz.
    await giydirOyunlar(result.data, locale);
    logger.info('game.list.success', {
      count: result.data.length,
      nextCursor: result.cursor,
      sort,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Game');
  }
};

async function listWithCursorKeyset(args: {
  where: Prisma.GameWhereInput;
  orderByRaw: { [key: string]: 'asc' | 'desc' }[];
  cursor?: string;
  limit: number;
}) {
  // 1) Page-based sort → cursor-friendly spec
  const orderSpec = toCursorOrderSpec(args.orderByRaw, GAME_SORT_CFG, GAME_CURSOR_DEFAULTS);

  // 2) Cursor’ı decode et ve tiplerine çevir
  const rawPayload = decodeCursor<Record<string, unknown>>(args.cursor);
  const after = normalizeCursorPayload(rawPayload, GAME_SORT_CFG);

  // 3) Keyset WHERE (N alanlı lexicographic)
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy (dot-path)
  const orderBy = orderSpec.map(o => ({ [o.key]: o.dir })) as any;

  const rows = await prisma.game.findMany({
    where: { AND: [args.where, keysetWhere] },
    orderBy,
    take: args.limit,
  });

  // 5) Next cursor (satırdan alanları topla → encode)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last, orderSpec)) : undefined;
  return {
    data: rows,
    cursor: nextCursor,
    limit: args.limit,
  };
}
