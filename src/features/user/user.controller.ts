import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { createUser } from './user.service';
import { CreateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error'; // Yolunu kontrol et!

export async function createUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { provider, platform } = req.body;

    const email = req.user?.email;
    const id = req.user?.uid;

    if (!id) {
      throw new HttpError(401, 'Authentication failed: user id is required!');
    }
    if (!email) {
      throw new HttpError(400, 'Email is required in token');
    }

    const command: CreateUserCommand = {
      id,
      email,
      provider,
      platform,
    };

    const user = await createUser(command);

    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}
