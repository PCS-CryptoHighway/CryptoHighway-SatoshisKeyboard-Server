import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listItemRequestSchema, requestSchema } from '../../../core/types/schema';
import { ResponseModelBuilder } from '../../../core/rest/responseModel';
import {
  AddRotationItemsCommand,
  CaravanRotationItemModel,
  CreateRotationCommand,
  DeleteRotationItemsCommand,
  UpdateRotationCommand,
} from './caravan.rotation.types';
import { CaravanRotation } from '@prisma/client';
import {
  addRotationItems,
  createRotation,
  deleteRotation,
  deleteRotationItems,
  getCurrentRotation,
  getRotation,
  listRotation,
  updateRotation,
} from './caravan.rotation.service';
import { toCreateCommand } from './caravan.rotation.request.assembler';

const builder = new ResponseModelBuilder<CaravanRotation>();
const caravanRotationBuilder = new ResponseModelBuilder<CaravanRotationItemModel>();

/** Rotation oluşturur. */
export async function createRotationHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { type, startsAt } = req.body;

  const command: CreateRotationCommand = await toCreateCommand({ type, startsAt });

  try {
    const result = await createRotation(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

/** Rotation günceller. */
export async function updateRotationHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;
  const { type, startsAt, endsAt } = req.body;

  const command: UpdateRotationCommand = { id, type, startsAt, endsAt };

  try {
    const result = await updateRotation(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Rotation siler. */
export async function deleteRotationHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;

  try {
    await deleteRotation(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Tekil rotation getirir. Includes destekler. */
export async function getRotationHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;
  const query = requestSchema.parse({ query: req.query });
  try {
    const result = await getRotation(id);
    const responseModel = await builder.toModel(result, query);
    res.status(200).json(responseModel);
  } catch (error) {
    next(error);
  }
}

/** Rotation listesini döner. */
export const listRotationHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const pageResult = await listRotation(query);
    const response = await builder.toCollectionModel(pageResult, query);
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

/** Aktif rotation'ı ve item'larını döner. */
export const getCurrentRotationHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const rotation = await getCurrentRotation(query);
    const response = await caravanRotationBuilder.toCollectionModel(rotation, query);
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

/** Rotation'a item ekler. */
export async function addRotationItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;
  const { items } = req.body;
  const command: AddRotationItemsCommand = { rotationId: id, items };
  try {
    const result = await addRotationItems(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Rotation'dan item siler. */
export async function deleteRotationItemsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const { id } = req.params;
  const { itemIds, all } = req.body;
  const command: DeleteRotationItemsCommand = { rotationId: id, itemIds, all };
  try {
    await deleteRotationItems(command);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
