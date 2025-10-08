// src/modules/item/useritem.remove.rule.ts
import { UserItem, UserItemStatus } from '@prisma/client';
import { BusinessRule, rulesService } from '../../core/services/rules.service';
import { HttpError } from '../../core/types/error';

export type UserItemRemoveCtx = {
  userItemId: string;
  userItem: Pick<UserItem, 'id'>; // preloaded
};
