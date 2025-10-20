import { Router } from 'express';
import { createFriendRequestSchema } from './friend.schema';
import {
  acceptFriendRequestHandler,
  createFriendRequestHandler,
  listFriendsHandler,
  rejectFriendRequestHandler,
  listFriendRequestsHandler,
} from './friend.controller';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

router.post('/requests', validator(createFriendRequestSchema), createFriendRequestHandler);
router.post('/requests/:id/accept', acceptFriendRequestHandler);
router.post('/requests/:id/reject', rejectFriendRequestHandler);
router.get('/', validator(listItemRequestSchema), listFriendsHandler);
router.get('/requests', validator(listItemRequestSchema), listFriendRequestsHandler);

export default router;
