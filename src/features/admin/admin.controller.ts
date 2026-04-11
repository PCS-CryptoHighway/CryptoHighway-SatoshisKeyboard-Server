import { Request, Response, NextFunction } from 'express';
import * as AdminService from './admin.service';
import logger from '../../core/config/logger';

export const getStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Authenticator middleware adds 'user' to req
    const reqUser = (req as any).user;
    
    // Check if role is admin. If using Firebase Custom Claims, it might be in an object
    const role = reqUser?.role || reqUser?.customClaims?.role;
    
    // Deny strongly to enforce Guideline compliance & security
    if (role !== 'ADMIN' && role !== 'admin') {
      logger.warn(`Unauthorized admin attempt from user`, { userId: reqUser?.uid });
      return res.status(403).json({ error: 'FORBIDDEN', message: 'You are not authorized to view the admin dashboard.' });
    }

    const stats = await AdminService.getDashboardStats();
    res.json({ success: true, stats });
  } catch (err) {
    next(err);
  }
};
