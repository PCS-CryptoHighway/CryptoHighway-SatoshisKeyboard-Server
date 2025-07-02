import { z } from 'zod';
import { createUserSchema } from './user.schema';

export type CreateUserRequest = z.infer<typeof createUserSchema>['body'];

export type CreateUserCommand = {
  id: string;
  email: string;
  provider: Provider;
  platform: Platform;
};

export enum Provider {
  GOOGLE = 'GOOGLE',
  FACEBOOK = 'FACEBOOK',
  EMAIL = 'EMAIL',
}

export enum Platform {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
}
