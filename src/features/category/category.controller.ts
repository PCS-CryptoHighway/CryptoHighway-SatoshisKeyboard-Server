import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { CreateCategoryCommand, UpdateCategoryCommand } from './category.types';
import {
  createCategory,
  deleteCategory,
  getCategory,
  getCategoryItems,
  listCategory,
  updateCategory,
} from './category.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { Category, Item } from '@prisma/client';
import { categoryIncludeFetchers, CategoryIncludeMap } from './category.fetchers';

const builder = new ResponseModelBuilder<Category, CategoryIncludeMap>(categoryIncludeFetchers);

/**
 * Kategori oluşturur.
 */
export const createCategoryHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const body = req.body;
  const command: CreateCategoryCommand = { ...body };
  try {
    const result = await createCategory(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * Kategori günceller.
 */
export const updateCategoryHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const { id } = req.params;
  const body = req.body;
  const command: UpdateCategoryCommand = { ...body, id };
  try {
    const result = await updateCategory(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/**
 * Kategori siler.
 */
export const deleteCategoryHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const { id } = req.params;
  try {
    await deleteCategory(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

/**
 * Tekil kategori getirir. Includes destekler.
 */
export const getCategoryHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const query = requestSchema.parse({ query: req.query });

  try {
    const result = await getCategory(id);
    const model = await builder.toModel(result, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

/**
 * Kategori listesini sayfalı veya basit liste olarak döner.
 */
export const listCategoryHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const pageResult = await listCategory(query);
    const model = await builder.toCollectionModel(pageResult, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

/**
 * Kategoriye bağlı item'ları döner.
 */
export const getCategoryItemsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const { id } = req.params;

  try {
    const items = await getCategoryItems(id);
    res.status(200).json(items);
  } catch (error) {
    next(error);
  }
};
