import { z } from 'zod';
import {
  createUserCommandSchema,
  createUserSchema,
  updateUserCommandSchema,
  updateUserSchema,
} from './user-me.schema';

export type CreateUserRequest = z.infer<typeof createUserSchema>['body'];

export type CreateUserCommand = z.infer<typeof createUserCommandSchema>;

export type UpdateUserRequest = z.infer<typeof updateUserSchema>;

export type UpdateUserCommand = z.infer<typeof updateUserCommandSchema>;

export enum Provider {
  GOOGLE = 'GOOGLE',
  FACEBOOK = 'FACEBOOK',
  EMAIL = 'EMAIL',
}

export enum Platform {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
}
