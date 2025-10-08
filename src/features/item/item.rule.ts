// src/modules/item/useritem.remove.rule.ts
import { UserItem } from '@prisma/client';

export type UserItemRemoveCtx = {
  userItemId: string;
  userItem: Pick<UserItem, 'id'>; // preloaded
};
