import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { getRadarIntel, executePrompt } from './prompt.service';

export const getRadarIntelHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await getRadarIntel(req.user!.uid);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const executePromptHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { technology, directive } = req.body;
    const result = await executePrompt(req.user!.uid, technology, directive);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};
