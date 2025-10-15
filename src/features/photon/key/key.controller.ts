import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { createApiKey } from './key.service';
import { createApiKeyCommandSchema, createApiKeyRequestSchema } from './key.schema';

export const createApiKeyHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, scopes, owner, expiresAt, rateLimitPerMin, metadata } =
      createApiKeyRequestSchema.parse(req).body;
    const command = { name, scopes, owner, expiresAt, rateLimitPerMin, metadata };
    const result = await createApiKey(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};
