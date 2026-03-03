import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { CreateUserCommand, UpdateUserCommand } from './user.types';

/** İstekten CreateUserCommand üretir. */
export function toCreateCommand(req: AuthRequest): CreateUserCommand {
  const user = req.user;
  if (!user) throw new HttpError(401, 'Unauthorized');
  const { platform, username, avatarUrl, name } = req.body;
  const email = user.email;
  const id = user.uid;
  if (!email) {
    throw new HttpError(400, 'Email is required in token');
  }
  const identitiesFromToken = user.firebase?.identities as Record<string, string[]> | undefined;
  const identities =
    identitiesFromToken && Object.keys(identitiesFromToken).length > 0
      ? identitiesFromToken
      : { email: [email] };

  const command: CreateUserCommand = {
    id,
    username,
    email,
    status: 'ACTIVE',
    provider: user.firebase.sign_in_provider,
    identities,
    platform,
    avatarUrl: avatarUrl,
    isVerified: user.email_verified ?? false,
    name,
  };
  return command;
}

/** İstekten UpdateUserCommand üretir. */
export function toUpdateCommand(req: AuthRequest): UpdateUserCommand {
  const { avatarUrl, name, roles } = req.body;
  const { id } = req.params;
  const command: UpdateUserCommand = {
    id,
    avatarUrl,
    name,
    roles,
  };

  return command;
}
