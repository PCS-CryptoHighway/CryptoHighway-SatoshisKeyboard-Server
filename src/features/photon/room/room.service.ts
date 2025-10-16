import prisma, { Tx } from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import { prismaProblems } from '../../../utils/problems';
import {
  createRoomCommandSchema,
  joinRoomCommandSchema,
  leaveRoomCommandSchema,
  cancelRoomCommandSchema,
  changeHostCommandSchema,
} from './room.schema';
import { RoomStatus } from '@prisma/client';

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
      const existingRoom = await getRoomByHostId(data.hostId, tx);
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
        { photonRoomId: room.photonRoomId, userId: data.hostId, items: data.items },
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
    const { photonRoomId, userId, items } = validate(joinRoomCommandSchema, cmd);
    const room = await getRoomByPhotonId(photonRoomId, tx);
    if (room.players >= room.maxPlayers) {
      throw new HttpError(400, 'Room is full.');
    }
    const equipmentItems = await validateAndGetEquipmentItems(userId, items, tx);
    const participant = await tx.participant.create({
      data: {
        roomId: room.id,
        userId,
        equipmentItems: { connect: equipmentItems.map(item => ({ id: item.id })) },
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
    const room = await getRoomByPhotonId(photonRoomId, tx);
    if (room.hostId === userId) {
      if (room.players > 1) {
        await tx.participant.delete({
          where: {
            roomId_userId: { roomId: room.id, userId },
          },
        });
        return;
      } else {
        await cancelRoom({ photonRoomId, userId }, tx);
        return;
      }
    } else {
      await tx.participant.delete({
        where: {
          roomId_userId: { roomId: room.id, userId },
        },
      });
      return;
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Participant');
  }
};

export const cancelRoom = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(cancelRoomCommandSchema, cmd);

    const room = await getRoomByPhotonId(photonRoomId, tx);

    if (room.hostId !== userId) {
      throw new HttpError(403, 'Forbidden: Only the host can cancel the room.');
    }
    await tx.room.update({
      where: { id: room.id },
      data: {
        status: RoomStatus.CANCELLED,
        cancelledAt: new Date(),
      },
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
    const room = await getRoomByPhotonId(photonRoomId, tx);
    const newHostIsParticipant = await getRoomParticipantByRoomIdAndUserId(
      room.id,
      newHostUserId,
      tx,
    );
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
    where: { photonRoomId, status: RoomStatus.ACTIVE },
    select: { ...getRoomSelect, _count: { select: { players: true } } },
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
  };
};

export const getRoomByHostId = async (hostId: string, tx: Tx = prisma) => {
  const room = await tx.room.findFirst({
    where: { hostId, status: RoomStatus.ACTIVE },
    select: { ...getRoomSelect, _count: { select: { players: true } } },
  });
  if (!room) {
    return null;
  }
  return {
    id: room.id,
    hostId: room.hostId,
    gameId: room.gameId,
    photonRoomId: room.photonRoomId,
    maxPlayers: room.maxPlayers,
    players: room._count.players,
  };
};

export const getRoomParticipantByRoomIdAndUserId = async (
  roomId: string,
  userId: string,
  tx: Tx = prisma,
) => {
  try {
    const participant = await tx.participant.findUnique({
      where: { roomId_userId: { roomId, userId } },
      select: {
        id: true,
        roomId: true,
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

const validateAndGetEquipmentItems = async (userId: string, itemIds: string[], tx: Tx = prisma) => {
  if (!itemIds || itemIds.length === 0) {
    return [];
  }

  const equipmentItems = await tx.userItem.findMany({
    where: {
      id: { in: itemIds },
      userId: userId,
    },
    select: { id: true },
  });

  if (equipmentItems.length !== itemIds.length) {
    throw new HttpError(400, 'One or more items are invalid or do not belong to the user.');
  }

  return equipmentItems;
};
