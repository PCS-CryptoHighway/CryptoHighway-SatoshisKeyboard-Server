import { NextFunction, Response } from 'express';
import {
  createNotificationCampaign,
  executeNotificationCampaign,
  getNotificationCampaignById,
  getNotificationCampaigns,
  getNotificationCampaignRuns,
  updateNotificationCampaign,
} from './campaign.service';
import { AuthRequest } from '../../../core/types/request';
import { listItemRequestSchema } from '../../../core/types/schema';
import logger from '../../../core/config/logger';

//TODO: Testler yazılacak

export const createNotificationCampaignHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createNotificationCampaign({ ...req.body, createdById: req.user?.uid });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getNotificationCampaignByIdHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getNotificationCampaignById(req.params.id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getNotificationCampaignsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getNotificationCampaigns(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const updateNotificationCampaignHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await updateNotificationCampaign({ ...req.body, id: req.params.id });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const executeNotificationCampaignHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    executeNotificationCampaign(req.params.id).catch(error => {
      logger.error('CRITICAL: Failed to execute notification campaign', { error });
    });
    res.status(202).json({
      message: 'Notification campaign execution started with id: ' + req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

export const getNotificationCampaignRunsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getNotificationCampaignRuns(query);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
