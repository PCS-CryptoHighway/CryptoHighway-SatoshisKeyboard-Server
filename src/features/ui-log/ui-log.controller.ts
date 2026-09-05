import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { createUiLog, listUiLogs } from './ui-log.service';
import { ensurePermission } from '../../core/services/permission.service';
import { listItemRequestSchema } from '../../core/types/schema';

export const createUiLogHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // user may be unauthenticated; uid optional
    const uid = req.user?.uid;
    // `req.ip` yalnız KAYNAK SINIFI (Apple bloğu) için okunur; kaydedilmez (K1'').
    const log = await createUiLog(req.body, uid, req.ip);
    res.status(201).json({ data: { id: log.id } });
  } catch (error) {
    next(error);
  }
};

export const listUiLogsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // GÜVENLİK (audit HIGH): tüm kullanıcıların hata logları = hassas (info disclosure).
    // ensurePermission import edilmiş ama çağrılmıyordu → herkes okuyabiliyordu. Admin-only.
    ensurePermission('ui-log/READ', { allowRoles: ['ADMIN'] });
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUiLogs(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
