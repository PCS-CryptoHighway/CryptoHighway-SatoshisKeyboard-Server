import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { CreateConfigurationCommand, UpdateConfigurationCommand } from './configuration.types';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { listItemRequestSchema } from '../../core/types/schema';
import { Configuration } from '@prisma/client';
import {
  createConfiguration,
  deleteConfiguration,
  getConfiguration,
  listConfiguration,
  updateConfiguration,
} from './configuration.service';

const builder = new ResponseModelBuilder<Configuration>();

/** Konfigürasyon oluşturur. */
export const createConfigurationHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { key, data } = req.body;
    const command: CreateConfigurationCommand = { key, data };
    const result = await createConfiguration(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

/** Konfigürasyon günceller. */
export const updateConfigurationHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const { data } = req.body;
    const command: UpdateConfigurationCommand = { data, id };
    const result = await updateConfiguration(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/** Konfigürasyon siler. */
export const deleteConfigurationHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    await deleteConfiguration(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

/** Tekil konfigürasyon getirir. */
export const getConfigurationHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const result = await getConfiguration(id);
    const model = await builder.toModel(result);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

/** Konfigürasyon listesini döner. */
export const listConfigurationHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const pageResult = await listConfiguration(query);
    const response = await builder.toCollectionModel(pageResult, query);
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
