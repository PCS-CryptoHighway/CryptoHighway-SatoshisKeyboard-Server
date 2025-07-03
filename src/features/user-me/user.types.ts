import { z } from 'zod';
import { CreateUserCommandSchema, createUserSchema } from './user.schema';

export type CreateUserRequest = z.infer<typeof createUserSchema>['body'];

export type CreateUserCommand = z.infer<typeof CreateUserCommandSchema>;

export enum Provider {
  GOOGLE = 'GOOGLE',
  FACEBOOK = 'FACEBOOK',
  EMAIL = 'EMAIL',
}

export enum Platform {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
}
