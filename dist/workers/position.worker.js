"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PositionWorker = void 0;
const spot_1 = require("@binance/spot");
const client_1 = require("@prisma/client");
const library_1 = require("@prisma/client/runtime/library");
const position_service_1 = require("../features/leverage/position/position.service");
const pnl_1 = require("../utils/pnl");
const notification_queue_1 = require("../features/notification/notification.queue");
const BINANCE_WS_ENABLED = process.env.BINANCE_WS_ENABLED !== 'false';
class PositionWorker {
    prisma;
    logger;
    pub;
    sub;
    wsConn = null;
    started = false;
    unsubPositionsChange = null;
    openPositions = new Map();
    activeStreams = new Set();
    streamsByName = new Map();
    lastPnlByPosition = new Map();
    lastProjectedByUser = new Map();
    lastPriceBySymbol = new Map();
    closingSet = new Set();
    PNL_UPDATE_CHANNEL = 'pnl:update';
    POS_CHANGE_CHANNEL = 'positions:change';
    EQUITY_UPDATE_CHANNEL = 'equity:update';
    spotFactory;
    constructor({ prisma, logger, publisher, subscriber, spotFactory }) {
        this.prisma = prisma;
        this.logger = logger;
        this.pub = publisher;
        this.sub = subscriber;
        this.spotFactory = spotFactory;
    }
    async start() {
        if (this.started)
            return;
        this.started = true;
        this.logger.info('[PositionWorker] starting...');
        await this.subscribePositionChanges();
        const symbols = await this.loadOpenPositions();
        if (!BINANCE_WS_ENABLED) {
            this.logger.warn('[PositionWorker] Binance WS disabled (BINANCE_WS_ENABLED=false)');
            // sadece cache + redis’le yaşar; canlı fiyat yok
            return;
        }
        if (!symbols.length) {
            this.logger.info('[PositionWorker] no open positions; WS connect skipped');
            return;
        }
        await this.connectSpotAndSubscribe(symbols);
        process.once('SIGINT', () => this.stop());
        process.once('SIGTERM', () => this.stop());
    }
    async stop() {
        if (!this.started)
            return;
        this.started = false;
        this.logger.info('[PositionWorker] stopping...');
        try {
            await this.unsubPositionsChange?.();
        }
        catch { }
        this.unsubPositionsChange = null;
        this.closeAllStreams();
        try {
            this.wsConn?.close?.();
        }
        catch { }
        this.wsConn = null;
        // Clear state
        this.openPositions.clear();
        this.activeStreams.clear();
        this.streamsByName.clear();
        this.lastPnlByPosition.clear();
        this.closingSet.clear();
        this.logger.info('[PositionWorker] stopped.');
    }
    // --- Redis subscribe ---
    async subscribePositionChanges() {
        const handler = async (raw) => {
            let evt = null;
            try {
                evt = JSON.parse(raw);
            }
            catch {
                return;
            }
            if (!evt?.type || !evt?.payload)
                return;
            const pos = this.normalize(evt.payload);
            if (evt.type === 'CREATED' || evt.type === 'UPDATED') {
                this.upsertPositionInCache(pos);
            }
            else if (evt.type === 'CLOSED') {
                this.removePositionFromCache(pos);
            }
        };
        await this.sub.subscribe(this.POS_CHANGE_CHANNEL, handler);
        this.unsubPositionsChange = async () => {
            await this.sub.unsubscribe(this.POS_CHANGE_CHANNEL, handler);
        };
        this.logger.info(`[PositionWorker] subscribed: ${this.POS_CHANGE_CHANNEL}`);
    }
    // --- DB bootstrap ---
    async loadOpenPositions() {
        this.logger.info('[PositionWorker] loading open positions...');
        const rows = await this.prisma.position.findMany({ where: { status: 'OPEN' } });
        this.openPositions.clear();
        for (const pos of rows) {
            const sym = pos.symbol.toUpperCase();
            if (!this.openPositions.has(sym))
                this.openPositions.set(sym, []);
            this.openPositions.get(sym).push(pos);
        }
        this.logger.info(`[PositionWorker] loaded ${rows.length} positions`);
        return Array.from(this.openPositions.keys());
    }
    // --- Spot connect/subscribe ---
    async connectSpotAndSubscribe(symbols) {
        const client = this.spotFactory
            ? this.spotFactory()
            : new spot_1.Spot({ configurationWebsocketStreams: {} });
        try {
            this.wsConn = await client.websocketStreams.connect();
            this.logger.info(`[PositionWorker] Spot connected; subscribing ${symbols.length} streams`);
            for (const s of symbols)
                this.ensureStreamForSymbol(s);
        }
        catch (e) {
            this.logger.error('[PositionWorker] Spot connect fail', e);
            this.scheduleReconnect();
        }
    }
    ensureStreamForSymbol(symbolUpper) {
        const sym = symbolUpper.toUpperCase();
        const name = `${sym.toLowerCase()}@bookTicker`;
        if (this.activeStreams.has(name))
            return;
        if (!this.wsConn)
            return;
        const stream = this.wsConn.bookTicker({ symbol: sym.toLowerCase() });
        stream.on('message', (data) => this.handlePriceMessage(data));
        this.activeStreams.add(name);
        this.streamsByName.set(name, stream);
        this.logger.info(`[PositionWorker] subscribed ${name}`);
    }
    closeAllStreams() {
        this.streamsByName.forEach(h => {
            try {
                h?.close?.();
            }
            catch { }
        });
        this.streamsByName.clear();
        this.activeStreams.clear();
    }
    scheduleReconnect() {
        const timer = setTimeout(async () => {
            if (!this.started)
                return;
            this.closeAllStreams();
            const symbols = await this.loadOpenPositions();
            await this.connectSpotAndSubscribe(symbols);
        }, 5000);
        timer.unref?.();
    }
    // --- Cache ops ---
    upsertPositionInCache(pos) {
        const position = this.decimalize(pos);
        const sym = position.symbol.toUpperCase();
        const list = (this.openPositions.get(sym) ?? []).filter(p => p.id !== position.id);
        if (position.status === 'OPEN')
            list.push(position);
        if (list.length) {
            this.openPositions.set(sym, list);
            this.ensureStreamForSymbol(sym);
        }
        else {
            this.removePositionFromCache(position);
        }
    }
    removePositionFromCache(pos) {
        const sym = String(pos.symbol).toUpperCase();
        const name = `${sym.toLowerCase()}@bookTicker`;
        const cur = this.openPositions.get(sym);
        if (!cur)
            return;
        const next = cur.filter(p => p.id !== pos.id);
        if (next.length) {
            this.openPositions.set(sym, next);
        }
        else {
            this.openPositions.delete(sym);
            const handle = this.streamsByName.get(name);
            try {
                handle?.close?.();
            }
            catch { }
            this.streamsByName.delete(name);
            this.activeStreams.delete(name);
            this.logger.info(`[PositionWorker] unsubscribed ${name} (last position)`);
        }
    }
    // --- Price handler ---
    handlePriceMessage(data) {
        try {
            if (!data?.s || !data?.b || !data?.a)
                return;
            const symbol = String(data.s).toUpperCase();
            const bid = new library_1.Decimal(data.b);
            const ask = new library_1.Decimal(data.a);
            const mid = bid.plus(ask).div(2);
            this.lastPriceBySymbol.set(symbol, mid);
            const positions = this.openPositions.get(symbol);
            if (!positions?.length)
                return;
            const affectedUsers = new Set();
            for (const pos of positions) {
                const pnl = this.calculatePnL(pos, mid);
                if (this.pnlChanged(pos.id, pnl)) {
                    const payload = {
                        positionId: pos.id,
                        userId: pos.userId,
                        pnl: pnl.toFixed(2),
                    };
                    affectedUsers.add(pos.userId);
                    const evt = {
                        version: 'v1',
                        type: 'PNL_UPDATE',
                        payload,
                        meta: { ts: new Date().toISOString(), source: 'position-worker' },
                    };
                    this.pub.publish(this.PNL_UPDATE_CHANNEL, JSON.stringify(evt)).catch((err) => this.logger.error('pnl.update.publish_failed', {
                        positionId: pos.id,
                        err: String(err),
                    }));
                }
                if (pnl.isNegative() && pnl.abs().gte(new library_1.Decimal(pos.marginUsd))) {
                    void this.safeClose(pos, mid, 'LIQUIDATION');
                    continue;
                }
                const isLong = pos.side === 'LONG';
                const sl = pos.stopLossPrice ? new library_1.Decimal(pos.stopLossPrice) : null;
                const tp = pos.takeProfitPrice ? new library_1.Decimal(pos.takeProfitPrice) : null;
                if (sl && ((isLong && mid.lte(sl)) || (!isLong && mid.gte(sl)))) {
                    void this.safeClose(pos, sl, 'STOP_LOSS');
                    continue;
                }
                if (tp && ((isLong && mid.gte(tp)) || (!isLong && mid.lte(tp)))) {
                    void this.safeClose(pos, tp, 'TAKE_PROFIT');
                    continue;
                }
            }
            // aggregate projected balance for affected users
            if (affectedUsers.size) {
                affectedUsers.forEach(uid => {
                    this.publishProjected(uid).catch(err => this.logger.error('equity.update.publish_failed', { userId: uid, err: String(err) }));
                });
            }
        }
        catch (e) {
            this.logger.error('[PositionWorker] handlePriceMessage error', e);
        }
    }
    // --- Helpers ---
    pnlChanged(id, pnl) {
        const next = pnl.toFixed(2);
        const prev = this.lastPnlByPosition.get(id);
        if (prev === next)
            return false;
        this.lastPnlByPosition.set(id, next);
        return true;
    }
    async safeClose(pos, price, reason) {
        if (this.closingSet.has(pos.id))
            return;
        this.closingSet.add(pos.id);
        try {
            await (0, position_service_1.closePosition)({
                positionId: pos.id,
                userId: pos.userId,
                closePrice: price.toString(),
                closeReason: reason,
            });
            let templateKey = '';
            if (reason === 'LIQUIDATION')
                templateKey = 'trade_position_liquidated';
            else if (reason === 'TAKE_PROFIT')
                templateKey = 'trade_position_tp';
            else if (reason === 'STOP_LOSS')
                templateKey = 'trade_position_sl';
            if (templateKey) {
                void (0, notification_queue_1.sendNotificationEvent)({
                    userId: pos.userId,
                    topic: client_1.NotificationTopic.TRADE,
                    templateKey,
                    data: {
                        symbol: pos.symbol,
                        price: price.toFixed(2),
                        path: 'market',
                    },
                });
            }
        }
        catch (e) {
            this.logger.error(`[PositionWorker] closePosition failed ${pos.id}`, e);
        }
        finally {
            const timer = setTimeout(() => this.closingSet.delete(pos.id), 5000);
            timer.unref?.();
        }
    }
    calculatePnL(pos, mid) {
        try {
            return (0, pnl_1.calculatePnL)(pos, mid);
        }
        catch (e) {
            this.logger.error('[PositionWorker] calculatePnL failed', { id: pos.id, err: String(e) });
            return new library_1.Decimal(0);
        }
    }
    decimalize(p) {
        return {
            ...p,
            symbol: String(p.symbol).toUpperCase(),
            entryPrice: new library_1.Decimal(p.entryPrice),
            marginUsd: new library_1.Decimal(p.marginUsd),
            stopLossPrice: p.stopLossPrice ? new library_1.Decimal(p.stopLossPrice) : null,
            takeProfitPrice: p.takeProfitPrice ? new library_1.Decimal(p.takeProfitPrice) : null,
        };
    }
    normalize(p) {
        return { ...p, symbol: String(p.symbol).toUpperCase() };
    }
    async publishProjected(userId) {
        // collect all open positions for this user
        const userPositions = [];
        for (const list of this.openPositions.values()) {
            for (const p of list) {
                if (p.userId === userId)
                    userPositions.push(p);
            }
        }
        // fetch wallet
        const wallet = await this.prisma.wallet.findUnique({
            where: { userId },
            include: { poolBalances: true },
        });
        if (!wallet)
            return;
        let unrealized = new library_1.Decimal(0);
        let totalMargin = new library_1.Decimal(0);
        for (const pos of userPositions) {
            const price = this.lastPriceBySymbol.get(pos.symbol.toUpperCase());
            if (!price)
                continue;
            const pnl = this.calculatePnL(pos, price);
            unrealized = unrealized.plus(pnl);
            totalMargin = totalMargin.plus(new library_1.Decimal(pos.marginUsd));
        }
        const balanceUsd = wallet.poolBalances.reduce((sum, pb) => sum.plus(pb.usdBalance), new library_1.Decimal(0));
        const reservedUsd = wallet.poolBalances.reduce((sum, pb) => sum.plus(pb.usdReserved), new library_1.Decimal(0));
        const projected = balanceUsd.plus(totalMargin).plus(unrealized);
        const next = projected.toFixed(2);
        const prev = this.lastProjectedByUser.get(userId);
        if (prev === next)
            return;
        this.lastProjectedByUser.set(userId, next);
        const payload = {
            userId,
            balanceUsd: balanceUsd.toFixed(2),
            reservedUsd: reservedUsd.toFixed(2),
            marginUsd: totalMargin.toFixed(2),
            unrealizedPnlUsd: unrealized.toFixed(2),
            projectedUsd: next,
        };
        const evt = {
            version: 'v1',
            type: 'EQUITY_UPDATE',
            payload,
            meta: { ts: new Date().toISOString(), source: 'position-worker' },
        };
        await this.pub.publish(this.EQUITY_UPDATE_CHANNEL, JSON.stringify(evt));
    }
}
exports.PositionWorker = PositionWorker;
//# sourceMappingURL=position.worker.js.map