import prisma, { Tx } from '../../../../core/config/db';
import { HttpError } from '../../../../core/types/error';
import { validate } from '../../../../utils/validate';
import { prismaProblems } from '../../../../utils/problems';
import {
  createRoomCommandSchema,
  joinRoomCommandSchema,
  leaveRoomCommandSchema,
  cancelRoomCommandSchema,
  changeHostCommandSchema,
  submitScoreCommandSchema,
  startGameCommandSchema,
  mineCommandSchema,
} from './room.schema';
import { GameCurrency, Prisma, RoomStatus } from '@prisma/client';
import { ListItemRequest } from '../../../../core/types/schema';
import logger from '../../../../core/config/logger';
import { buildWhere } from '../../../../utils/filter-parser';
import { buildOrderBy } from '../../../../utils/order-by';
import { listWithCursorKeyset } from '../../../../utils/cursor-helper';
import { RoomListView } from './room.types';
import { ROOM_CURSOR_DEFAULTS, ROOM_SORT_CFG } from './room.config';
import { ensurePermission } from '../../../../core/services/permission.service';
import { getUserItemById } from '../../../user/item/user.item.service';
import { Decimal } from '@prisma/client/runtime/library';
import { depositFunds } from '../../../wallet/wallet.service';

const getRoomSelect = {
  id: true,
  hostId: true,
  gameId: true,
  photonRoomId: true,
  maxPlayers: true,
};

export const createRoom = async (cmd: unknown) => {
  try {
    const data = validate(createRoomCommandSchema, cmd);
    const newRoom = await prisma.$transaction(async tx => {
      const existingRoom = await prisma.room.findFirst({
        where: { hostId: data.hostId, status: RoomStatus.ACTIVE },
      });
      if (existingRoom) {
        throw new HttpError(409, 'Host already has an active room.');
      }
      const room = await tx.room.create({
        data: {
          hostId: data.hostId,
          gameId: data.gameId,
          photonRoomId: data.photonRoomId,
        },
        select: getRoomSelect,
      });
      await joinRoom(
        {
          photonRoomId: room.photonRoomId,
          userId: data.hostId,
          items: data.items,
          actorNumber: data.actorNumber,
        },
        tx,
      );
      return room;
    });
    return newRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const joinRoom = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId, items, actorNumber } = validate(joinRoomCommandSchema, cmd);
    const room = await prisma.room.findUnique({
      where: { photonRoomId, status: RoomStatus.ACTIVE },
      select: {
        id: true,
        gameId: true,
        photonRoomId: true,
        maxPlayers: true,
        _count: { select: { players: true } },
      },
    });
    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }
    if (room._count.players >= room.maxPlayers) {
      throw new HttpError(400, 'Room is full.');
    }
    const userItems = await validateAndGetEquipmentItems(
      { userId, gameId: room.gameId, itemIds: items },
      tx,
    );
    const participant = await tx.participant.create({
      data: {
        photonRoomId: room.photonRoomId,
        userId,
        actorNumber,
        equipmentItems: {
          create: userItems.map(ui => ({
            userItem: { connect: { id: ui.userItemId } },
          })),
        },
      },
      include: {
        equipmentItems: {
          include: { userItem: { select: { id: true, itemId: true, quantity: true } } },
        },
      },
    });

    return participant;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Participant');
  }
};

export const leaveRoom = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(leaveRoomCommandSchema, cmd);
    const room = await tx.room.findFirst({
      where: {
        photonRoomId,
        status: { in: [RoomStatus.ACTIVE, RoomStatus.RUNNING] },
      },
      select: {
        id: true,
        hostId: true,
        photonRoomId: true,
        status: true,
        _count: { select: { players: true } },
      },
    });
    if (!room) {
      throw new HttpError(404, 'Active or running room not found.');
    }

    const isHostLeaving = room.hostId === userId;
    const remainingPlayersCount = room._count.players - 1;

    await tx.participant.delete({
      where: {
        photonRoomId_userId: { photonRoomId: room.photonRoomId, userId },
      },
    });

    if (remainingPlayersCount === 0) {
      const newStatus =
        room.status === RoomStatus.ACTIVE ? RoomStatus.CANCELLED : RoomStatus.FINISHED;
      const newTimestamp =
        newStatus === RoomStatus.CANCELLED
          ? { cancelledAt: new Date() }
          : { finishedAt: new Date() };

      await tx.room.update({
        where: { id: room.id },
        data: { status: newStatus, ...newTimestamp },
      });
      return;
    }

    if (isHostLeaving) {
      const nextHost = await tx.participant.findFirst({
        where: { photonRoomId: room.photonRoomId },
        orderBy: { actorNumber: 'asc' },
        select: { userId: true },
      });

      if (nextHost) {
        await tx.room.update({
          where: { id: room.id },
          data: { hostId: nextHost.userId },
        });
      }
    }
    return;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Participant');
  }
};

