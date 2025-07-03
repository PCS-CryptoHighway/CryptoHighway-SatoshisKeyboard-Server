import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { createUser } from './user.service';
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
  const { platform } = req.body;
  const email = user.email;
  const id = user.uid;
  if (!email) {
    throw new HttpError(400, 'Email is required in token');
  }
  const command: CreateUserCommand = {
    id,
    email,
    provider: providerMap[user.firebase.sign_in_provider],
    platform,
  };
  return command;
}
