import { Response } from 'express';
import { getShowcase, updateShowcase } from './showcase.service';
import { AuthRequest } from '../../core/types/request';

export const getShowcaseHandler = async (req: AuthRequest, res: Response) => {
  const userId = req.user?.uid;
  const result = await getShowcase(userId!);
  res.status(200).json(result);
};

export const updateShowcaseHandler = async (req: AuthRequest, res: Response) => {
  const userId = req.user?.uid;
  const { itemIds } = req.body;
  const result = await updateShowcase(userId!, itemIds);
  res.status(200).json(result);
};
