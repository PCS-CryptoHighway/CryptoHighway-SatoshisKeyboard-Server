import { NextFunction, Response } from 'express';
import {
  createStoreProduct,
  deleteStoreProduct,
  getStoreProduct,
  getStoreProducts,
  updateStoreProduct,
} from './store-product.service';
import { AuthRequest } from '../../core/types/request';

//TODO: Testler yazılacak, google ve apple store hesapları açıldıktan sonra sync edilecek

export const createStoreProductHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const storeProduct = await createStoreProduct(req.body);
    res.status(201).json({ data: storeProduct });
  } catch (error) {
    next(error);
  }
};

export const getStoreProductsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const storeProducts = await getStoreProducts();
    res.status(200).json({ data: storeProducts });
  } catch (error) {
    next(error);
  }
};

export const getStoreProductHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const storeProduct = await getStoreProduct(id);
    res.status(200).json({ data: storeProduct });
  } catch (error) {
    next(error);
  }
};

export const updateStoreProductHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const storeProduct = await updateStoreProduct({ ...req.body, id: req.params.id });
    res.status(200).json({ data: storeProduct });
  } catch (error) {
    next(error);
  }
};

export const deleteStoreProductHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    await deleteStoreProduct(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};
