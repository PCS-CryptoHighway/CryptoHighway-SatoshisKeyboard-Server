import { NextFunction, Response, Request } from 'express';
import { AvatarKind, getAvatars } from './avatar.service';

export const getAvatarsHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { kind } = req.query as { kind: AvatarKind };
    const avatars = await getAvatars(kind);
    res.status(200).json({ data: avatars });
  } catch (error) {
    next(error);
  }
};
