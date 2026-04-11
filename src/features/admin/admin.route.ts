import { Router } from 'express';
import { getStats } from './admin.controller';
import { authenticator } from '../../core/middlewares/auth';

const adminRouter = Router();

// Tüm admin istekleri önce JWT Token duvarından geçer
adminRouter.use(authenticator);

// Dashboard verilerini çekmek için endpoint (Örn: GET /admin/dashboard-stats)
adminRouter.get('/dashboard-stats', getStats);

export default adminRouter;
