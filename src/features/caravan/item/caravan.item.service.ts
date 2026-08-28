import prisma from '../../../core/config/db';
import { TESLIM_EDILEBILIR_URUN } from '../../purchase/storefront-guard';
import { validate } from '../../../utils/validate';
import {
  createCaravanItemCommandSchema,
  updateCaravanItemCommandSchema,
} from './caravan.item.schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import logger from '../../../core/config/logger';
import { rulesService } from '../../../core/services/rules.service';
import { CaravanItem, CaravanItemStatus, Prisma } from '@prisma/client';
import { ensurePermission, hasRole } from '../../../core/services/permission.service';
import { ListItemRequest } from '../../../core/types/schema';
import { CARAVAN_ITEM_CURSOR_DEFAULTS, CARAVAN_ITEM_SORT_CFG } from './caravan.item.config';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { CaravanItemModel } from './caravan.item.types';
import { buildWhere } from '../../../utils/filter-parser';
import { resolveCaravanItemStatus } from './caravan.item.status';

/** Yalnız TAKVİM — kalem yayında mı. Tekil aramada (satın alma yolu) bu kullanılır. */
const buildActiveWhere = (now: Date): Prisma.CaravanItemWhereInput => ({
  status: CaravanItemStatus.ACTIVE,
  startsAt: { lte: now },
  endsAt: { gt: now },
});

/**
 * LİSTELEME için: takvim + TESLİM EDİLEBİLİRLİK.
 *
 * ═══ 🔴 GÖRÜNÜRLÜK ↔ ÖDEME ASİMETRİSİ (2026-08-20) ═══════════════════════
 * Liste yalnız TAKVİME bakıyordu. Kalkan (`storefront-guard` C1.1) ise caravan
 * kalemini ÜÇ ayrı sebeple "satılamaz" sayıp `blockedCaravanItemIds`e yazıyor:
 *   1. `storeProduct.productType === 'SUBSCRIPTION'`  → YANLIŞ_SATIŞ
 *      (abonelik ürünü tek-seferlik satılırsa Product ID KALICI yanar —
 *       bu deponun kayıtlı, bir kez yaşanmış hatası)
 *   2. `storeProduct.status !== 'ACTIVE'`             → ÖLÜ_BUTON
 *   3. `item.status !== 'ACTIVE'`                     → ÖLÜ_BUTON
 *      (ürün satılabilir ama TESLİM EDİLECEK ŞEY yok)
 * Kalkan bunları görüyordu, liste görmüyordu → kalem vitrinde durur, oyuncu
 * dokunur, ödeme kapısı 410 der. **Ölü buton.**
 *
 * ═══ NEDEN `where`, NEDEN SONRADAN FİLTRE DEĞİL ═════════════════════════
 * Bu uç KEYSET sayfalama kullanıyor. Sonuç dizisini sonradan süzmek sayfa
 * boyutunu kısaltır ve istemci kısa sayfayı "liste bitti" diye okur — yani
 * filtre, kataloğu SESSİZCE keserdi. Koşulu sorguya koymak sayfalamayı doğru
 * tutar ve görünürlüğü kalkanla **yapısal olarak** hizalar.
 *
 * ⚠ NEDEN AYRI BİR FONKSİYON — bir regresyon böyle önlendi:
 * `buildActiveWhere` yalnız listeleme tarafından kullanılmıyor; `getCaravanItem`
 * (tekil arama) SATIN ALMA yolunda da çağrılıyor
 * (`purchase.service` → `getCaravanItem(command.caravanItemId)`).
 * Teslim filtresini oraya koymak, kalem teslim edilemez olduğunda **404**
 * fırlatırdı — oysa ödeme kapısı bilerek **410** döndürüyor: *"410 BİLEREK
 * (409 DEĞİL): istemci 409'u 'zaten işlendi' sayıp transaction'ı finish
 * ediyor — 410'da işlem kuyrukta YAŞAR, katalog düzelince aynı kuyruk teslimi
 * tamamlar."* 404 o sözleşmeyi bozar ve istemciye işlemi ATTIRIR.
 *
 * Yani: **arama permisif kalır, LİSTE süzülür.** Görünürlük kararı burada,
 * teslim edilebilirlik kararı ödeme kapısında — ikisi aynı olguya bakar
 * (`storefront-guard` C1.1), ama farklı sözleşmelerle cevap verir.
 */
