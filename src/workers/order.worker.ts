// src/workers/OrderWorker.ts
import { Spot } from '@binance/spot';
import { Decimal } from '@prisma/client/runtime/library';
import { NotificationTopic, Order } from '@prisma/client';
import { PubSubEvent } from '../core/config/redis';
import { sendNotificationEvent } from '../features/notification/notification.queue';

type Deps = {
  prisma: any;
  logger: any;
  publisher: any;
  subscriber: any;
  spotFactory?: () => any;
  createPositionWithEvent: (data: any) => Promise<any>;
};

const BINANCE_WS_ENABLED = process.env.BINANCE_WS_ENABLED !== 'false';

export class OrderWorker {
  private prisma;
  private logger;
  private pub;
  private sub;
  private spotFactory?: () => any;
  private wsConn: any = null;
  private started = false;

  private readonly ORD_CHANGE_CHANNEL = 'orders:change';

  private pendingBySymbol = new Map<string, Order[]>();
  private activeStreams = new Set<string>();
  private streamsByName = new Map<string, any>();
  private fillingSet = new Set<string>();

  private unsubOrdersChange: (() => Promise<void>) | null = null;

  private createPositionWithEvent: Deps['createPositionWithEvent'];

  constructor(deps: Deps) {
    this.prisma = deps.prisma;
    this.logger = deps.logger;
    this.pub = deps.publisher;
    this.sub = deps.subscriber;
    this.spotFactory = deps.spotFactory;
    this.createPositionWithEvent = deps.createPositionWithEvent;
  }

  public async start() {
    if (this.started) return;
    this.started = true;
    this.logger.info('[OrderWorker] starting...');

    await this.subscribeOrderChanges();
    const symbols = await this.loadPendingLimitOrders();
    if (!BINANCE_WS_ENABLED) {
      this.logger.warn('[OrderWorker] Binance WS disabled (BINANCE_WS_ENABLED=false)');
      return;
    }

    if (!symbols.length) {
      this.logger.info('[OrderWorker] no pending limit orders; WS connect skipped');
      return;
    }
    await this.connectSpotAndSubscribe(symbols);

    process.once('SIGINT', () => this.stop());
    process.once('SIGTERM', () => this.stop());
  }

  public async stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[OrderWorker] stopping...');

    try {
      await this.unsubOrdersChange?.();
    } catch {}
    this.unsubOrdersChange = null;

    this.closeAllStreams();
    try {
      this.wsConn?.close?.();
    } catch {}
    this.wsConn = null;

    this.pendingBySymbol.clear();
    this.activeStreams.clear();
    this.streamsByName.clear();
    this.fillingSet.clear();

