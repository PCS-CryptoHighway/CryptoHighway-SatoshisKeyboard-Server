import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listItemRequestSchema } from '../../../core/types/schema';
import {
  createRewardCampaign,
  getRewardCampaignById,
  getRewardCampaigns,
  updateRewardCampaign,
  getActiveRewardCampaignsForPlayer,
} from './reward.campaign.service';

export const createRewardCampaignHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createRewardCampaign(req.body);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const updateRewardCampaignHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await updateRewardCampaign({ id: req.params.id, ...req.body });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getRewardCampaignByIdHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getRewardCampaignById(req.params.id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * Oyuncu ucu — aktif kampanyalar. Admin listesi (arama/cursor/pasifler)
 * ayrı handler'da ve ayrı yetkide kalır.
 */
export const getActiveRewardCampaignsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await getActiveRewardCampaignsForPlayer(req.locale);
    res.status(200).json({ data });
  } catch (error) {
    next(error);
  }
};

export const getRewardCampaignsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getRewardCampaigns(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
