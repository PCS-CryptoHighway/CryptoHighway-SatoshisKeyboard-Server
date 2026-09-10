import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import { createFriendRequestCommandSchema } from './friend.schema';
import { getUserByUsername } from '../user/user.service';
import { isBlockedEitherWay } from '../chat/chat.service';
import { FriendRequestStatus, NotificationTopic } from '@prisma/client';
import logger from '../../core/config/logger';
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { FRIEND_CURSOR_DEFAULTS, FRIEND_SORT_CFG } from './friend.config';
import { buildOrderBy } from '../../utils/deployment-by';
import { buildWhere } from '../../utils/filter-parser';
import { ListItemRequest } from '../../core/types/schema';
import { Prisma } from '@prisma/client';
import { FriendListView } from './friend.type';
import { sendNotificationEvent } from '../notification/notification.queue';

export const createFriendRequest = async (cmd: unknown) => {
  try {
    const parsed = validate(createFriendRequestCommandSchema, cmd);
    const user = await getUserByUsername(parsed.username);
    if (!user) {
      throw new HttpError(404, 'User not found', undefined, 'FRIEND_USER_NOT_FOUND');
    }
    if (user.id === parsed.requesterId) {
      throw new HttpError(400, 'You cannot add yourself as a friend', undefined, 'FRIEND_SELF');
    }

    /**
     * 🔴 ENGELLEME — arkadaşlık isteği, engellemeyi DELEN bir kanal olamaz
     * (2026-08-28).
     *
     * Kural beş sosyal yüzeyde soruluyordu — hediye · takas · sohbet ·
     * clash · oda — ve `gift.service` ilkeyi kendi yorumunda yazmıştı:
     * *"hediye, engellemeyi delen bir kanal olamaz."* **Arkadaşlık isteği
     * TAM DA öyle bir kanaldır** (kullanıcı adı + bildirim taşır) ve
     * `friend` özelliğinin ALTI dosyasında engellemeye dair TEK bir satır
     * yoktu ([[feedback_muhur_kapsami_tiptir]]: kural bir yüzeyde çivili,
     * ikizinde değil).
     *
     * ⚠ İKİ YÖN DE SORULUR: A B'yi engellediyse B de A'ya istek atamaz —
     * aksi hâlde engelleyen kişi, engellediği kişiden bildirim alırdı.
     *
     * ⚠ Ve bu kapı `acceptFriendRequest`te DE var: aşağıdaki otomatik-kabul
     * dalı ve dışarıdan gelen kabul çağrısı buradan geçmez.
     */
    if (await isBlockedEitherWay(parsed.requesterId, user.id)) {
      throw new HttpError(403, 'Cannot send a friend request to this user', undefined, 'FRIEND_BLOCKED');
    }
    const requesterUser = await prisma.user.findUnique({
      where: { id: parsed.requesterId },
      select: { username: true, name: true },
    });
    if (!requesterUser) throw new HttpError(404, 'Requester not found', undefined, 'FRIEND_REQUESTER_NOT_FOUND');
    const existingFriendRequest = await prisma.friendRequest.findFirst({
      where: {
        requesterId: parsed.requesterId,
        addresseeId: user.id,
        status: FriendRequestStatus.PENDING,
      },
    });
    if (existingFriendRequest) {
      throw new HttpError(400, 'Friend request already exists', undefined, 'FRIEND_REQUEST_EXISTS');
    }
    const addresseeAlreadyHasFriendRequest = await prisma.friendRequest.findFirst({
      where: {
        requesterId: user.id,
        addresseeId: parsed.requesterId,
        status: FriendRequestStatus.PENDING,
      },
    });
    if (addresseeAlreadyHasFriendRequest) {
      return await acceptFriendRequest(addresseeAlreadyHasFriendRequest.id, parsed.requesterId);
    }
    const existing = await prisma.friendRequest.findUnique({
      where: {
        requesterId_addresseeId: {
          requesterId: parsed.requesterId,
          addresseeId: user.id,
        },
      },
    });

    if (existing && existing.status === FriendRequestStatus.PENDING) {
      throw new HttpError(400, 'Friend request already exists', undefined, 'FRIEND_REQUEST_EXISTS');
    }

    if (existing && existing.status === FriendRequestStatus.ACCEPTED) {
      throw new HttpError(400, 'You are already friends', undefined, 'FRIEND_ALREADY');
    }

    const friendRequest = await prisma.friendRequest.upsert({
      where: {
        requesterId_addresseeId: {
          requesterId: parsed.requesterId,
          addresseeId: user.id,
        },
      },
      update: {
        status: FriendRequestStatus.PENDING,
      },
      create: {
        requesterId: parsed.requesterId,
        addresseeId: user.id,
        status: FriendRequestStatus.PENDING,
      },
    });
    void sendNotificationEvent({
      userId: user.id,
      topic: NotificationTopic.SOCIAL,
      templateKey: 'friend_request_received',
      data: {
        username: requesterUser.username,
        path: 'friends',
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
      throw new HttpError(404, 'Friend request not found', undefined, 'FRIEND_REQUEST_NOT_FOUND');
    }
    return friendRequest;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FriendRequest');
  }
};

export const acceptFriendRequest = async (requestId: string, addresseeId: string) => {
  try {
    logger.info('friendRequest.accept.start', { requestId, addresseeId });
    const acceptingUser = await prisma.user.findUnique({
      where: { id: addresseeId },
      select: { username: true },
    });
    if (!acceptingUser) throw new HttpError(404, 'Accepting user not found', undefined, 'FRIEND_ACCEPTER_NOT_FOUND');
    const result = await prisma.$transaction(async tx => {
      const friendRequest = await getFriendRequest(requestId);
      if (friendRequest.addresseeId !== addresseeId) {
        throw new HttpError(403, 'You are not allowed to accept this friend request', undefined, 'FRIEND_NOT_RECIPIENT');
      }
      /**
       * 🔴 ENGELLEME KABUL ANINDA DA SORULUR — istek kapısı YETMEZ.
       * Engelleme, istek gönderildikten SONRA konmuş olabilir; o hâlde
       * bekleyen satır, engellemeyi delen bir arkadaşlığa dönüşürdü.
       * Ayrıca `createFriendRequest` bu fonksiyonu **otomatik kabul**
       * dalından da çağırıyor.
       */
      if (await isBlockedEitherWay(friendRequest.requesterId, addresseeId)) {
        throw new HttpError(403, 'Cannot accept this friend request', undefined, 'FRIEND_BLOCKED');
      }
      if (friendRequest.status !== FriendRequestStatus.PENDING) {
        throw new HttpError(409, 'Friend request is not pending', undefined, 'FRIEND_REQUEST_NOT_PENDING');
      }
      const updated = await tx.friendRequest.update({
        where: { id: requestId },
        data: {
          status: FriendRequestStatus.ACCEPTED,
          actedAt: new Date(),
          actedId: addresseeId,
        },
      });

      await tx.friend.create({
        data: { ownerId: friendRequest.requesterId, friendId: friendRequest.addresseeId },
      });
      await tx.friend.create({
        data: { ownerId: friendRequest.addresseeId, friendId: friendRequest.requesterId },
      });
      return updated;
    });
    logger.info('friendRequest.accept.success', { requestId, result });
    void sendNotificationEvent({
      userId: result.requesterId,
      topic: NotificationTopic.SOCIAL,
      templateKey: 'friend_request_accepted',
      data: {
        username: acceptingUser.username,
      },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FriendRequest');
  }
};

export const rejectFriendRequest = async (requestId: string, addresseeId: string) => {
  try {
    logger.debug('friendRequest.reject.start', { requestId });
    const result = await prisma.$transaction(async tx => {
      const friendRequest = await getFriendRequest(requestId);
      if (friendRequest.addresseeId !== addresseeId) {
        throw new HttpError(403, 'You are not allowed to reject this friend request', undefined, 'FRIEND_NOT_RECIPIENT');
      }
      if (friendRequest.status !== FriendRequestStatus.PENDING) {
        throw new HttpError(409, 'Friend request is not pending', undefined, 'FRIEND_REQUEST_NOT_PENDING');
      }
      const updated = await tx.friendRequest.update({
        where: { id: requestId },
        data: { status: FriendRequestStatus.REJECTED, actedAt: new Date(), actedId: addresseeId },
      });
      return updated;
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
      prismaFindMany: args =>
        prisma.friend.findMany({
          ...(args as Prisma.FriendFindManyArgs),
          include: { friend: true },
        }),
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      sortCfg: FRIEND_SORT_CFG,
      cursorDefaults: FRIEND_CURSOR_DEFAULTS,
      mapRow: row => ({
        id: row.friend.id,
        username: row.friend.username,
        name: row.friend.name,
        avatarUrl: row.friend.avatarUrl,
        // FIX (audit MEDIUM): keyset cursor Friend.createdAt (arkadaşlık tarihi) ile sıralıyor;
        // response row.friend.createdAt (arkadaşın HESAP tarihi) döndürüyordu → cursor uyumsuz,
        // pagination kırılıyordu. Sıralama alanıyla aynı: row.createdAt.
        createdAt: row.createdAt.toISOString(),
      }),
    });
    logger.info('friend.list.success', { ownerId, result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Friend');
  }
};

export const listFriendRequests = async (addresseeId: string, req: ListItemRequest) => {
  try {
    logger.debug('friendRequests.list.start', { addresseeId, req });
    const { search, query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['username'],
    });
    const where = {
      ...baseWhere,
      addresseeId,
    };
    const orderByRaw = buildOrderBy(sort, FRIEND_SORT_CFG, FRIEND_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.FriendRequestWhereInput,
      Prisma.FriendRequestGetPayload<{ include: { requester: true } }>,
      FriendListView & { status: FriendRequestStatus }
    >({
      prismaFindMany: args =>
        prisma.friendRequest.findMany({
          ...(args as Prisma.FriendRequestFindManyArgs),
          include: { requester: true },
        }),
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      sortCfg: FRIEND_SORT_CFG,
      cursorDefaults: FRIEND_CURSOR_DEFAULTS,
      mapRow: row => ({
        id: row.id,
        username: row.requester.username,
        name: row.requester.name,
        avatarUrl: row.requester.avatarUrl,
        createdAt: row.requester.createdAt.toISOString(),
        status: row.status,
      }),
    });
    logger.info('friend.list.success', { addresseeId, result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Friend');
  }
};