export const cancelRoom = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(cancelRoomCommandSchema, cmd);

    const room = await prisma.room.findUnique({
      where: { photonRoomId, status: RoomStatus.ACTIVE },
      select: { id: true, hostId: true },
    });
    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }

    if (room.hostId !== userId) {
      throw new HttpError(403, 'Forbidden: Only the host can cancel the room.');
    }
    await tx.room.update({
      where: { id: room.id },
      data: { status: RoomStatus.CANCELLED, cancelledAt: new Date() },
    });
    return;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const changeHost = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, newHostUserId } = validate(changeHostCommandSchema, cmd);

    const room = await tx.room.findFirst({
      where: {
        photonRoomId,
        status: { in: [RoomStatus.ACTIVE, RoomStatus.RUNNING] },
      },
      select: { id: true, hostId: true, photonRoomId: true },
    });

    if (!room) {
      throw new HttpError(404, 'Active or running room not found.');
    }

    if (room.hostId === newHostUserId) {
      throw new HttpError(400, 'New host is already the host.');
    }

    const newHostIsParticipant = await tx.participant.findUnique({
      where: { photonRoomId_userId: { photonRoomId: room.photonRoomId, userId: newHostUserId } },
      select: { userId: true },
    });

    if (!newHostIsParticipant) {
      throw new HttpError(404, 'New host is not a participant in this room.');
    }

    const updatedRoom = await tx.room.update({
      where: { id: room.id },
      data: {
        hostId: newHostIsParticipant.userId,
      },
      select: getRoomSelect,
    });

    return updatedRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const getRoomByPhotonId = async (photonRoomId: string, tx: Tx = prisma) => {
  const room = await tx.room.findFirst({
    where: { photonRoomId, status: { in: [RoomStatus.ACTIVE, RoomStatus.RUNNING] } },
    select: { ...getRoomSelect, _count: { select: { players: true } }, status: true },
  });
  if (!room) {
    throw new HttpError(404, 'Active room with this Photon ID not found.');
  }
  return {
    id: room.id,
    hostId: room.hostId,
    gameId: room.gameId,
    photonRoomId: room.photonRoomId,
    maxPlayers: room.maxPlayers,
    players: room._count.players,
    status: room.status,
  };
};

export const getRoomParticipantByPhotonRoomIdAndUserId = async (
  photonRoomId: string,
  userId: string,
  tx: Tx = prisma,
) => {
  try {
    const participant = await tx.participant.findUnique({
      where: { photonRoomId_userId: { photonRoomId, userId } },
      select: {
        id: true,
        photonRoomId: true,
        userId: true,
      },
    });
    if (!participant) {
      throw new HttpError(404, 'Participant not found.');
    }
    return participant;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Participant');
  }
};

type GetEquipmentItemsParams = {
  userId: string;
  gameId: string;
  itemIds: string[];
};

