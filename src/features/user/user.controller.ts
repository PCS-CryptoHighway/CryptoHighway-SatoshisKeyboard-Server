import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  createUser,
  getUser,
  updateUser,
  deleteUser,
  getUserMemoryCore,
  listUsers,
} from './user.service';
import { listItemRequestSchema } from '../../core/types/schema';
import { toCreateCommand, toUpdateCommand } from './user.mapper';
import {
  getUserActiveSubscription,
  getUserSubscriptions,
} from '../subscription/subscription.service';
import { delCache, getCache } from '../../core/services/redis.service';
import { getPreVerifiedKey } from '../../utils/redisKey';
import admin from '../../core/config/firebase';
import logger from '../../core/config/logger';

/** Kimliği doğrulanmış kullanıcıyı oluşturur. */
export async function createUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const email = req.user!.email;
    if (email) {
      try {
        // Anahtar TEK yerden üretilir: burada Firebase jetonundan gelen
        // e-posta, yazan tarafta ise istek gövdesindeki e-posta kullanılıyor.
        // Yazım farkı sessizce emailVerified atlanmasına yol açardı.
        const preVerifiedKey = getPreVerifiedKey(email);
        const preVerified = await getCache<string>(preVerifiedKey);
        if (preVerified) {
          await admin.auth().updateUser(req.user!.uid, { emailVerified: true });
          await delCache(preVerifiedKey);
        }
      } catch (error) {
        logger.warn('user.create.preverify.cache.unavailable', {
          email,
          error: String((error as Error)?.message ?? error),
        });
      }
    }
    const command = toCreateCommand(req);
    const user = await createUser(command);
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı günceller. */
export async function updateUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toUpdateCommand(req);
    const user = await updateUser(command);
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı siler. */
export async function deleteUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    await deleteUser(userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı getirir. */
export async function getUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const user = await getUser(userId);
    res.status(200).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının cüzdanını getirir. */
export async function getUserMemoryCoreHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const memoryCore = await getUserMemoryCore(userId);
    res.status(200).json(memoryCore);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcıları listeler (paged/list). */
export async function listUsersHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUsers(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının aktif aboneliğini getirir. */
export async function getUserActiveSubscriptionHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id: userId } = req.params;
    const subscription = await getUserActiveSubscription(userId);
    res.status(200).json({ data: subscription });
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının tüm aboneliklerini getirir. */
export async function getUserSubscriptionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id: userId } = req.params;
    const subscriptions = await getUserSubscriptions(userId);
    res.status(200).json({ data: subscriptions });
  } catch (error) {
    next(error);
  }
}
