import { z } from 'zod';
import {
  createUserCommandSchema,
  createUserSchema,
  updateUserCommandSchema,
  updateUserSchema,
} from './user.schema';
import { exitOnError } from 'winston';
import { UserItemStatus } from '@prisma/client';

export type CreateUserRequest = z.infer<typeof createUserSchema>['body'];

export type CreateUserCommand = z.infer<typeof createUserCommandSchema>;

export type UpdateUserRequest = z.infer<typeof updateUserSchema>;

export type UpdateUserCommand = z.infer<typeof updateUserCommandSchema>;

export enum Platform {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
  WEB = 'WEB',
}

export type UserItemView = {
  id: string;
  userId: string;
  name: string;
  description: string;
  imageUrl: string;
  game: string;
  category: string;
  status: UserItemStatus;
  createdAt: Date;
};
