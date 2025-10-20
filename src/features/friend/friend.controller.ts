import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import {
  acceptFriendRequest,
  createFriendRequest,
  listFriends,
  rejectFriendRequest,
  listFriendRequests,
} from './friend.service';
import { listItemRequestSchema } from '../../core/types/schema';
import { HttpError } from '../../core/types/error';

export const createFriendRequestHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { username } = req.body;
    const command = {
      username,
      requesterId: req.user?.uid,
    };
    const result = await createFriendRequest(command);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const acceptFriendRequestHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id: requestId } = req.params;
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const result = await acceptFriendRequest(requestId, userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const rejectFriendRequestHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { id: requestId } = req.params;
    const result = await rejectFriendRequest(requestId, userId);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listFriendsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listFriends(userId, query);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listFriendRequestsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listFriendRequests(userId, query);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
