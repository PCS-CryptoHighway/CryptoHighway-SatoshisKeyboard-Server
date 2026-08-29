import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import {
  createFightArenaCommandSchema,
  joinFightArenaCommandSchema,
  readyToStartParticipantCommandSchema,
  runFightArenaCommandSchema,
  completeFightArenaCommandSchema,
  quitFightArenaCommandSchema,
  cancelFightArenaCommandSchema,
} from './fight-arena.schema';
import { prismaProblems } from '../../../utils/problems';
import prisma from '../../../core/config/db';
import { FightArenaParticipantStatus, FightArenaStatus, MemoryCoreTransactionType } from '@prisma/client';
import { FIGHT_ARENA_USD_REWARD } from './fight-arena.config';
import { depositFunds } from '../../memoryCore/memoryCore.service';
import { ListItemRequest } from '../../../core/types/schema';
import { buildWhere } from '../../../utils/filter-parser';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { FIGHT_ARENA_SORT_CFG, FIGHT_ARENA_CURSOR_DEFAULTS } from './fight-arena.config';
import { Prisma } from '@prisma/client';
import { getGameBySlug } from '../../game/game.service';
import { leaderboardQueue } from '../../leaderboard/leaderboard.queue';

export const createFightArena = async (cmd: unknown) => {
  try {
    const data = validate(createFightArenaCommandSchema, cmd);
    const newFightArena = await prisma.$transaction(async tx => {
      const existingArena = await tx.fightArena.findFirst({
        where: {
          hostId: data.hostId,
          status: {
            notIn: [FightArenaStatus.CANCELLED, FightArenaStatus.COMPLETED],
          },
        },
      });

      if (existingArena) {
        throw new HttpError(409, 'Host already has an active fight arena.');
      }

      const game = await getGameBySlug('fightarena');
      const fightArena = await tx.fightArena.create({
        data: {
          symbol: data.symbol,
          hostId: data.hostId,
          gameId: game.id,
        },
      });
      const created = await tx.fightArenaParticipant.create({
        data: {
          fightArenaId: fightArena.id,
          userId: data.hostId,
          actorNumber: data.actorNumber,
        },
      });

      return { ...fightArena, participants: [created] };
    });
    return newFightArena;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};

export const joinFightArena = async (cmd: unknown) => {
  try {
    const { actorNumber, userId, fightArenaId } = validate(joinFightArenaCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const fightArena = await tx.fightArena.findUnique({
        where: { id: fightArenaId, status: FightArenaStatus.ACTIVE },
        include: { _count: { select: { participants: true } } },
      });
      if (!fightArena) throw new HttpError(404, 'Fight arena not found.');
      if (fightArena._count.participants >= fightArena.slotCount)
        throw new HttpError(400, 'Fight arena is full.');

      const updated = await tx.fightArenaParticipant.create({
        data: { fightArenaId, userId, actorNumber },
      });

      return updated;
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArenaParticipant');
  }
};

export const quitFightArena = async (cmd: unknown) => {
  try {
    const { userId, fightArenaId } = validate(quitFightArenaCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const fightArena = await tx.fightArena.findUnique({
        where: {
          id: fightArenaId,
          status: { in: [FightArenaStatus.ACTIVE, FightArenaStatus.RUNNING] },
        },
        include: { participants: true },
      });
      if (!fightArena) throw new HttpError(404, 'Fight arena not found.');

      if (fightArena.status === FightArenaStatus.ACTIVE) {
        await tx.fightArenaParticipant.delete({
          where: { fightArenaId_userId: { fightArenaId, userId } },
        });

        const remaining = fightArena.participants.filter(p => p.userId !== userId);
        if (remaining.length === 0) {
          await tx.fightArena.update({
            where: { id: fightArenaId },
            data: { status: FightArenaStatus.CANCELLED, cancelledAt: new Date() },
          });
        } else if (fightArena.hostId === userId) {
          const newHost = remaining.reduce((min, p) => (p.actorNumber < min.actorNumber ? p : min));
          await tx.fightArena.update({
            where: { id: fightArenaId },
            data: { hostId: newHost.userId },
          });
        }
      } else if (fightArena.status === FightArenaStatus.RUNNING) {
        const participant = fightArena.participants.find(p => p.userId === userId);
        if (!participant) {
          throw new HttpError(404, 'Participant not found in this fight arena.');
        }

        const updated = await tx.fightArenaParticipant.update({
          where: { fightArenaId_userId: { fightArenaId, userId } },
          data: { status: FightArenaParticipantStatus.QUIT },
        });

        const remainingNonQuit = await tx.fightArenaParticipant.findMany({
          where: {
            fightArenaId,
            status: { not: FightArenaParticipantStatus.QUIT },
          },
        });

        if (remainingNonQuit.length === 0) {
          await tx.fightArena.update({
            where: { id: fightArenaId },
            data: { status: FightArenaStatus.CANCELLED, cancelledAt: new Date() },
          });
        } else if (fightArena.hostId === userId) {
          const newHost = remainingNonQuit.reduce((min, p) =>
            p.actorNumber < min.actorNumber ? p : min,
          );
          await tx.fightArena.update({
            where: { id: fightArenaId },
            data: { hostId: newHost.userId },
          });
        }

        return updated;
      } else {
        throw new HttpError(400, 'Fight arena is not active or running.');
      }
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};

export const readyToStartParticipant = async (cmd: unknown) => {
  try {
    const { userId, fightArenaId } = validate(readyToStartParticipantCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const fightArena = await tx.fightArena.findUnique({
        where: { id: fightArenaId, status: FightArenaStatus.ACTIVE },
      });
      if (!fightArena) {
        throw new HttpError(404, 'Fight arena not found.');
      }

      const updated = await tx.fightArenaParticipant.update({
        where: { fightArenaId_userId: { fightArenaId, userId } },
        data: { status: FightArenaParticipantStatus.READY },
      });

      return updated;
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};

export const runFightArena = async (cmd: unknown) => {
  try {
    const { fightArenaId, userId } = validate(runFightArenaCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const fightArena = await tx.fightArena.findUnique({
        where: { id: fightArenaId, status: FightArenaStatus.ACTIVE },
        include: { participants: { where: { status: FightArenaParticipantStatus.READY } } },
      });
      if (!fightArena) throw new HttpError(404, 'Fight arena not found.');
      if (fightArena.hostId !== userId)
        throw new HttpError(403, 'Forbidden: Only the host can start the fight arena.');
      if (fightArena.participants.length !== fightArena.slotCount) {
        throw new HttpError(400, 'Not enough participants to start the fight arena.');
      }
      await tx.fightArena.update({
        where: { id: fightArenaId },
        data: { status: FightArenaStatus.RUNNING, startedAt: new Date() },
      });
      return fightArena;
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};

export const completeFightArena = async (cmd: unknown) => {
  try {
    const { fightArenaId, winnerId, hostId } = validate(completeFightArenaCommandSchema, cmd);
    const { arena, participants } = await prisma.$transaction(async tx => {
      const fightArena = await tx.fightArena.findUnique({
        where: { id: fightArenaId, status: FightArenaStatus.RUNNING },
      });
      if (!fightArena) throw new HttpError(404, 'Fight arena not found.');
      if (fightArena.hostId !== hostId)
        throw new HttpError(403, 'Forbidden: Only the host can complete the fight arena.');
      await tx.fightArenaParticipant.updateMany({
        where: {
          fightArenaId,
          status: { in: [FightArenaParticipantStatus.READY, FightArenaParticipantStatus.QUIT] },
        },
        data: { status: FightArenaParticipantStatus.ELIMINATED },
      });
      await tx.fightArenaParticipant.update({
        where: { fightArenaId_userId: { fightArenaId, userId: winnerId } },
        data: { status: FightArenaParticipantStatus.WINNER },
      });
      const updatedArena = await tx.fightArena.update({
        where: { id: fightArenaId },
        data: { status: FightArenaStatus.COMPLETED, winnerId, completedAt: new Date() },
      });
      await depositFunds(
        tx,
        {
          userId: winnerId,
          amount: FIGHT_ARENA_USD_REWARD,
        },
        {
          type: MemoryCoreTransactionType.REWARD,
          referenceType: 'FIGHT_ARENA_WIN',
          referenceId: fightArenaId,
          description: 'Fight arena completed — winner reward',
        },
      );
      const participants = await tx.fightArenaParticipant.findMany({
        where: {
          fightArenaId,
          status: {
            in: [FightArenaParticipantStatus.WINNER, FightArenaParticipantStatus.ELIMINATED],
          },
        },
        select: {
          userId: true,
          status: true,
        },
      });

      return { arena: updatedArena, participants };
    });
    await Promise.all(
      participants.map(p =>
        leaderboardQueue.add('entry', {
          kind: 'FIGHT_ARENA',
          userId: p.userId,
          arenaId: arena.id,
          finishedAt: arena.completedAt!.toISOString(),
          didWin: p.status === FightArenaParticipantStatus.WINNER,
        }),
      ),
    );
    return arena;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};

export const listFightArenas = async (req: ListItemRequest) => {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    const baseWhere = buildWhere({
      search,
      query,
      searchFields: ['symbol'],
    });
    const where = {
      ...baseWhere,
    };
    const orderByRaw = buildOrderBy(sort, FIGHT_ARENA_SORT_CFG, FIGHT_ARENA_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: args =>
        prisma.fightArena.findMany({ ...(args as Prisma.FightArenaFindManyArgs) }),
      where,
      orderByRaw,
      cursor,
      limit: take,
      sortCfg: FIGHT_ARENA_SORT_CFG,
      cursorDefaults: FIGHT_ARENA_CURSOR_DEFAULTS,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};

export const getFightArena = async (id: string) => {
  try {
    const fightArena = await prisma.fightArena.findUnique({
      where: { id },
      include: { participants: true },
    });
    if (!fightArena) throw new HttpError(404, 'Fight arena not found.');
    return fightArena;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};

export const cancelFightArena = async (cmd: unknown) => {
  try {
    const { fightArenaId, hostId } = validate(cancelFightArenaCommandSchema, cmd);
    const result = await prisma.$transaction(async tx => {
      const fightArena = await tx.fightArena.findUnique({
        where: {
          id: fightArenaId,
          status: FightArenaStatus.ACTIVE,
        },
      });
      if (!fightArena) throw new HttpError(404, 'Fight arena not found.');
      if (fightArena.hostId !== hostId)
        throw new HttpError(403, 'Forbidden: Only the host can cancel the fight arena.');
      await tx.fightArena.update({
        where: { id: fightArenaId },
        data: { status: FightArenaStatus.CANCELLED, cancelledAt: new Date() },
      });
      return fightArena;
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'FightArena');
  }
};
