import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { createUiLog, listUiLogs } from './ui-log.service';
import { ensurePermission } from '../../core/services/permission.service';
import { listItemRequestSchema } from '../../core/types/schema';

export const createUiLogHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // user may be unauthenticated; uid optional
    const uid = req.user?.uid;
    const log = await createUiLog(req.body, uid);
    res.status(201).json({ data: { id: log.id } });
  } catch (error) {
    next(error);
  }
};

export const listUiLogsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUiLogs(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