const buildVisibleWhere = (now: Date): Prisma.CaravanItemWhereInput => ({
  ...buildActiveWhere(now),
  storeProduct: { is: TESLIM_EDILEBILIR_URUN },
  item: { is: { status: 'ACTIVE' } },
});

export const createCaravanItem = async (data: unknown) => {
  try {
    ensurePermission('caravanItem/CREATE', { allowRoles: ['ADMIN'] });
    const parsed = validate(createCaravanItemCommandSchema, data);
    const finalStatus = resolveCaravanItemStatus({
      startsAt: parsed.startsAt,
      endsAt: parsed.endsAt,
    });
    const command = {
      ...parsed,
      status: finalStatus,
    };
    const { storeProductId, itemId, startsAt, endsAt, status } = command;
    logger.debug('caravan.item.create.start', {
      storeProductId,
      itemId,
      status,
      startsAt,
      endsAt,
    });

    const [ok, err] = await rulesService.runRules<
      Omit<CaravanItem, 'id' | 'createdAt' | 'updatedAt' | 'liveEventId'>
    >('caravan.item.create', command);
    if (!ok) throw err;

    const result = await prisma.caravanItem.create({ data: command });

    logger.info('caravan.item.create.success', {
      id: result.id,
      storeProductId,
      itemId,
      status: result.status,
      startsAt,
      endsAt,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const updateCaravanItem = async (data: unknown) => {
  try {
    ensurePermission('caravanItem/UPDATE', { allowRoles: ['ADMIN'] });

    const parsed = validate(updateCaravanItemCommandSchema, data);
    const { id, status, startsAt, endsAt } = parsed;

    const existingItem = await prisma.caravanItem.findUnique({
      where: { id },
    });

    if (!existingItem) {
      throw new HttpError(404, 'This item does not exist', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }

    const finalStartsAt = startsAt ?? existingItem.startsAt;
    const finalEndsAt = endsAt ?? existingItem.endsAt;
    const finalStatus = resolveCaravanItemStatus({
      startsAt: finalStartsAt,
      endsAt: finalEndsAt,
      forcedStatus: status,
    });

    const finalData = {
      id: id as string,
      status: finalStatus,
      startsAt: finalStartsAt,
      endsAt: finalEndsAt,
      storeProductId: existingItem.storeProductId,
      itemId: existingItem.itemId,
    };

    logger.debug('caravan.item.update.start', finalData);
    const [ok, err] = await rulesService.runRules('caravan.item.update', finalData);
    if (!ok) throw err;
    const result = await prisma.caravanItem.update({
      where: { id: finalData.id },
      data: {
        status: finalData.status,
        startsAt: finalData.startsAt,
        endsAt: finalData.endsAt,
      },
    });
    logger.info('caravan.item.update.success', {
      id: result.id,
      storeProductId: finalData.storeProductId,
      status: finalData.status,
      startsAt: finalData.startsAt,
      endsAt: finalData.endsAt,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const deleteCaravanItem = async (id: string) => {
  try {
    ensurePermission('caravanItem/DELETE', { allowRoles: ['ADMIN'] });
    logger.debug('caravan.item.delete.start', { id });
    await prisma.caravanItem.delete({ where: { id } });
    logger.info('caravan.item.delete.success', { id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const getCaravanItem = async (id: string) => {
  try {
    ensurePermission('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
    const isAdmin = hasRole('ADMIN');
    const now = new Date();
    logger.debug('caravan.item.get.start', { id });
    const result = await prisma.caravanItem.findFirst({
      where: {
        id,
        ...(isAdmin ? {} : buildActiveWhere(now)),
      },
      select: {
        id: true,
        itemId: true,
        storeProductId: true,
        status: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,
        updatedAt: true,
        item: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
          },
        },
        storeProduct: {
          select: {
            defaultPrice: true,
            defaultPriceCurrency: true,
            googleProductId: true,
            appleProductId: true,
          },
        },
      },
    });
    if (!result) {
      throw new HttpError(404, 'This item does not exist', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    logger.info('caravan.item.get.success', { id: result.id });
    return {
      id: result.id,
      itemId: result.item.id,
      storeProductId: result.storeProductId,
      status: result.status,
      name: result.item.name,
      imageUrl: result.item.imageUrl,
      startsAt: result.startsAt,
      endsAt: result.endsAt,
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
      defaultPrice: result.storeProduct.defaultPrice,
      defaultPriceCurrency: result.storeProduct.defaultPriceCurrency,
      googleProductId: result.storeProduct.googleProductId,
      appleProductId: result.storeProduct.appleProductId,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const getActiveCaravanItems = async (req: ListItemRequest) => {
  try {
    ensurePermission('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
    const { cursor, limit, sort } = req.query;
    const now = new Date();
    logger.debug('caravan.item.getActive.start');
    const orderByRaw = buildOrderBy(sort, CARAVAN_ITEM_SORT_CFG, CARAVAN_ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.CaravanItemWhereInput,
      Prisma.CaravanItemGetPayload<{ include: { item: true; storeProduct: true } }>,
      CaravanItemModel
    >({
      prismaFindMany: args =>
        prisma.caravanItem.findMany({
          ...(args as Prisma.CaravanItemFindManyArgs),
          include: { item: true, storeProduct: true },
        }),
      sortCfg: CARAVAN_ITEM_SORT_CFG,
      cursorDefaults: CARAVAN_ITEM_CURSOR_DEFAULTS,
      where: buildVisibleWhere(now),
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: row => ({
        id: row.id,
        itemId: row.itemId,
        storeProductId: row.storeProductId,
        status: row.status,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        name: row.item.name,
        imageUrl: row.item.imageUrl,
        defaultPrice: row.storeProduct.defaultPrice.toString(),
        defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
        googleProductId: row.storeProduct.googleProductId,
        appleProductId: row.storeProduct.appleProductId,
      }),
    });
    logger.info('caravan.item.getActive.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

export const getAllCaravanItems = async (req: ListItemRequest) => {
  try {
    ensurePermission('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
    const isAdmin = hasRole('ADMIN');
    if (!isAdmin) {
      return getActiveCaravanItems(req);
    }
    const { query, cursor, limit, sort, search } = req.query;
    logger.debug('caravan.item.getAll.start');
    const baseWhere = buildWhere({
      query,
      search,
      searchFields: ['item.name'],
    });
    const where: Prisma.CaravanItemWhereInput = {
      ...baseWhere,
    };
    const orderByRaw = buildOrderBy(sort, CARAVAN_ITEM_SORT_CFG, CARAVAN_ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.CaravanItemWhereInput,
      Prisma.CaravanItemGetPayload<{ include: { item: true; storeProduct: true } }>,
      CaravanItemModel
    >({
      prismaFindMany: args =>
        prisma.caravanItem.findMany({
          ...(args as Prisma.CaravanItemFindManyArgs),
          include: { item: true, storeProduct: true },
        }),
      sortCfg: CARAVAN_ITEM_SORT_CFG,
      cursorDefaults: CARAVAN_ITEM_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: row => ({
        id: row.id,
        itemId: row.itemId,
        storeProductId: row.storeProductId,
        status: row.status,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        name: row.item.name,
        imageUrl: row.item.imageUrl,
        defaultPrice: row.storeProduct.defaultPrice.toString(),
        defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
        googleProductId: row.storeProduct.googleProductId,
        appleProductId: row.storeProduct.appleProductId,
      }),
    });
    logger.info('caravan.item.getAll.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'CaravanItem');
  }
};

