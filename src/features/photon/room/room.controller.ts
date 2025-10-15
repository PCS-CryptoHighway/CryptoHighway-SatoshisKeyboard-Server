import { NextFunction, Request, Response } from 'express';
import { createRoom } from './room.service';

export const createRoomHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { hostId, gameId, photonRoomId } = req.body;
    const command = {
      hostId,
      gameId,
      photonRoomId,
    };
    const room = await createRoom(command);
    res.status(201).json(room);
  } catch (error) {
    next(error);
  }
};
