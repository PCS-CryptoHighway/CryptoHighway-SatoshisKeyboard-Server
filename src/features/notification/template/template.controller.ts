import { NextFunction } from 'express';
import {
  createNotificationTemplate,
  createNotificationTemplateVariant,
  getNotificationTemplateById,
  getNotificationTemplates,
  getNotificationVariantTemplates,
} from './template.service';
import { AuthRequest } from '../../../core/types/request';
import { Response } from 'express';
import { listItemRequestSchema } from '../../../core/types/schema';

//TODO: Testler yazılacak

export const createNotificationTemplateHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createNotificationTemplate({ ...req.body, createdById: req.user?.uid });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const createNotificationTemplateVariantHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createNotificationTemplateVariant({
      ...req.body,
      templateId: req.params.id,
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getNotificationTemplatesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getNotificationTemplates(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getNotificationTemplateByIdHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getNotificationTemplateById(req.params.id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getNotificationVariantTemplatesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getNotificationVariantTemplates(query, req.params.id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
