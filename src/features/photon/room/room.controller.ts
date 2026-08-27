import { NextFunction, Response } from 'express';
import {
  cancelRoom,
  changeHost,
  createRoom,
  getRoomByPhotonId,
  joinRoom,
  leaveRoom,
  getRoomParticipantByPhotonRoomIdAndUserId,
  listRoom,
  startGame,
  submitScore,
  mine,
} from './room.service';
import { AuthRequest } from '../../../core/types/request';
import { HttpError } from '../../../core/types/error';
import { listItemRequestSchema } from '../../../core/types/schema';

export const createRoomHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { photonRoomId, items, actorNumber } = req.body;
    const command = {
      hostId: req.user?.uid,
      photonRoomId,
      items,
      actorNumber,
      // Slug ROUTE'tan gelir (`roomRouterFor('minerift')`), gövdeden DEĞİL:
      // istemcinin gönderdiği bir slug, oyuncuyu başka oyunun odasına
      // sokabilirdi. Yol neyse oyun odur.
      gameSlug: (req as AuthRequest & { gameSlug?: string }).gameSlug,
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
    const { items, actorNumber } = req.body;
    const userId = req.user?.uid;
    await joinRoom({ photonRoomId: id, userId, items, actorNumber });
    res.status(200).json({ message: 'Joined room successfully' });
  } catch (error) {
    next(error);
  }
};

export const leaveRoomHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    await leaveRoom({ photonRoomId: id, userId });
    res.status(204).json({ message: 'Left room successfully' });
  } catch (error) {
    next(error);
  }
};

export const cancelRoomHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    await cancelRoom({ photonRoomId: id, userId: req.user?.uid });
    res.status(204).json({ message: 'Cancelled room successfully' });
  } catch (error) {
    next(error);
  }
};

export const changeHostHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    const room = await changeHost({ photonRoomId: id, newHostUserId: userId });
    res.status(200).json({ data: room });
  } catch (error) {
    next(error);
  }
};

export const getRoomHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const room = await getRoomByPhotonId(id);
    res.status(200).json({ data: room });
  } catch (error) {
    next(error);
  }
};

export const getParticipantHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(401, 'Unauthorized');
    }
    const participant = await getRoomParticipantByPhotonRoomIdAndUserId(id, userId);
    res.status(200).json({ data: participant });
  } catch (error) {
    next(error);
  }
};

export const getRoomListHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const rooms = await listRoom(query);
    res.status(200).json(rooms);
  } catch (error) {
    next(error);
  }
};

export const startGameHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    const room = await startGame({ photonRoomId: id, userId });
    res.status(200).json({ data: room });
  } catch (error) {
    next(error);
  }
};

export const submitScoreHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    // 🔴 GÖVDEDEN SKOR OKUNMAZ. Eskiden `score` ve `players[].personalScore`
    // buradan geçiyordu — host herkesin skorunu, kendisi dahil, kendi yazıyordu
    // ve o değer LEADERBOARD'a gidiyordu. Artık skoru sunucu kendi sayımından
    // türetiyor; istemcinin bildirdiği tek şey NİYET: "koşu bitti".
    const room = await submitScore({ photonRoomId: id, userId });
    res.status(200).json({ data: room });
  } catch (error) {
    next(error);
  }
};

export const mineHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    // 🔴 GÖVDEDEN ÖDÜL GİRDİSİ OKUNMAZ. Eskiden `tier`/`usdMultiplier`/
    // `dimension` buradan geçiyordu — ödülün dört çarpanından ÜÇÜ istemciden.
    // Artık hepsi odadan; istemcinin bildirdiği tek şey NİYET.
    await mine({ photonRoomId: id, userId });
    res.status(204).json();
  } catch (error) {
    next(error);
  }
};
