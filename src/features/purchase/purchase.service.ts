import { createPurhaseCommandSchema } from './purchase.schema';
import { validate } from '../../utils/validate';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import storeProviderService from '../store-provider';
import prisma from '../../core/config/db';
import { PaymentProvider, PurchaseStatus, PurchaseType } from '@prisma/client';
import { addItemToUser, addItemToUserWithQuantity } from '../item/item.service';
import { depositFunds } from '../memoryCore/memoryCore.service';
import { getTopUp } from '../caravan/topup/caravan.topup.service';
import { getCaravanItem } from '../caravan/item/caravan.item.service';
import { SubscriptionStatus } from '@prisma/client';
import { assignRole } from '../role/role.service';
import { PurchaseCommand } from './purchase.schema';
import { Decimal } from '@prisma/client/runtime/library';
import { ensurePermission, hasRole } from '../../core/services/permission.service';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy } from '../../utils/deployment-by';
import { buildWhere } from '../../utils/filter-parser';
import { PURCHASE_CURSOR_DEFAULTS, PURCHASE_SORT_CFG } from './purchase.config';
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { getSecureContext } from '../../core/config/context';

export type FullPurchaseData = PurchaseCommand & {
  transactionId: string;
  originalTransactionId: string;
};

type ItemTransactionPayload = {
  type: 'ITEM';
  itemId: string;
};

type TopupTransactionPayload = {
  type: 'TOPUP';
  amount: Decimal;
  currency: string;
  itemId?: string; // GOLD currency için item ID
};

export type TransactionPayload = ItemTransactionPayload | TopupTransactionPayload;

export const purchase = async (data: unknown) => {
  try {
    ensurePermission('purchase/CREATE', { allowRoles: ['USER'] });
    const command = validate(createPurhaseCommandSchema, data);
    logger.debug('purchase.start', { command });
    let providerProductId: string;
    let transactionPayload: ItemTransactionPayload | TopupTransactionPayload;

    if (command.type === PurchaseType.ITEM) {
      let item;
      try {
        item = await getCaravanItem(command.caravanItemId);
      } catch {
        // caravanItemId UUID ile bulunamadıysa Apple/Google product ID ile dene
        const caravanItemByProductId = await prisma.caravanItem.findFirst({
          where: {
            storeProduct: {
              OR: [
                { appleProductId: command.caravanItemId },
                { googleProductId: command.caravanItemId },
              ],
            },
            status: 'ACTIVE',
            startsAt: { lte: new Date() },
            endsAt: { gt: new Date() },
          },
          include: {
            storeProduct: true,
            item: true,
          },
        });
        if (!caravanItemByProductId) {
          throw new HttpError(404, 'Caravan item not found');
        }
        item = {
          ...caravanItemByProductId,
          itemId: caravanItemByProductId.item.id,
          appleProductId: caravanItemByProductId.storeProduct.appleProductId,
          googleProductId: caravanItemByProductId.storeProduct.googleProductId,
        };
      }
      providerProductId =
        command.provider === PaymentProvider.APPLE ? item.appleProductId : item.googleProductId;
      transactionPayload = { type: PurchaseType.ITEM, itemId: item.itemId };
    } else {
      const topup = await getTopUp(command.topupId);
      providerProductId =
        command.provider === PaymentProvider.APPLE ? topup.appleProductId : topup.googleProductId;

      // GOLD currency ise item ID'sini bul
      let goldItemId: string | undefined;
      if (topup.currency === 'GOLD') {
        const goldItem = await prisma.item.findUnique({
          where: { itemCode: 'GOLD' },
          select: { id: true },
        });
        if (!goldItem) {
          throw new HttpError(500, 'GOLD item not found in database');
        }
        goldItemId = goldItem.id;
      }

      transactionPayload = {
        type: PurchaseType.TOPUP,
        amount: topup.amount,
        currency: topup.currency,
        itemId: goldItemId,
      };
    }
    const validationResult = await storeProviderService.validate({
      provider: command.provider,
      token: command.receipt,
      productId: providerProductId,
    });
    if (!validationResult.success || !validationResult.isValid)
      throw new HttpError(
        400,
        'Purchase validation failed',
        {
          provider: command.provider,
          validationError: validationResult.error,
          transactionId: validationResult.transactionId,
          debugInfo: validationResult,
        },
        'PURCHASE_VALIDATION_ERROR',
      );
    const fullPurchaseData = {
      ...command,
      transactionId: validationResult.transactionId,
      originalTransactionId: validationResult.originalTransactionId ?? '',
    };

    const purchase = await _processPurchaseTransaction(fullPurchaseData, transactionPayload);
    try {
      await storeProviderService.consume(command.provider, command.receipt, providerProductId);
      logger.info('purchase.consume.success', { transactionId: validationResult.transactionId });
    } catch (consumeError) {
      logger.error('purchase.consume.failed', {
        error: consumeError,
        receipt: command.receipt,
      });
    }
    return purchase;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Purchase');
  }
};

const _processPurchaseTransaction = async (
  data: FullPurchaseData,
  payload: ItemTransactionPayload | TopupTransactionPayload,
) => {
  try {
    const result = await prisma.$transaction(async tx => {
      const purchase = await tx.purchase.create({
        data: {
          ...data,
          status: PurchaseStatus.COMPLETED,
          processedAt: new Date(),
          validatedAt: new Date(),
        },
      });

      if (payload.type === PurchaseType.ITEM) {
        await addItemToUser(tx, data.userId, payload.itemId);
      } else if (payload.type === PurchaseType.TOPUP) {
        // GOLD currency ise UserItem olarak ekle, değilse memoryCore'a deposit et
        if (payload.currency === 'GOLD' && payload.itemId) {
          await addItemToUserWithQuantity(
            tx,
            data.userId,
            payload.itemId,
            payload.amount.toNumber(),
          );
          logger.info('purchase.gold.added', {
            userId: data.userId,
            amount: payload.amount.toString(),
          });
        } else {
          await depositFunds(tx, {
            amount: payload.amount,
            userId: data.userId,
          });
        }
      }

      return purchase;
    });
    logger.info('processPurchase.success', { data });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Purchase');
  }
};

export const getAllPurchases = async (req: ListItemRequest) => {
  try {
    ensurePermission('purchase/QUERY', { allowRoles: ['ADMIN', 'USER'] });
    const { query, cursor, limit, sort } = req.query;
    const isAdmin = hasRole('ADMIN');
    logger.debug('purchase.getAll.start', { query, cursor, limit, sort });
    const where = {
      ...(isAdmin ? buildWhere({ query }) : { userId: getSecureContext()?.userId }),
    };
    const orderBy = buildOrderBy(sort, PURCHASE_SORT_CFG, PURCHASE_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.purchase.findMany,
      sortCfg: PURCHASE_SORT_CFG,
      cursorDefaults: PURCHASE_CURSOR_DEFAULTS,
      where,
      orderByRaw: orderBy,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('purchase.getAll.success.cursor', { result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Purchase');
  }
};
