import { Spot } from '@binance/spot';
import { NotificationTopic, Position, PositionCloseReason } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { closePosition } from '../features/leverage/position/position.service';
import { PubSubEvent } from '../core/config/redis';
import { calculatePnL as calcPnL } from '../utils/pnl';
import { sendNotificationEvent } from '../features/notification/notification.queue';

type Deps = {
  prisma: any;
  logger: any;
  publisher: any;
  subscriber: any;
  spotFactory?: () => any;
};

const BINANCE_WS_ENABLED = process.env.BINANCE_WS_ENABLED !== 'false';

export class PositionWorker {
  private prisma;
  private logger;
  private pub;
  private sub;
  private wsConn: any = null;
  private started = false;
  private unsubPositionsChange: (() => Promise<void>) | null = null;

  private openPositions = new Map<string, Position[]>();
  private activeStreams = new Set<string>();
  private streamsByName = new Map<string, any>();
  private lastPnlByPosition = new Map<string, string>();
  private lastProjectedByUser = new Map<string, string>();
  private lastPriceBySymbol = new Map<string, Decimal>();
  private closingSet = new Set<string>();

  private readonly PNL_UPDATE_CHANNEL = 'pnl:update';
  private readonly POS_CHANGE_CHANNEL = 'positions:change';
  private readonly EQUITY_UPDATE_CHANNEL = 'equity:update';

  private spotFactory?: () => any;

  constructor({ prisma, logger, publisher, subscriber, spotFactory }: Deps) {
    this.prisma = prisma;
    this.logger = logger;
    this.pub = publisher;
    this.sub = subscriber;
    this.spotFactory = spotFactory;
  }

