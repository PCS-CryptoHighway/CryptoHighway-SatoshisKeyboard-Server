import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { createUser, getAuthUser } from './user.service';
import { CreateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error'; // Yolunu kontrol et!
import { providerMap } from '../../utils/providerMap';

export async function createUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toCreateCommand(req);
    const user = await createUser(command);
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
}

function toCreateCommand(req: AuthRequest): CreateUserCommand {
  const user = req.user;
  if (!user) throw new HttpError(401, 'Unauthorized');
  const { platform, username, avatarUrl } = req.body;
  const email = user.email;
  const id = user.uid;
  if (!email) {
    throw new HttpError(400, 'Email is required in token');
  }
  const command: CreateUserCommand = {
    id,
    username,
    email,
    provider: providerMap[user.firebase.sign_in_provider],
    platform,
    avatarUrl: avatarUrl ?? user.picture,
    isVerified: user.email_verified ?? false,
  };
  return command;
}

export async function getAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const user = await getAuthUser(req.user!.uid);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}
