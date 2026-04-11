import { Router } from 'express';
import {
  getAllBadgeSlotsHandler,
  getBadgeSlotHandler,
  selectBadgePassiveHandler,
} from './badge.controller';

const router = Router();

// GET /v3/badges — Tüm 3 slot'un badge durumu
router.get('/', getAllBadgeSlotsHandler);

// GET /v3/badges/:slot — Tek slot badge durumu
router.get('/:slot', getBadgeSlotHandler);

// POST /v3/badges/:slot/passive — Pasif seçimi
router.post('/:slot/passive', selectBadgePassiveHandler);

export default router;