    this.logger.info('[OrderWorker] stopped.');
  }

  private async subscribeOrderChanges() {
    const handler = async (raw: string) => {
      let evt: PubSubEvent<Order> | null = null;
      try {
        evt = JSON.parse(raw) as PubSubEvent<Order>;
      } catch {
        return;
      }
      if (!evt?.payload) return;

      const ord = evt.payload;
      const sym = String(ord.symbol).toUpperCase();
      const cur = this.pendingBySymbol.get(sym) ?? [];
      const filtered = cur.filter(o => o.id !== ord.id);

      const isPendingLimit = ord.status === 'PENDING' && ord.type === 'LIMIT' && !!ord.price;

      if (evt.type === 'CANCELED' || !isPendingLimit) {
        if (filtered.length) this.pendingBySymbol.set(sym, filtered);
        else {
          this.pendingBySymbol.delete(sym);
          this.removeStreamIfIdle(sym); // burada da stream’i kapat
        }
      } else {
        filtered.push(ord);
        this.pendingBySymbol.set(sym, filtered);
        this.ensureStreamForSymbol(sym);
      }
    };

    await this.sub.subscribe(this.ORD_CHANGE_CHANNEL, handler);
    this.unsubOrdersChange = async () => {
      await this.sub.unsubscribe(this.ORD_CHANGE_CHANNEL, handler);
    };
    this.logger.info(`[OrderWorker] subscribed: ${this.ORD_CHANGE_CHANNEL}`);
  }

  private async loadPendingLimitOrders(): Promise<string[]> {
    this.logger.info('[OrderWorker] loading pending limit orders...');
    const rows: Order[] = await this.prisma.order.findMany({
      where: { status: 'PENDING', type: 'LIMIT', price: { not: null } },
      select: {
        id: true,
        userId: true,
        symbol: true,
        side: true,
        type: true,
        price: true,
        leverage: true,
        mode: true,
        marginUsd: true,
        fee: true,
        status: true,
      },
    });

    this.pendingBySymbol.clear();
    for (const o of rows) {
      const sym = String(o.symbol).toUpperCase();
      if (!this.pendingBySymbol.has(sym)) this.pendingBySymbol.set(sym, []);
      this.pendingBySymbol.get(sym)!.push(o);
    }
    const symbols = Array.from(this.pendingBySymbol.keys());
    this.logger.info(
      `[OrderWorker] loaded ${rows.length} pending limit orders across ${symbols.length} symbols`,
    );
    return symbols;
  }

  private async connectSpotAndSubscribe(symbols: string[]) {
    const client = this.spotFactory
      ? this.spotFactory()
      : new Spot({ configurationWebsocketStreams: {} });
    try {
      this.wsConn = await client.websocketStreams.connect();
      this.logger.info(`[OrderWorker] Spot connected; subscribing ${symbols.length} streams`);
      for (const s of symbols) this.ensureStreamForSymbol(s);
    } catch (e) {
      this.logger.error('[OrderWorker] Spot connect fail', e);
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
    this.logger.info(`[OrderWorker] subscribed ${name}`);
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
      const symbols = await this.loadPendingLimitOrders();
      await this.connectSpotAndSubscribe(symbols);
    }, 5000);
    timer.unref?.();
  }

  private async handlePriceMessage(data: any) {
    try {
      if (!data?.s || !data?.b || !data?.a) return;
      const symbol = String(data.s).toUpperCase();
      const bid = new Decimal(data.b);
      const ask = new Decimal(data.a);
      const mid = bid.plus(ask).div(2);

      const list = this.pendingBySymbol.get(symbol);
      if (!list?.length) return;

      for (const ord of [...list]) {
        if (this.fillingSet.has(ord.id)) continue;
        if (ord.type !== 'LIMIT' || ord.status !== 'PENDING' || !ord.price) continue;

        const limit = new Decimal(ord.price);
        const isLong = ord.side === 'LONG';

        const shouldFill = (isLong && mid.lte(limit)) || (!isLong && mid.gte(limit));
        if (!shouldFill) continue;

        await this.fillOrderAndOpenPosition(ord, mid);
      }
    } catch (e) {
      this.logger.error('[OrderWorker] handlePriceMessage error', e);
    }
  }

  private removeStreamIfIdle(symbolUpper: string) {
    const sym = symbolUpper.toUpperCase();
    if (this.pendingBySymbol.has(sym)) return; // hâlâ bekleyen order var
    const name = `${sym.toLowerCase()}@bookTicker`;
    const h = this.streamsByName.get(name);
    try {
      h?.close?.();
    } catch {}
    this.streamsByName.delete(name);
    this.activeStreams.delete(name);
    this.logger.info(`[OrderWorker] unsubscribed ${name} (no pending orders)`);
  }

  private async fillOrderAndOpenPosition(ord: Order, filled: Decimal) {
    if (this.fillingSet.has(ord.id)) return;
    this.fillingSet.add(ord.id);

    try {
      const updated = await this.prisma.$transaction(async (tx: any) => {
        const res = await tx.order.updateManyAndReturn({
          where: { id: ord.id, userId: ord.userId, status: 'PENDING' },
          data: { status: 'FILLED', filledPrice: filled.toString(), triggeredAt: new Date() },
        });
        return res.length ? res[0] : null;
      });
      if (!updated) return;

      await this.createPositionWithEvent({
        orderId: ord.id,
        symbol: ord.symbol,
        side: ord.side,
        leverage: ord.leverage,
        mode: ord.mode,
        marginUsd: ord.marginUsd.toString(),
        fee: ord.fee,
        entryPrice: filled.toString(),
        userId: ord.userId,
      });

      void sendNotificationEvent({
        userId: ord.userId,
        topic: NotificationTopic.TRADE,
        templateKey: 'trade_order_filled',
        data: {
          symbol: ord.symbol,
          side: ord.side === 'LONG' ? 'Long' : 'Short',
          price: filled.toFixed(2),
          path: 'market',
        },
      });

      void this.pub
        .publish(
          this.ORD_CHANGE_CHANNEL,
          JSON.stringify({
            version: 'v1',
            type: 'UPDATED',
            payload: { ...updated, status: 'FILLED' },
            meta: { ts: new Date().toISOString(), source: 'order-worker' },
          }),
        )
        .catch((err: any) =>
          this.logger.error('orders.change.publish_failed', { orderId: ord.id, err: String(err) }),
        );

      const sym = String(ord.symbol).toUpperCase();
      const cur = this.pendingBySymbol.get(sym) ?? [];
      const next = cur.filter(o => o.id !== ord.id);

      if (next.length) {
        this.pendingBySymbol.set(sym, next);
      } else {
        this.pendingBySymbol.delete(sym);
        this.removeStreamIfIdle(sym);
      }
    } catch (e) {
      this.logger.error('[OrderWorker] fillOrderAndOpenPosition failed', {
        orderId: ord.id,
        err: String((e as any)?.message ?? e),
      });
    } finally {
      const timer = setTimeout(() => this.fillingSet.delete(ord.id), 3000);
      timer.unref?.();
    }
  }
}