const validateAndGetEquipmentItems = async (
  { userId, gameId, itemIds }: GetEquipmentItemsParams,
  tx: Tx = prisma,
) => {
  if (!itemIds || itemIds.length === 0) return [];

  const userItems = await Promise.all(
    itemIds.map(async itemId => {
      const item = await getUserItemById(tx, itemId);
      return {
        userItemId: item.id,
        categoryId: item.categoryId,
        gameId: item.gameId,
        userId: item.userId,
        availableQuantity: item.availableQuantity,
      };
    }),
  );

  for (const ui of userItems) {
    if (ui.userId !== userId) {
      throw new HttpError(400, 'One or more items do not belong to the user.');
    }
    if (ui.gameId !== gameId) {
      throw new HttpError(400, 'One or more items do not belong to the game.');
    }
    if (ui.availableQuantity <= 0) {
      throw new HttpError(400, 'One or more items have no available quantity.');
    }
  }

  const catSet = new Set<string>();
  for (const ui of userItems) {
    const cat = ui.categoryId;
    if (catSet.has(cat)) {
      throw new HttpError(400, 'Multiple items from the same category are not allowed.');
    }
    catSet.add(cat);
  }

  return userItems;
};

export async function listRoom(req: ListItemRequest) {
  try {
    ensurePermission('room/QUERY');
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('photon.rooms.list.start', { query, cursor, limit, sort, search });

    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [],
    });

    const where: Prisma.RoomWhereInput = {
      ...baseWhere,
      status: RoomStatus.ACTIVE,
    };

    const orderByRaw = buildOrderBy(sort, ROOM_SORT_CFG, ROOM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const page = await listWithCursorKeyset<
      Prisma.RoomWhereInput,
      Prisma.RoomGetPayload<{
        include: { host: true; players: { include: { equipmentItems: true } } };
      }>,
      RoomListView
    >({
      prismaFindMany: args =>
        prisma.room.findMany({
          ...(args as Prisma.RoomFindManyArgs),
          include: { host: true, players: { include: { equipmentItems: true } } },
        }),
      sortCfg: ROOM_SORT_CFG,
      cursorDefaults: ROOM_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: room => ({
        id: room.id,
        hostId: room.hostId,
        gameId: room.gameId,
        photonRoomId: room.photonRoomId,
        maxPlayers: room.maxPlayers,
        players: room.players,
        createdAt: room.createdAt,
      }),
    });

    logger.info('photon.rooms.list.success.cursor', { count: page.data.length });
    return page;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
}

export const startGame = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(startGameCommandSchema, cmd);

    const room = await prisma.room.findUnique({
      where: { photonRoomId, status: RoomStatus.ACTIVE },
      select: { id: true, hostId: true, status: true },
    });

    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }

    if (room.hostId !== userId || room.status !== RoomStatus.ACTIVE) {
      throw new HttpError(403, 'Forbidden: Only the host can start the game.');
    }

    const updatedRoom = await tx.room.update({
      where: { id: room.id },
      data: {
        status: RoomStatus.RUNNING,
        runningAt: new Date(),
      },
      select: getRoomSelect,
    });

    return updatedRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const submitScore = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId, score } = validate(submitScoreCommandSchema, cmd);

    const room = await prisma.room.findUnique({
      where: { photonRoomId, status: RoomStatus.RUNNING },
      select: { id: true, hostId: true, status: true },
    });

    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }

    if (room.hostId !== userId || room.status !== RoomStatus.RUNNING) {
      throw new HttpError(403, 'Forbidden: Only the host can submit the score.');
    }

    const updatedRoom = await tx.room.update({
      where: { id: room.id },
      data: {
        status: RoomStatus.FINISHED,
        finishedAt: new Date(),
        score: score,
      },
      select: getRoomSelect,
    });

    return updatedRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const mine = async (cmd: unknown) => {
  try {
    const parsed = validate(mineCommandSchema, cmd);
    await prisma.$transaction(async tx => {
      const room = await tx.room.findFirst({
        where: {
          photonRoomId: parsed.photonRoomId,
          status: RoomStatus.RUNNING,
          players: { some: { userId: parsed.userId } },
        },
        select: {
          id: true,
          hostId: true,
          status: true,
          players: { select: { userId: true } },
          _count: { select: { players: true } },
        },
      });
      if (!room) {
        throw new HttpError(404, 'Room not found.');
      }
      const reward = new Decimal(room._count.players).mul(parsed.mined);
      const depositPromises = room.players.map(player =>
        depositFunds(tx, {
          userId: player.userId,
          currency: GameCurrency.USD,
          amount: reward,
        }),
      );
      await Promise.all(depositPromises);
    });
    logger.info('photon.rooms.mine.success', { photonRoomId: parsed.photonRoomId });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};
