import { createPurhaseCommandSchema } from './purchase.schema';
import { validate } from '../../utils/validate';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import storeProviderService from '../store-provider';
import { getStoreProduct } from '../store-product/store-product.service';
import prisma from '../../core/config/db';
import { PaymentProvider, PurchaseStatus, PurchaseType } from '@prisma/client';
import { addItemToUser } from '../item/item.service';
import { depositFunds } from '../wallet/wallet.service';
import { getTopUp } from '../caravan/topup/caravan.topup.service';
export const purchase = async (data: unknown) => {
  try {
    const parsed = validate(createPurhaseCommandSchema, data);
    logger.debug('purchase.start', { parsed });
    const storeProduct = await getStoreProduct(parsed.storeProductId);
    const validationResult = await storeProviderService.validate({
      provider: parsed.provider,
      token: parsed.receipt,
      productId:
        parsed.provider === 'GOOGLE' ? storeProduct?.googleProductId : storeProduct?.appleProductId,
    });
    if (!validationResult.success || !validationResult.isValid) {
      logger.warn('Purchase validation failed', { validationResult });
      throw new HttpError(400, 'Purchase validation failed');
    }
    if (parsed.type === PurchaseType.ITEM)
      return purchaseItem({
        type: PurchaseType.ITEM,
        itemId: parsed.itemId!,
        userId: parsed.userId,
        provider: parsed.provider,
        storeProductId: parsed.storeProductId,
        transactionId: validationResult.transactionId,
        originalTransactionId: validationResult.originalTransactionId ?? '',
        receipt: parsed.receipt,
      });
    if (parsed.type === PurchaseType.TOPUP) {
      return purchaseTopup({
        type: parsed.type,
        topupId: parsed.topupId!,
        userId: parsed.userId,
        provider: parsed.provider,
        storeProductId: parsed.storeProductId,
        transactionId: validationResult.transactionId,
        originalTransactionId: validationResult.originalTransactionId ?? '',
        receipt: parsed.receipt,
      });
    }
    throw new HttpError(400, 'Invalid purchase type');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Purchase');
  }
};

type PurchasePayload = {
  userId: string;
  storeProductId: string;
  provider: PaymentProvider;
  transactionId: string;
  originalTransactionId: string;
  receipt: string;
};

type PurchaseItemPayload = {
  type: typeof PurchaseType.ITEM;
  itemId: string;
} & PurchasePayload;

type PurchaseTopupPayload = {
  type: typeof PurchaseType.TOPUP;
  topupId: string;
} & PurchasePayload;

const purchaseItem = async (data: PurchaseItemPayload) => {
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
      await addItemToUser(tx, data.userId, data.itemId);
      return purchase;
    });
    logger.info('purchaseItem.success', { data });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Purchase');
  }
};

const purchaseTopup = async (data: PurchaseTopupPayload) => {
  try {
    const topup = await getTopUp(data.topupId);
    const result = await prisma.$transaction(async tx => {
      const purchase = await tx.purchase.create({
        data: {
          ...data,
          status: PurchaseStatus.COMPLETED,
          processedAt: new Date(),
          validatedAt: new Date(),
        },
      });
      await depositFunds(tx, {
        amount: topup.amount,
        currency: topup.currency,
        userId: data.userId,
      });
      return purchase;
    });
    logger.info('purchaseTopup.success', { data });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Purchase');
  }
};
