import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import {
  createStoreProductCommandSchema,
  updateStoreProductCommandSchema,
} from './store-product.schema';
import { validate } from '../../utils/validate';
import prisma from '../../core/config/db';
import { ensurePermission } from '../../core/services/permission.service';

export const createStoreProduct = async (data: unknown) => {
  try {
    const parsed = validate(createStoreProductCommandSchema, data);
    ensurePermission('storeProduct/CREATE', { allowRoles: ['ADMIN'] });
    const storeProduct = await prisma.storeProduct.create({
      data: {
        ...parsed,
      },
    });
    return storeProduct;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreProduct');
  }
};

export const getStoreProducts = async () => {
  try {
    // Mobile client (USER) subscription ekranında planları gösterebilmek için READ izni USER'a da açık olmalı.
    ensurePermission('storeProduct/READ', { allowRoles: ['ADMIN', 'USER'] });
    const storeProducts = await prisma.storeProduct.findMany({
      include: {
        // Subscription ekranı için gerekli
        subscriptionPlans: true,
      },
    });
    return storeProducts;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreProduct');
  }
};

export const getStoreProduct = async (id: string) => {
  try {
    ensurePermission('storeProduct/READ', { allowRoles: ['ADMIN', 'USER'] });
    const storeProduct = await prisma.storeProduct.findUnique({
      where: { id },
      include: {
        subscriptionPlans: true,
      },
    });
    if (!storeProduct) throw new HttpError(404, 'Store product not found');
    return storeProduct;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreProduct');
  }
};

export const existsStoreProduct = async (id: string) => {
  try {
    ensurePermission('storeProduct/READ', { allowRoles: ['ADMIN'] });
    const exists = await prisma.storeProduct.findFirst({
      where: { id },
      select: { id: true },
    });
    return !!exists;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreProduct');
  }
};

export const updateStoreProduct = async (data: unknown) => {
  try {
    ensurePermission('storeProduct/UPDATE', { allowRoles: ['ADMIN'] });
    const parsed = validate(updateStoreProductCommandSchema, data);
    const storeProduct = await prisma.storeProduct.update({
      where: { id: parsed.id },
      data: parsed,
    });
    return storeProduct;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreProduct');
  }
};

export const deleteStoreProduct = async (id: string) => {
  try {
    ensurePermission('storeProduct/DELETE', { allowRoles: ['ADMIN'] });
    await prisma.storeProduct.delete({ where: { id } });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'StoreProduct');
  }
};
