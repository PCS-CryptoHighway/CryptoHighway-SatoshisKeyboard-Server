"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaderboardWorker = void 0;
const library_1 = require("@prisma/client/runtime/library");
class LeaderboardWorker {
    logger;
    sub;
    applyLeaderboardScore;
    started = false;
    unsubHandlers = new Map();
    processingUsers = new Set();
    POS_CHANNEL = 'positions:change';
    GAME_CHANNEL = 'games:finish';
    constructor(deps) {
        this.logger = deps.logger;
        this.sub = deps.subscriber;
        this.applyLeaderboardScore = deps.applyLeaderboardScore;
    }
    async start() {
        if (this.started)
            return;
        this.started = true;
        this.logger.info('[LeaderboardWorker] starting...');
        await this.subscribeToChannel(this.POS_CHANNEL, this.handlePositionClosed);
        await this.subscribeToChannel(this.GAME_CHANNEL, this.handleGameFinish);
        process.once('SIGINT', () => this.stop());
        process.once('SIGTERM', () => this.stop());
    }
    async stop() {
        if (!this.started)
            return;
        this.started = false;
        this.logger.info('[LeaderboardWorker] stopping...');
        try {
            for (const unsub of this.unsubHandlers.values()) {
                await unsub?.();
            }
        }
        catch (e) {
            this.logger.error('[LeaderboardWorker] stopping failed', e);
        }
        this.unsubHandlers.clear();
        this.processingUsers.clear();
        this.logger.info('[LeaderboardWorker] stopped.');
    }
    async subscribeToChannel(channel, handler) {
        const boundHandler = handler.bind(this);
        await this.sub.subscribe(channel, (msg) => {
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
    async handlePositionClosed(message) {
        const eventData = JSON.parse(message);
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
                    pnl: new library_1.Decimal(pos.pnlUsd.toString()),
                    margin: new library_1.Decimal(pos.marginUsd.toString()),
                },
            };
            await this.applyLeaderboardScore(applyPayload);
        }
        catch (e) {
            this.logger.error('[LeaderboardWorker] handlePositionClosed failed', {
                error: String(e),
                posId: pos.id,
            });
        }
        finally {
            this.processingUsers.delete(userId);
        }
    }
    async handleGameFinish(message) {
        const eventData = JSON.parse(message);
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
            let details;
            if (game.score !== undefined) {
                details = {
                    kind: 'GAME_SCORE',
                    gameId: game.gameId,
                    score: game.score,
                };
            }
            else if (game.didWin !== undefined) {
                details = {
                    kind: 'GAME_MATCH',
                    gameId: game.gameId,
                    didWin: game.didWin,
                };
            }
            else {
                this.logger.warn('unknown game finish payload', game);
                return;
            }
            const applyPayload = {
                userId: game.userId,
                businessTimestamp: game.finishedAt,
                details: details,
            };
            await this.applyLeaderboardScore(applyPayload);
        }
        catch (e) {
            this.logger.error('[LeaderboardWorker] handleGameFinish failed', {
                error: String(e),
                gameId: game.gameId,
            });
        }
        finally {
            this.processingUsers.delete(userId);
        }
    }
}
exports.LeaderboardWorker = LeaderboardWorker;
//# sourceMappingURL=leaderboard.worker.js.map