  public async start() {
    if (this.started) return;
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

  public async stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[PositionWorker] stopping...');

    try {
      await this.unsubPositionsChange?.();
    } catch {}
    this.unsubPositionsChange = null;

    this.closeAllStreams();

    try {
      this.wsConn?.close?.();
    } catch {}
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
  private async subscribePositionChanges() {
    const handler = async (raw: string) => {
      let evt: PubSubEvent<Position> | null = null;
      try {
        evt = JSON.parse(raw) as PubSubEvent<Position>;
      } catch {
        return;
      }
      if (!evt?.type || !evt?.payload) return;
      const pos = this.normalize(evt.payload);

      if (evt.type === 'CREATED' || evt.type === 'UPDATED') {
        this.upsertPositionInCache(pos);
      } else if (evt.type === 'CLOSED') {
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
  private async loadOpenPositions(): Promise<string[]> {
    this.logger.info('[PositionWorker] loading open positions...');
    const rows: Position[] = await this.prisma.position.findMany({ where: { status: 'OPEN' } });
    this.openPositions.clear();
    for (const pos of rows) {
      const sym = pos.symbol.toUpperCase();
      if (!this.openPositions.has(sym)) this.openPositions.set(sym, []);
      this.openPositions.get(sym)!.push(pos);
    }
    this.logger.info(`[PositionWorker] loaded ${rows.length} positions`);
    return Array.from(this.openPositions.keys());
  }

  // --- Spot connect/subscribe ---
  private async connectSpotAndSubscribe(symbols: string[]) {
    const client = this.spotFactory
      ? this.spotFactory()
      : new Spot({ configurationWebsocketStreams: {} });
    try {
      this.wsConn = await client.websocketStreams.connect();
      this.logger.info(`[PositionWorker] Spot connected; subscribing ${symbols.length} streams`);
      for (const s of symbols) this.ensureStreamForSymbol(s);
    } catch (e) {
      this.logger.error('[PositionWorker] Spot connect fail', e);
      this.scheduleReconnect();
    }
  }

  private ensureStreamForSymbol(symbolUpper: string) {
    const sym = symbolUpper.toUpperCase();
    const name = `${sym.toLowerCase()}@bookTicker`;
    if (this.activeStreams.has(name)) return;
    if (!this.wsConn) return;

    const stream = this.wsConn.bookTicker({ symbol: sym.toLowerCase() });
    stream.on('message', (data: any) => this.handlePriceMessage(data));
    this.activeStreams.add(name);
    this.streamsByName.set(name, stream);
    this.logger.info(`[PositionWorker] subscribed ${name}`);
  }

  private closeAllStreams() {
    this.streamsByName.forEach(h => {
      try {
        h?.close?.();
      } catch {}
    });
    this.streamsByName.clear();
    this.activeStreams.clear();
  }

  private scheduleReconnect() {
    const timer = setTimeout(async () => {
      if (!this.started) return;
      this.closeAllStreams();
      const symbols = await this.loadOpenPositions();
      await this.connectSpotAndSubscribe(symbols);
    }, 5000);
    timer.unref?.();
  }

  // --- Cache ops ---
  private upsertPositionInCache(pos: Position) {
    const position = this.decimalize(pos);
    const sym = position.symbol.toUpperCase();
    const list = (this.openPositions.get(sym) ?? []).filter(p => p.id !== position.id);
    if (position.status === 'OPEN') list.push(position as any);
    if (list.length) {
      this.openPositions.set(sym, list);
      this.ensureStreamForSymbol(sym);
    } else {
      this.removePositionFromCache(position);
    }
  }

  private removePositionFromCache(pos: Position) {
    const sym = String(pos.symbol).toUpperCase();
    const name = `${sym.toLowerCase()}@bookTicker`;
    const cur = this.openPositions.get(sym);
    if (!cur) return;
    const next = cur.filter(p => p.id !== pos.id);
    if (next.length) {
      this.openPositions.set(sym, next);
    } else {
      this.openPositions.delete(sym);
      const handle = this.streamsByName.get(name);
      try {
        handle?.close?.();
      } catch {}
      this.streamsByName.delete(name);
      this.activeStreams.delete(name);
      this.logger.info(`[PositionWorker] unsubscribed ${name} (last position)`);
    }
  }

  // --- Price handler ---
  private handlePriceMessage(data: any) {
    try {
      if (!data?.s || !data?.b || !data?.a) return;

      const symbol = String(data.s).toUpperCase();
      const bid = new Decimal(data.b);
      const ask = new Decimal(data.a);
      const mid = bid.plus(ask).div(2);
      this.lastPriceBySymbol.set(symbol, mid);

      const positions = this.openPositions.get(symbol);
      if (!positions?.length) return;

      const affectedUsers = new Set<string>();

      for (const pos of positions) {
        const pnl = this.calculatePnL(pos, mid);

        if (this.pnlChanged(pos.id, pnl)) {
          const payload = {
            positionId: pos.id,
            userId: pos.userId,
            pnl: pnl.toFixed(2),
          };
          affectedUsers.add(pos.userId);

          const evt: PubSubEvent<typeof payload> = {
            version: 'v1',
            type: 'PNL_UPDATE',
            payload,
            meta: { ts: new Date().toISOString(), source: 'position-worker' },
          };

          this.pub.publish(this.PNL_UPDATE_CHANNEL, JSON.stringify(evt)).catch((err: any) =>
            this.logger.error('pnl.update.publish_failed', {
              positionId: pos.id,
              err: String(err),
            }),
          );
        }

        if (pnl.isNegative() && pnl.abs().gte(new Decimal(pos.marginUsd))) {
          void this.safeClose(pos, mid, 'LIQUIDATION');
          continue;
        }

        const isLong = (pos as any).side === 'LONG';
        const sl = (pos as any).stopLossPrice ? new Decimal((pos as any).stopLossPrice) : null;
        const tp = (pos as any).takeProfitPrice ? new Decimal((pos as any).takeProfitPrice) : null;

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
          this.publishProjected(uid).catch(err =>
            this.logger.error('equity.update.publish_failed', { userId: uid, err: String(err) }),
          );
        });
      }
    } catch (e) {
      this.logger.error('[PositionWorker] handlePriceMessage error', e);
    }
  }

  // --- Helpers ---
  private pnlChanged(id: string, pnl: Decimal) {
    const next = pnl.toFixed(2);
    const prev = this.lastPnlByPosition.get(id);
    if (prev === next) return false;
    this.lastPnlByPosition.set(id, next);
    return true;
  }

  private async safeClose(pos: Position, price: Decimal, reason: PositionCloseReason) {
    if (this.closingSet.has(pos.id)) return;
    this.closingSet.add(pos.id);
    try {
      await closePosition({
        positionId: pos.id,
        userId: (pos as any).userId,
        closePrice: price.toString(),
        closeReason: reason,
      });
      let templateKey = '';
      if (reason === 'LIQUIDATION') templateKey = 'trade_position_liquidated';
      else if (reason === 'TAKE_PROFIT') templateKey = 'trade_position_tp';
      else if (reason === 'STOP_LOSS') templateKey = 'trade_position_sl';

      if (templateKey) {
        void sendNotificationEvent({
          userId: (pos as any).userId,
          topic: NotificationTopic.TRADE,
          templateKey,
          data: {
            symbol: pos.symbol,
            price: price.toFixed(2),
            path: 'market',
          },
        });
      }
    } catch (e) {
      this.logger.error(`[PositionWorker] closePosition failed ${pos.id}`, e);
    } finally {
      const timer = setTimeout(() => this.closingSet.delete(pos.id), 5000);
      timer.unref?.();
    }
  }

  private calculatePnL(pos: Position, mid: Decimal): Decimal {
    try {
      return calcPnL(pos, mid);
    } catch (e) {
      this.logger.error('[PositionWorker] calculatePnL failed', { id: pos.id, err: String(e) });
      return new Decimal(0);
    }
  }

  private decimalize(p: any) {
    return {
      ...p,
      symbol: String(p.symbol).toUpperCase(),
      entryPrice: new Decimal(p.entryPrice),
      marginUsd: new Decimal(p.marginUsd),
      stopLossPrice: p.stopLossPrice ? new Decimal(p.stopLossPrice) : null,
      takeProfitPrice: p.takeProfitPrice ? new Decimal(p.takeProfitPrice) : null,
    };
  }

  private normalize(p: any) {
    return { ...p, symbol: String(p.symbol).toUpperCase() } as Position;
  }

  private async publishProjected(userId: string) {
    // collect all open positions for this user
    const userPositions: Position[] = [];
    for (const list of this.openPositions.values()) {
      for (const p of list) {
        if (p.userId === userId) userPositions.push(p);
      }
    }

    // fetch wallet
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { poolBalances: true },
    });
    if (!wallet) return;

    let unrealized = new Decimal(0);
    let totalMargin = new Decimal(0);
    for (const pos of userPositions) {
      const price = this.lastPriceBySymbol.get(pos.symbol.toUpperCase());
      if (!price) continue;
      const pnl = this.calculatePnL(pos, price);
      unrealized = unrealized.plus(pnl);
      totalMargin = totalMargin.plus(new Decimal(pos.marginUsd));
    }

    const balanceUsd = wallet.poolBalances.reduce(
      (sum: Decimal, pb: { usdBalance: Decimal }) => sum.plus(pb.usdBalance),
      new Decimal(0),
    );
    const reservedUsd = wallet.poolBalances.reduce(
      (sum: Decimal, pb: { usdReserved: Decimal }) => sum.plus(pb.usdReserved),
      new Decimal(0),
    );
    const projected = balanceUsd.plus(totalMargin).plus(unrealized);

    const next = projected.toFixed(2);
    const prev = this.lastProjectedByUser.get(userId);
    if (prev === next) return;
    this.lastProjectedByUser.set(userId, next);

    const payload = {
      userId,
      balanceUsd: balanceUsd.toFixed(2),
      reservedUsd: reservedUsd.toFixed(2),
      marginUsd: totalMargin.toFixed(2),
      unrealizedPnlUsd: unrealized.toFixed(2),
      projectedUsd: next,
    };

    const evt: PubSubEvent<typeof payload> = {
      version: 'v1',
      type: 'EQUITY_UPDATE',
      payload,
      meta: { ts: new Date().toISOString(), source: 'position-worker' },
    };

    await this.pub.publish(this.EQUITY_UPDATE_CHANNEL, JSON.stringify(evt));
  }
}
