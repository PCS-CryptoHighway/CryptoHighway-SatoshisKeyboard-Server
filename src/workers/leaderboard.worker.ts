import { Position, PositionMode } from '@prisma/client';
import { Details } from '../features/leaderboard/score/leaderboard.score.schema';
import { PubSubEvent } from '../core/config/redis';
import { Decimal } from '@prisma/client/runtime/library';

export interface PositionPayload {
  id: string;
  userId: string;
  mode: PositionMode;
  marginUsd: string;
  pnlUsd: string;
  closedAt: string;
}

export interface GamePayload {
  userId: string;
  gameId: string;
  finishedAt: string;
  score?: number;
  didWin?: boolean;
}

export type LeaderboardWorkerDeps = {
  logger: any;
  subscriber: any;
  applyLeaderboardScore: (data: unknown) => Promise<void>;
};

export class LeaderboardWorker {
  private logger;
  private sub;
  private applyLeaderboardScore;
  private started = false;

  private unsubHandlers = new Map<string, () => Promise<void>>();
  private processingUsers = new Set<string>();

  private readonly POS_CHANNEL = 'positions:change';
  private readonly GAME_CHANNEL = 'games:finish';

  constructor(deps: LeaderboardWorkerDeps) {
    this.logger = deps.logger;
    this.sub = deps.subscriber;
    this.applyLeaderboardScore = deps.applyLeaderboardScore;
  }

  public async start() {
    if (this.started) return;
    this.started = true;
    this.logger.info('[LeaderboardWorker] starting...');

    await this.subscribeToChannel(this.POS_CHANNEL, this.handlePositionClosed);
    await this.subscribeToChannel(this.GAME_CHANNEL, this.handleGameFinish);

    process.once('SIGINT', () => this.stop());
    process.once('SIGTERM', () => this.stop());
  }

  public async stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[LeaderboardWorker] stopping...');

    try {
      for (const unsub of this.unsubHandlers.values()) {
        await unsub?.();
      }
    } catch (e) {
      this.logger.error('[LeaderboardWorker] stopping failed', e);
    }
    this.unsubHandlers.clear();
    this.processingUsers.clear();
    this.logger.info('[LeaderboardWorker] stopped.');
  }

  private async subscribeToChannel(channel: string, handler: (message: string) => Promise<void>) {
    const boundHandler = handler.bind(this);

    await this.sub.subscribe(channel, (msg: string) => {
      boundHandler(msg).catch(err => {
        this.logger.error(`[${channel}] error`, {
          err: String(err),
          msg,
        });
      });
    });

    this.unsubHandlers.set(channel, () => this.sub.unsubscribe(channel, boundHandler));
    this.logger.info(`[LeaderboardWorker] subscribed to channel: ${channel}`);
  }

  private async handlePositionClosed(message: string) {
    const eventData = JSON.parse(message) as PubSubEvent<Position>;

    if (eventData.type !== 'CLOSED' || !eventData.payload) {
      return;
    }

    const pos = eventData.payload;
    this.logger.debug('handlePositionClosed.triggered', { position: pos });
    const userId = pos.userId;

    if (this.processingUsers.has(userId)) {
      this.logger.warn(`[LeaderboardWorker] Race condition skipped: ${userId}`);
      return;
    }

    try {
      this.processingUsers.add(userId);
      this.logger.debug('[LeaderboardWorker] position closed', { posId: pos.id });

      const applyPayload = {
        userId: pos.userId,
        businessTimestamp: pos.closedAt,
        details: {
          kind: 'POSITION_PNL',
          positionMode: pos.mode,
          pnl: new Decimal(pos.pnlUsd.toString()),
          margin: new Decimal(pos.marginUsd.toString()),
        },
      };
      await this.applyLeaderboardScore(applyPayload);
    } catch (e) {
      this.logger.error('[LeaderboardWorker] handlePositionClosed failed', {
        error: String(e),
        posId: pos.id,
      });
    } finally {
      this.processingUsers.delete(userId);
    }
  }

  private async handleGameFinish(message: string) {
    const eventData = JSON.parse(message) as PubSubEvent<GamePayload>;
    if (eventData.type !== 'FINISHED' || !eventData.payload) {
      return;
    }

    const game = eventData.payload;
    const userId = game.userId;

    if (this.processingUsers.has(userId)) {
      this.logger.warn(`[LeaderboardWorker] Race condition skipped: ${userId}`);
      return;
    }

    try {
      this.processingUsers.add(userId);
      this.logger.debug('[LeaderboardWorker] game finished', { gameId: game.gameId });

      let details: Details;
      if (game.score !== undefined) {
        details = {
          kind: 'GAME_SCORE',
          gameId: game.gameId,
          score: game.score,
        };
      } else if (game.didWin !== undefined) {
        details = {
          kind: 'GAME_MATCH',
          gameId: game.gameId,
          didWin: game.didWin,
        };
      } else {
        this.logger.warn('unknown game finish payload', game);
        return;
      }

      const applyPayload = {
        userId: game.userId,
        businessTimestamp: game.finishedAt,
        details: details,
      };

      await this.applyLeaderboardScore(applyPayload);
    } catch (e) {
      this.logger.error('[LeaderboardWorker] handleGameFinish failed', {
        error: String(e),
        gameId: game.gameId,
      });
    } finally {
      this.processingUsers.delete(userId);
    }
  }
}
