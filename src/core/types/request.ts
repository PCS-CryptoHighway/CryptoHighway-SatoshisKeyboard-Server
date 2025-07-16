import { Request } from 'express';
import { DecodedIdToken } from 'firebase-admin/lib/auth/token-verifier';
import { Permission } from '../../features/role/role.types';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  claims?: Permission[];
}
