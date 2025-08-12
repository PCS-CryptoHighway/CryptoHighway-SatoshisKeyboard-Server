import { z } from 'zod';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import {
  configSchemas,
  createConfigurationCommandSchema,
  updateConfigurationCommandSchema,
} from './configuration.schema';
import { CreateConfigurationCommand, UpdateConfigurationCommand } from './configuration.types';

export const createConfiguration = async (data: CreateConfigurationCommand) => {
  try {
    const parsed = validate(createConfigurationCommandSchema, data);
    const result = await prisma.configuration.create({
      data: {
        key: parsed.key,
        data: parsed.data,
      },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

export const updateConfiguration = async (data: UpdateConfigurationCommand) => {
  try {
    const parsed = validate(updateConfigurationCommandSchema, data);
    const result = await prisma.configuration.update({
      where: { id: data.id },
      data: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

export const deleteConfiguration = async (id: string) => {
  try {
    const result = await prisma.configuration.delete({
      where: { id },
    });
    logger.info('Configuration DELETED -> ', result);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

export const getConfiguration = async (id: string) => {
  try {
    const result = await prisma.configuration.findUnique({
      where: { id },
    });
    if (!result) throw new HttpError(404, `Configuration with id: ${id} is not found`);
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
};

export async function getConfigurationByKey(key: string) {
  try {
    const row = await prisma.configuration.findUnique({ where: { key } });
    if (!row) throw new HttpError(404, `Configuration with key: ${key} is not found`);
    return { key: row.key, data: row.data };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Configuration');
  }
}
