import { NextFunction, Request, Response } from 'express';
import { cancelRoom, changeHost, createRoom, joinRoom, leaveRoom } from './room.service';
import { AuthRequest } from '../../../core/types/request';

export const createRoomHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { gameId, photonRoomId, items } = req.body;
    const command = {
      hostId: req.user?.uid,
      gameId,
      photonRoomId,
      items,
    };
    const room = await createRoom(command);
    res.status(201).json({ data: room });
  } catch (error) {
    next(error);
  }
};

export const joinRoomHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;
    await joinRoom(id, userId);
    res.status(200).json({ message: 'Joined room successfully' });
  } catch (error) {
    next(error);
  }
};

export const leaveRoomHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;
    await leaveRoom(id, userId);
    res.status(200).json({ message: 'Left room successfully' });
  } catch (error) {
    next(error);
  }
};

export const cancelRoomHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;
    await cancelRoom(id, userId);
    res.status(200).json({ message: 'Cancelled room successfully' });
  } catch (error) {
    next(error);
  }
};

export const changeHostHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;
    const room = await changeHost(id, userId);
    res.status(200).json({ data: room });
  } catch (error) {
    next(error);
  }
};
