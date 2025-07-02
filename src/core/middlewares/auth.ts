import { Response, NextFunction } from 'express';
import admin from '../config/firebase';
import { AuthRequest } from '../types/AuthRequest';
import { HttpError } from '../types/error';
import logger from '../config/logger';

export async function authenticator(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logger.warn('Authorization header missing or malformed', { path: req.originalUrl, ip: req.ip });
    return next(new HttpError(401, 'Unauthorized', { path: req.originalUrl }));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (error) {
    return next(new HttpError(401, 'Unauthorized access', { error, path: req.originalUrl }));
  }
}
