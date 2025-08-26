import { Request } from 'express';
import { DecodedIdToken } from 'firebase-admin/lib/auth/token-verifier';
import { Permission } from '../../features/role/role.types';

/**
 * Kimliği doğrulanmış istek tipi. Firebase token içeriğini `user` alanına taşır.
 */
export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}
