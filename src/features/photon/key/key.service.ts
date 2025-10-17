import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ensurePermission } from '../../../core/services/permission.service';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { createApiKeyCommandSchema } from './key.schema';
import crypto from 'crypto';

const base64url = (buf: Buffer) =>
  buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const sha256 = (input: string | Buffer) => crypto.createHash('sha256').update(input).digest();

export const createApiKey = async (cmd: unknown) => {
  try {
    ensurePermission('apikey/CREATE');
    const { name, scopes, owner, expiresAt, rateLimitPerMin, metadata } = validate(
      createApiKeyCommandSchema,
      cmd,
    );

    const rawKey = `v1_${base64url(crypto.randomBytes(24))}`;
    const salt = base64url(crypto.randomBytes(16));
    const saltLookup = crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, 16);
    const keyHash = crypto
      .createHash('sha256')
      .update(salt + rawKey)
      .digest('hex');
    const fingerprint = base64url(sha256(rawKey).subarray(0, 8));
    const created = await prisma.apiKey.create({
      data: {
        name,
        scopes,
        owner,
        salt,
        saltLookup,
        keyHash,
        fingerprint,
        expiresAt,
        rateLimitPerMin,
        metadata,
      },
      select: {
        id: true,
        name: true,
        owner: true,
        fingerprint: true,
        scopes: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    logger.info('apikey.create.success', {
      apiKeyId: created.id,
      name: created.name,
      owner: created.owner,
      fingerprint: created.fingerprint,
      scopes: created.scopes,
    });
    return { ...created, key: rawKey };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'ApiKey');
  }
};
