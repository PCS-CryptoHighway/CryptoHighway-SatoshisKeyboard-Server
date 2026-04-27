// src/workers/OrderWorker.ts — Grid Feed (CoinGecko) polling
import { Decimal } from '@prisma/client/runtime/library';
import { NotificationTopic, Deployment } from '@prisma/client';
import { PubSubEvent } from '../core/config/redis';
import { sendNotificationEvent } from '../features/notification/notification.queue';
import { getCurrentPrice } from '../features/leverage/data-provider/grid-feed.service';

type Deps = {
  prisma: any;
  logger: any;
  publisher: any;
  subscriber: any;
  createActiveMissionWithEvent: (data: any) => Promise<any>;
};

const GRID_STREAM_ENABLED = process.env.GRID_STREAM_ENABLED !== 'false';
const POLL_INTERVAL_MS = Number(process.env.GRID_POLL_INTERVAL_MS || 5000);

export class DeploymentWorker {
  private prisma;
  private logger;
  private pub;
  private sub;
  private started = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  private readonly ORD_CHANGE_CHANNEL = 'orders:change';

  private pendingBySymbol = new Map<string, Deployment[]>();
  private fillingSet = new Set<string>();

  private unsubOrdersChange: (() => Promise<void>) | null = null;

  private createActiveMissionWithEvent: Deps['createActiveMissionWithEvent'];

  constructor(deps: Deps) {
    this.prisma = deps.prisma;
    this.logger = deps.logger;
    this.pub = deps.publisher;
    this.sub = deps.subscriber;
    this.createActiveMissionWithEvent = deps.createActiveMissionWithEvent;
  }

  public async start() {
    if (this.started) return;
    this.started = true;
    this.logger.info('[DeploymentWorker] starting...');

    await this.subscribeOrderChanges();
    await this.loadPendingLimitOrders();
    if (!GRID_STREAM_ENABLED) {
      this.logger.warn('[DeploymentWorker] Grid stream disabled (GRID_STREAM_ENABLED=false)');
      return;
    }

    this.startPolling();

    process.once('SIGINT', () => this.stop());
    process.once('SIGTERM', () => this.stop());
  }

  public async stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[DeploymentWorker] stopping...');

    try {
      await this.unsubOrdersChange?.();
    } catch {}
    this.unsubOrdersChange = null;

    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    this.pendingBySymbol.clear();
    this.fillingSet.clear();

    this.logger.info('[DeploymentWorker] stopped.');
  }

  private async subscribeOrderChanges() {
    const handler = async (raw: string) => {
      let evt: PubSubEvent<Deployment> | null = null;
      try {
        evt = JSON.parse(raw) as PubSubEvent<Deployment>;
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
        }
      } else {
        filtered.push(ord);
        this.pendingBySymbol.set(sym, filtered);
      }
    };

    await this.sub.subscribe(this.ORD_CHANGE_CHANNEL, handler);
    this.unsubOrdersChange = async () => {
      await this.sub.unsubscribe(this.ORD_CHANGE_CHANNEL, handler);
    };
    this.logger.info(`[DeploymentWorker] subscribed: ${this.ORD_CHANGE_CHANNEL}`);
  }

  private async loadPendingLimitOrders(): Promise<string[]> {
    this.logger.info('[DeploymentWorker] loading pending limit orders...');
    const rows: Deployment[] = await this.prisma.deployment.findMany({
      where: { status: 'PENDING', type: 'LIMIT', price: { not: null } },
      select: {
        id: true,
        userId: true,
        symbol: true,
        side: true,
        type: true,
        price: true,
        powerMultiplier: true,
        mode: true,
        baseEnergy: true,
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
      `[DeploymentWorker] loaded ${rows.length} pending limit orders across ${symbols.length} symbols`,
    );
    return symbols;
  }

  private startPolling() {
    this.logger.info(`[DeploymentWorker] polling started (${POLL_INTERVAL_MS}ms interval)`);
    this.pollTimer = setInterval(() => this.pollPrices(), POLL_INTERVAL_MS);
    this.pollTimer.unref?.();
  }

  private async pollPrices() {
    if (!this.started) return;
    const symbols = Array.from(this.pendingBySymbol.keys());
    if (!symbols.length) return;

    for (const symbol of symbols) {
      try {
        const mid = await getCurrentPrice(symbol);
        const list = this.pendingBySymbol.get(symbol);
        if (!list?.length) continue;

        for (const ord of [...list]) {
          if (this.fillingSet.has(ord.id)) continue;
          if (ord.type !== 'LIMIT' || ord.status !== 'PENDING' || !ord.price) continue;

          const limit = new Decimal(ord.price);
          const isAttack = ord.side === 'ATTACK';

          const shouldFill = (isAttack && mid.lte(limit)) || (!isAttack && mid.gte(limit));
          if (!shouldFill) continue;

          await this.fillOrderAndOpenPosition(ord, mid);
        }
      } catch (e) {
        this.logger.error('[DeploymentWorker] pollPrices error', { symbol, err: String(e) });
      }
    }
  }

  private async fillOrderAndOpenPosition(ord: Deployment, filled: Decimal) {
    if (this.fillingSet.has(ord.id)) return;
    this.fillingSet.add(ord.id);

    try {
      const updated = await this.prisma.$transaction(async (tx: any) => {
        const res = await tx.deployment.updateManyAndReturn({
          where: { id: ord.id, userId: ord.userId, status: 'PENDING' },
          data: { status: 'FILLED', filledPrice: filled.toString(), triggeredAt: new Date() },
        });
        return res.length ? res[0] : null;
      });
      if (!updated) return;

      await this.createActiveMissionWithEvent({
        orderId: ord.id,
        symbol: ord.symbol,
        side: ord.side,
        powerMultiplier: ord.powerMultiplier,
        mode: ord.mode,
        baseEnergy: ord.baseEnergy.toString(),
        fee: ord.fee,
        deploymentIndex: filled.toString(),
        userId: ord.userId,
      });

      void sendNotificationEvent({
        userId: ord.userId,
        topic: NotificationTopic.TRADE,
        templateKey: 'trade_order_filled',
        data: {
          symbol: ord.symbol,
          side: ord.side === 'ATTACK' ? 'Long' : 'Short',
          price: filled.toFixed(2),
          path: 'market',
        },
      });

      // Plan §57 — Apple-safe terminology remap before pub/sub publish.
      // DB ATTACK/REINFORCE → API LONG/SHORT (Plan §16.5 + §23.2).
      const sanitizedSide = (updated as { side?: string }).side === 'ATTACK'
        ? 'LONG'
        : (updated as { side?: string }).side === 'REINFORCE'
          ? 'SHORT'
          : (updated as { side?: string }).side;

      void this.pub
        .publish(
          this.ORD_CHANGE_CHANNEL,
          JSON.stringify({
            version: 'v1',
            type: 'UPDATED',
            payload: { ...updated, side: sanitizedSide, status: 'FILLED' },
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
      }
    } catch (e) {
      this.logger.error('[DeploymentWorker] fillOrderAndOpenPosition failed', {
        orderId: ord.id,
        err: String((e as any)?.message ?? e),
      });
    } finally {
      const timer = setTimeout(() => this.fillingSet.delete(ord.id), 3000);
      timer.unref?.();
    }
  }
}
