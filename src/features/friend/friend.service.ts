import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import { addFriendRequestCommandSchema } from './friend.schema';
import { getUserByUsername } from '../user/user.service';
import { FriendRequestStatus } from '@prisma/client';
import logger from '../../core/config/logger';
import { ensurePermission } from '../../core/services/permission.service';
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { FRIEND_CURSOR_DEFAULTS, FRIEND_SORT_CFG } from './friend.config';
import { buildOrderBy } from '../../utils/order-by';
import { buildWhere } from '../../utils/filter-parser';
import { ListItemRequest } from '../../core/types/schema';
import { Prisma } from '@prisma/client';

export const addFriendRequest = async (cmd: unknown) => {
  try {
    const parsed = validate(addFriendRequestCommandSchema, cmd);
    const user = await getUserByUsername(parsed.username);
    if (!user) {
      throw new HttpError(404, 'User not found');
    }
    if (user.id === parsed.requesterId) {
      throw new HttpError(400, 'You cannot add yourself as a friend');
    }
    const existingFriendRequest = await prisma.friendRequest.findFirst({
      where: {
        requesterId: parsed.requesterId,
        addresseeId: user.id,
        status: FriendRequestStatus.PENDING,
      },
    });
    if (existingFriendRequest) {
      throw new HttpError(400, 'Friend request already exists');
    }
    const friendRequest = await prisma.friendRequest.create({
      data: {
        requesterId: parsed.requesterId,
        addresseeId: user.id,
        status: FriendRequestStatus.PENDING,
      },
    });
    return friendRequest;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Friend');
  }
};

export const getFriendRequest = async (requestId: string) => {
  try {
    const friendRequest = await prisma.friendRequest.findUnique({
      where: { id: requestId },
    });
    if (!friendRequest) {
      throw new HttpError(404, 'Friend request not found');
    }
    return friendRequest;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FriendRequest');
  }
};

export const acceptFriendRequest = async (requestId: string) => {
  try {
    logger.info('friendRequest.accept.start', { requestId });
    const result = await prisma.$transaction(async tx => {
      const friendRequest = await tx.friendRequest.update({
        where: { id: requestId },
        data: { status: FriendRequestStatus.ACCEPTED },
      });
      ensurePermission('friend/OWN_ACCEPT', {
        allowRoles: ['USER'],
        ownerId: friendRequest.addresseeId,
      });
      await tx.friend.create({
        data: { ownerId: friendRequest.requesterId, friendId: friendRequest.addresseeId },
      });
      await tx.friend.create({
        data: { ownerId: friendRequest.addresseeId, friendId: friendRequest.requesterId },
      });
      return friendRequest;
    });
    logger.info('friendRequest.accept.success', { requestId, result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FriendRequest');
  }
};

export const rejectFriendRequest = async (requestId: string) => {
  try {
    logger.debug('friendRequest.reject.start', { requestId });
    const result = await prisma.$transaction(async tx => {
      const friendRequest = await tx.friendRequest.update({
        where: { id: requestId },
        data: { status: FriendRequestStatus.REJECTED },
      });
      ensurePermission('friend/OWN_REJECT', {
        allowRoles: ['USER'],
        ownerId: friendRequest.addresseeId,
      });
      return friendRequest;
    });
    logger.info('friendRequest.reject.success', { requestId, result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FriendRequest');
  }
};

export const listFriends = async (ownerId: string, req: ListItemRequest) => {
  try {
    logger.debug('friend.list.start', { ownerId, req });
    const { search, query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['username'],
    });
    const where = {
      ...baseWhere,
      ownerId,
    };
    const orderByRaw = buildOrderBy(sort, FRIEND_SORT_CFG, FRIEND_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.FriendWhereInput,
      Prisma.FriendGetPayload<{ include: { friend: true } }>,
      FriendListView
    >({
      prismaFindMany: prisma.friend.findMany,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      sortCfg: FRIEND_SORT_CFG,
      cursorDefaults: FRIEND_CURSOR_DEFAULTS,
    });
    logger.info('friend.list.success', { ownerId, result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Friend');
  }
};
