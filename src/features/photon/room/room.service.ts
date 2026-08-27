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
  submitScoreCommandSchema,
  startGameCommandSchema,
  mineCommandSchema,
} from './room.schema';
import { ParticipantStatus, Prisma, RoomStatus } from '@prisma/client';
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';
import { buildWhere } from '../../../utils/filter-parser';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { RoomListView } from './room.types';
import {
  MINE_COOLDOWN_MS,
  ROOM_CURSOR_DEFAULTS,
  ROOM_SORT_CFG,
  TIER_BASE_REWARD_USD,
} from './room.config';
import { getUserItemById } from '../../user/item/user.item.service';
import { Decimal } from '@prisma/client/runtime/library';
import { depositFunds } from '../../memoryCore/memoryCore.service';
import { leaderboardQueue } from '../../leaderboard/leaderboard.queue';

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
      const existingRoom = await tx.room.findFirst({
        where: {
          hostId: data.hostId,
          status: { notIn: [RoomStatus.CANCELLED, RoomStatus.FINISHED] },
        },
      });
      if (existingRoom) {
        throw new HttpError(409, 'Host already has an active room.');
      }
      // Slug ARTIK PARAMETRE (bkz. `createRoomCommandSchema.gameSlug`).
      // ⚠ Bilinmeyen slug 404 verir ve bu KASITLI: sessizce varsayılan bir
      // oyuna düşmek, oyuncunun MineRift sandığı odayı FightArena'da açardı.
      const game = await tx.game.findUnique({
        where: { slug: data.gameSlug },
        select: { id: true },
      });
      if (!game) {
        throw new HttpError(404, `Game with slug: ${data.gameSlug} is not found`);
      }
      const room = await tx.room.create({
        data: {
          hostId: data.hostId,
          gameId: game.id,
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
    const room = await tx.room.findUnique({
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
        status: { in: [RoomStatus.ACTIVE, RoomStatus.RUNNING, RoomStatus.SCORED] },
      },
      select: {
        id: true,
        hostId: true,
        photonRoomId: true,
        status: true,
      },
    });
    if (!room) {
      throw new HttpError(404, 'Active, running or scored room not found.');
    }
    const participant = await tx.participant.findUnique({
      where: {
        photonRoomId_userId: { photonRoomId: room.photonRoomId, userId },
      },
      select: { id: true, status: true },
    });
    if (!participant) {
      throw new HttpError(404, 'Participant not found in this room.');
    }
    if (participant.status !== ParticipantStatus.ACTIVE) {
      return;
    }
    const isHostLeaving = room.hostId === userId;
    if (room.status === RoomStatus.ACTIVE) {
      await tx.participant.delete({
        where: { id: participant.id },
      });
      const remainingActiveCount = await tx.participant.count({
        where: {
          photonRoomId: room.photonRoomId,
          status: ParticipantStatus.ACTIVE,
        },
      });
      if (remainingActiveCount === 0) {
        await tx.room.update({
          where: { id: room.id },
          data: {
            status: RoomStatus.CANCELLED,
            cancelledAt: new Date(),
          },
        });

        return;
      }
      if (isHostLeaving) {
        const nextHost = await tx.participant.findFirst({
          where: {
            photonRoomId: room.photonRoomId,
            status: ParticipantStatus.ACTIVE,
          },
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
    }
    let newParticipantStatus: ParticipantStatus;
    if (room.status === RoomStatus.SCORED) {
      newParticipantStatus = ParticipantStatus.FINISHED;
    } else {
      newParticipantStatus = ParticipantStatus.LEFT;
    }
    const data: Prisma.ParticipantUpdateInput = {
      status: newParticipantStatus,
      updatedAt: new Date(),
    };
    if (newParticipantStatus === ParticipantStatus.LEFT) {
      data.leftAt = new Date();
    }
    if (newParticipantStatus === ParticipantStatus.FINISHED) {
      data.finishedAt = new Date();
    }
    await tx.participant.update({ where: { id: participant.id }, data });
    const remainingActiveCount = await tx.participant.count({
      where: {
        photonRoomId: room.photonRoomId,
        status: ParticipantStatus.ACTIVE,
      },
    });
    if (remainingActiveCount === 0) {
      const newRoomStatus =
        room.status === RoomStatus.SCORED ? RoomStatus.FINISHED : RoomStatus.CANCELLED;

      const timestampField = newRoomStatus === RoomStatus.FINISHED ? 'finishedAt' : 'cancelledAt';

      await tx.room.update({
        where: { id: room.id },
        data: {
          status: newRoomStatus,
          [timestampField]: new Date(),
        },
      });

      return;
    }
    if (isHostLeaving) {
      const nextHost = await tx.participant.findFirst({
        where: {
          photonRoomId: room.photonRoomId,
          status: ParticipantStatus.ACTIVE,
        },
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

    const room = await tx.room.findUnique({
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
    where: {
      photonRoomId,
      status: { not: RoomStatus.CANCELLED },
    },
    select: {
      ...getRoomSelect,
      _count: { select: { players: true } },
      status: true,
      players: true,
    },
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
    players: room.players,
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
        categoryId: item.categoryId!,
        gameId: item.gameId!,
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
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('photon.rooms.list.start', { query, cursor, limit, sort, search });

    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [],
    });

    const where: Prisma.RoomWhereInput = {
      ...baseWhere,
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
        status: room.status,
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

    const room = await tx.room.findUnique({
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
    const { photonRoomId, userId, score, players } = validate(submitScoreCommandSchema, cmd);

    const room = await tx.room.findUnique({
      where: { photonRoomId, status: RoomStatus.RUNNING },
      select: { id: true, hostId: true, status: true, photonRoomId: true },
    });

    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }

    if (room.hostId !== userId || room.status !== RoomStatus.RUNNING) {
      throw new HttpError(403, 'Forbidden: Only the host can submit the score.');
    }

    const participants = await tx.participant.findMany({
      where: {
        photonRoomId: room.photonRoomId,
        status: ParticipantStatus.ACTIVE,
      },
      select: { id: true, userId: true },
    });

    const participantByUserId = new Map(participants.map(p => [p.userId, p]));

    const rankedPlayers = players
      .slice()
      .sort((a, b) => b.personalScore - a.personalScore) // yüksek skor önce
      .map((p, index) => ({
        ...p,
        rankInRoom: index + 1,
      }));

    await Promise.all(
      rankedPlayers.map(rp => {
        const participant = participantByUserId.get(rp.userId);
        if (!participant) return; // odada olmayan / ACTIVE olmayan biri ise skip

        return tx.participant.update({
          where: { id: participant.id },
          data: {
            personalScore: rp.personalScore,
            rankInRoom: rp.rankInRoom,
          },
        });
      }),
    );

    const scoredAt = new Date();

    const updatedRoom = await tx.room.update({
      where: { id: room.id },
      data: {
        scoredAt,
        status: RoomStatus.SCORED,
        score: score,
      },
      select: getRoomSelect,
    });

    const jobs = rankedPlayers
      .map(rp => {
        const participant = participantByUserId.get(rp.userId);
        if (!participant) return null;

        return {
          kind: 'MINERIFT' as const,
          userId: rp.userId,
          roomId: room.id,
          scoreMs: score,
          scoredAt: scoredAt.toISOString(),
          rankInRoom: rp.rankInRoom,
          personalScore: rp.personalScore,
        };
      })
      .filter((j): j is NonNullable<typeof j> => j !== null);

    await Promise.all(jobs.map(job => leaderboardQueue.add('entry', job)));

    return updatedRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

/**
 * Processes a mine request from a participant.
 *
 * Formula: `finalUSD = BASE_USD[tier] × activePlayerCount × usdMultiplier × dimensionMultiplier`
 *
 * - `usdMultiplier`: Client-driven multiplier from Speed Master CPS boost and combo.
 * - `dimension`: 1 = normal, 2 = Dimension 2 (×2.0 bonus).
 *
 * Combo tracking is fully client-side; backend only validates participation and distributes rewards.
 */
export const mine = async (cmd: unknown) => {
  try {
    const parsed = validate(mineCommandSchema, cmd);

    await prisma.$transaction(async tx => {
      const room = await tx.room.findFirst({
        where: {
          photonRoomId: parsed.photonRoomId,
          status: { in: [RoomStatus.RUNNING, RoomStatus.SCORED] },
          players: {
            some: {
              userId: parsed.userId,
              status: ParticipantStatus.ACTIVE,
            },
          },
        },
        select: {
          id: true,
          hostId: true,
          status: true,
          // 🔴 ÖDÜL ÇARPANLARI ODADAN. İstemci artık bunları göndermiyor.
          tier: true,
          dimension: true,
          players: {
            where: { status: ParticipantStatus.ACTIVE },
            select: { userId: true },
          },
        },
      });

      if (!room) {
        throw new HttpError(404, 'Room not found.');
      }

      const activePlayerCount = room.players.length;
      if (activePlayerCount === 0) {
        throw new HttpError(400, 'NO_ACTIVE_PLAYERS');
      }

      const participant = await tx.participant.findUnique({
        where: {
          photonRoomId_userId: {
            photonRoomId: parsed.photonRoomId,
            userId: parsed.userId,
          },
        },
        select: {
          id: true,
          status: true,
          lastMinedAt: true,
        },
      });

      if (!participant || participant.status !== ParticipantStatus.ACTIVE) {
        throw new HttpError(400, 'PLAYER_NOT_ACTIVE_IN_ROOM');
      }

      // 🔴 BEKLEME SÜRESİ — `lastMinedAt` şemada VARDI ve hiç okunmuyordu
      // (ölçüldü: 0 isabet). Alan tam bu iş için konmuş, hiç bağlanmamış:
      // `mine` istendiği kadar hızlı çağrılabiliyor ve HER çağrı TÜM
      // oyunculara para basıyordu.
      //
      // ⚠ Kontrol ATOMİK yazımla birlikte yapılır (aşağıdaki `updateMany`):
      // burada yalnız erken ve ANLAŞILIR bir hata veriliyor. Yarışı kesen
      // şey koşullu yazımdır ([[feedback_koruma_zamanlamaya_birakilmaz]]).
      const simdi = new Date();
      if (
        participant.lastMinedAt &&
        simdi.getTime() - participant.lastMinedAt.getTime() < MINE_COOLDOWN_MS
      ) {
        throw new HttpError(429, 'MINE_COOLDOWN', undefined, 'MINE_COOLDOWN');
      }

      // 🔴 ATOMİK SAHİPLENME: `lastMinedAt`i koşullu yaz. İki eşzamanlı
      // istek de yukarıdaki `if`i geçebilir; kapıyı tutan şey bu yazımdır.
      const esik = new Date(simdi.getTime() - MINE_COOLDOWN_MS);
      const sahiplen = await tx.participant.updateMany({
        where: {
          id: participant.id,
          OR: [{ lastMinedAt: null }, { lastMinedAt: { lte: esik } }],
        },
        data: { lastMinedAt: simdi, comboCount: { increment: 1 } },
      });
      if (sahiplen.count === 0) {
        throw new HttpError(429, 'MINE_COOLDOWN', undefined, 'MINE_COOLDOWN');
      }

      // 🔴 ÇARPANLAR ODADAN — istemci hiçbirini bildirmiyor.
      const odaTier = (room.tier as 'TIER_1' | 'TIER_2' | 'TIER_3') ?? 'TIER_1';
      const baseReward = TIER_BASE_REWARD_USD[odaTier] ?? TIER_BASE_REWARD_USD.TIER_1;
      const dimensionMultiplier = room.dimension === 2 ? new Decimal(2) : new Decimal(1);

      const rewardPerPlayer = baseReward.mul(activePlayerCount).mul(dimensionMultiplier);

      await Promise.all(
        room.players.map(player =>
          depositFunds(tx, {
            userId: player.userId,
            amount: rewardPerPlayer,
          }),
        ),
      );
    });

    logger.info('photon.rooms.mine.success', {
      photonRoomId: parsed.photonRoomId,
      userId: parsed.userId,
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};
