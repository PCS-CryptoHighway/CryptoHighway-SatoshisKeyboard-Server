import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { CreateTopUpCommand, TopUpModel, UpdateTopUpCommand } from './caravan.topup.types';
import { ListItemRequest } from '../../../core/types/schema';
import { createTopUpCommandSchema, updateTopUpCommandSchema } from './caravan.topup.schema';
import { Prisma } from '@prisma/client';
import { ensurePermission , hasRole } from '../../../core/services/permission.service';
import { buildOrderBy } from '../../../utils/deployment-by';
import { CARAVAN_TOPUP_SORT_CFG, CARAVAN_TOPUP_CURSOR_DEFAULTS } from './caravan.topup.config';
import { validate } from '../../../utils/validate';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { buildWhere } from '../../../utils/filter-parser';

/** TopUp oluşturma use-case'i. */
export const createTopUp = async (data: unknown) => {
  try {
    ensurePermission('topup/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('topup.create.start', { data });
    const parsed = validate(createTopUpCommandSchema, data);
    const topUp = await prisma.topUp.create({ data: parsed });
    logger.info('topup.create.success', { id: topUp.id });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp güncelleme use-case'i. */
export const updateTopUp = async (data: unknown) => {
  try {
    ensurePermission('topup/UPDATE', { allowRoles: ['ADMIN'] });
    const parsed = validate(updateTopUpCommandSchema, data);
    // FIX (audit MEDIUM): 'parsed' id'yi içeriyordu; data:parsed ile id prisma update
    // data'sına sızıyordu. id'yi where'e ayır, kalanı data yap.
    const { id, ...updateData } = parsed;
    logger.debug('topup.update.start', { id });
    const topUp = await prisma.topUp.update({
      where: { id },
      data: updateData,
    });
    logger.info('topup.update.success', { id: topUp.id });
    return topUp;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** TopUp silme use-case'i. */
export const deleteTopUp = async (id: string) => {
  try {
    ensurePermission('topup/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('topup.delete.start', { id });
    await prisma.topUp.delete({ where: { id } });
    logger.info('topup.delete.success', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

/** Tekil TopUp sorgusu. */
export const getTopUp = async (id: string) => {
  try {
    ensurePermission('topup/READ', { allowRoles: ['ADMIN', 'USER'] });
    logger.debug('topup.get.start', { id });
    const topUp = await prisma.topUp.findUnique({
      where: { id },
      select: {
        id: true,
        currency: true,
        amount: true,
        storeProduct: {
          select: {
            googleProductId: true,
            appleProductId: true,
            defaultPrice: true,
            defaultPriceCurrency: true,
          },
        },
      },
    });
    if (!topUp)
      throw new HttpError(404, `TopUp id:${id} not found`, undefined, ErrorCode.ENTITY_NOT_FOUND);
    return {
      id: topUp.id,
      currency: topUp.currency,
      amount: topUp.amount,
      googleProductId: topUp.storeProduct.googleProductId,
      appleProductId: topUp.storeProduct.appleProductId,
      defaultPrice: topUp.storeProduct.defaultPrice,
      defaultPriceCurrency: topUp.storeProduct.defaultPriceCurrency,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};

export const listTopUp = async (req: ListItemRequest) => {
  try {
    ensurePermission('topup/QUERY', { allowRoles: ['ADMIN', 'USER'] });
    const { cursor, limit, query } = req.query;
    logger.debug('topup.list.start', { cursor, limit });
    const baseWhere = buildWhere({
      query,
    });
    /**
     * 🔴 TESLİM EDİLEBİLİRLİK — kalkanın C1.6 kurallarının sorgu karşılığı
     * (2026-08-20). Kalkan topup'ı iki sebeple `blockedTopupIds`e yazıyor:
     *   1. `storeProduct.productType === 'SUBSCRIPTION'` → YANLIŞ_SATIŞ
     *      (abonelik ürünü topup diye satılırsa Product ID KALICI yanar)
     *   2. `storeProduct.status !== 'ACTIVE'`            → ÖLÜ_BUTON
     * `isTopupBlocked` kapısı vardı ama TÜM KOD TABANINDA sıfır çağrıya
     * sahipti; liste de bakmıyordu. Artık ödeme kapısı okuyor (D1) ve liste
     * de aynı olguyu sorguda süzüyor.
     *
     * ⚠ ADMIN KÖRLEŞTİRİLMEZ: bu uç ADMIN'e de açık ve operasyonun bozuk
     * kalemi GÖREBİLMESİ gerekir — bir kalemi düzeltmek için önce onu
     * görmek şart. Süzgeç yalnız oyuncu tarafında.
     */
    const teslimEdilebilirWhere = hasRole('ADMIN')
      ? {}
      : {
          storeProduct: {
            is: { status: 'ACTIVE' as const, productType: { not: 'SUBSCRIPTION' as const } },
          },
        };
    const orderByRaw = buildOrderBy(
      undefined,
      CARAVAN_TOPUP_SORT_CFG,
      CARAVAN_TOPUP_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.TopUpWhereInput,
      Prisma.TopUpGetPayload<{
        select: {
          id: true;
          currency: true;
          amount: true;
          storeProduct: {
            select: {
              appleProductId: true;
              googleProductId: true;
              defaultPrice: true;
              defaultPriceCurrency: true;
            };
          };
        };
      }>,
      TopUpModel
    >({
      prismaFindMany: args =>
        prisma.topUp.findMany({
          ...(args as Prisma.TopUpFindManyArgs),
          select: {
            id: true,
            currency: true,
            amount: true,
            storeProduct: {
              select: {
                googleProductId: true,
                appleProductId: true,
                defaultPrice: true,
                defaultPriceCurrency: true,
              },
            },
          },
        }),
      sortCfg: CARAVAN_TOPUP_SORT_CFG,
      cursorDefaults: CARAVAN_TOPUP_CURSOR_DEFAULTS,
      where: {
        ...baseWhere,
        ...teslimEdilebilirWhere,
      },
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: row => ({
        id: row.id,
        currency: row.currency.toString(),
        amount: row.amount.toString(),
        googleProductId: row.storeProduct.googleProductId,
        appleProductId: row.storeProduct.appleProductId,
        defaultPrice: row.storeProduct.defaultPrice.toString(),
        defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
      }),
    });
    logger.info('topup.list.success', {
      count: result.data.length,
      nextCursor: result.cursor,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'TopUp');
  }
};
