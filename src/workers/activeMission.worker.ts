// src/workers/ActiveMissionWorker.ts — Grid Feed (CoinGecko) polling
import { NotificationTopic, ActiveMission, ActiveMissionCloseReason } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { closeActiveMission } from '../features/leverage/activeMission/activeMission.service';
import { PubSubEvent } from '../core/config/redis';
import { calculatePnL as calcPnL } from '../utils/p1xelScore';
import { sendNotificationEvent } from '../features/notification/notification.queue';
import { getCurrentPrice } from '../features/leverage/data-provider/grid-feed.service';

type Deps = {
  prisma: any;
  logger: any;
  publisher: any;
  subscriber: any;
};

const GRID_STREAM_ENABLED = process.env.GRID_STREAM_ENABLED !== 'false';
const POLL_INTERVAL_MS = Number(process.env.GRID_POLL_INTERVAL_MS || 5000);

export const ACTIVE_MISSION_WORKER_HEARTBEAT_KEY =
  'health:heartbeat:activeMissionWorker';
const HEARTBEAT_TTL_SEC = 10;

export class ActiveMissionWorker {
  private prisma;
  private logger;
  private pub;
  private sub;
  private started = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private unsubMissionChange: (() => Promise<void>) | null = null;

  private openMissions = new Map<string, ActiveMission[]>();
  private lastPnlByMission = new Map<string, string>();
  private lastProjectedByUser = new Map<string, string>();
  private lastPriceBySymbol = new Map<string, Decimal>();
  private closingSet = new Set<string>();

  private readonly PNL_UPDATE_CHANNEL = 'pcs:update';
  private readonly POS_CHANGE_CHANNEL = 'activeMissions:change';
  private readonly EQUITY_UPDATE_CHANNEL = 'equity:update';

  constructor({ prisma, logger, publisher, subscriber }: Deps) {
    this.prisma = prisma;
    this.logger = logger;
    this.pub = publisher;
    this.sub = subscriber;
  }

  public async start() {
    if (this.started) return;
    this.started = true;
    this.logger.info('[ActiveMissionWorker] starting...');

    await this.subscribeMissionChanges();
    await this.loadOpenMissions();
    if (!GRID_STREAM_ENABLED) {
      this.logger.warn('[ActiveMissionWorker] Grid stream disabled (GRID_STREAM_ENABLED=false)');
      return;
    }

    this.startPolling();

    process.once('SIGINT', () => this.stop());
    process.once('SIGTERM', () => this.stop());
  }

  public async stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[ActiveMissionWorker] stopping...');

    try {
      await this.unsubMissionChange?.();
    } catch {}
    this.unsubMissionChange = null;

    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    this.openMissions.clear();
    this.lastPnlByMission.clear();
    this.closingSet.clear();

    this.logger.info('[ActiveMissionWorker] stopped.');
  }

  // --- Redis subscribe ---
  private async subscribeMissionChanges() {
    const handler = async (raw: string) => {
      let evt: PubSubEvent<ActiveMission> | null = null;
      try {
        evt = JSON.parse(raw) as PubSubEvent<ActiveMission>;
      } catch {
        return;
      }
      if (!evt?.type || !evt?.payload) return;
      const pos = this.normalize(evt.payload);

      if (evt.type === 'CREATED' || evt.type === 'UPDATED') {
        this.upsertInCache(pos);
      } else if (evt.type === 'CLOSED') {
        this.removeFromCache(pos);
      }
    };

    await this.sub.subscribe(this.POS_CHANGE_CHANNEL, handler);
    this.unsubMissionChange = async () => {
      await this.sub.unsubscribe(this.POS_CHANGE_CHANNEL, handler);
    };
    this.logger.info(`[ActiveMissionWorker] subscribed: ${this.POS_CHANGE_CHANNEL}`);
  }

  // --- DB bootstrap ---
  private async loadOpenMissions(): Promise<string[]> {
    this.logger.info('[ActiveMissionWorker] loading open positions...');
    const rows: ActiveMission[] = await this.prisma.activeMission.findMany({ where: { status: 'OPEN' } });
    this.openMissions.clear();
    for (const pos of rows) {
      const sym = pos.symbol.toUpperCase();
      if (!this.openMissions.has(sym)) this.openMissions.set(sym, []);
      this.openMissions.get(sym)!.push(pos);
    }
    this.logger.info(`[ActiveMissionWorker] loaded ${rows.length} positions`);
    return Array.from(this.openMissions.keys());
  }

  // --- Grid Feed polling ---
  private startPolling() {
    this.logger.info(`[ActiveMissionWorker] polling started (${POLL_INTERVAL_MS}ms interval)`);
    this.pollTimer = setInterval(() => this.pollPrices(), POLL_INTERVAL_MS);
    this.pollTimer.unref?.();
  }

  private async pollPrices() {
    if (!this.started) return;

    // Liveness heartbeat — refreshed every poll cycle (TTL 10s). `/health`
    // reads this key to detect a dead worker process.
    this.pub
      .setEx(
        ACTIVE_MISSION_WORKER_HEARTBEAT_KEY,
        HEARTBEAT_TTL_SEC,
        Date.now().toString(),
      )
      .catch((err: unknown) =>
        this.logger.error('[ActiveMissionWorker] heartbeat failed', {
          err: String(err),
        }),
      );

    const symbols = Array.from(this.openMissions.keys());
    if (!symbols.length) {
      return;
    }

    for (const symbol of symbols) {
      try {
        const mid = await getCurrentPrice(symbol);
        // FIX (audit MEDIUM): tick-başına INFO spam → debug seviyesine indirildi.
        this.logger.debug(`[ActiveMissionWorker] poll ${symbol} price=${mid.toFixed(2)}`);
        this.handlePriceUpdate(symbol, mid);
      } catch (e) {
        this.logger.error('[ActiveMissionWorker] pollPrices error', { symbol, err: String(e) });
      }
    }
  }

  // --- Cache ops ---
  private upsertInCache(pos: ActiveMission) {
    const position = this.decimalize(pos);
    const sym = position.symbol.toUpperCase();
    const list = (this.openMissions.get(sym) ?? []).filter(p => p.id !== position.id);
    if (position.status === 'OPEN') list.push(position as any);
    if (list.length) {
      this.openMissions.set(sym, list);
    } else {
      this.removeFromCache(position);
    }
  }

  private removeFromCache(pos: ActiveMission) {
    const sym = String(pos.symbol).toUpperCase();
    const cur = this.openMissions.get(sym);
    if (!cur) return;
    const next = cur.filter(p => p.id !== pos.id);
    if (next.length) {
      this.openMissions.set(sym, next);
    } else {
      this.openMissions.delete(sym);
    }
  }

  // --- Price handler ---
  private async handlePriceUpdate(symbol: string, mid: Decimal) {
    try {
      this.lastPriceBySymbol.set(symbol, mid);

      const positions = this.openMissions.get(symbol);
      if (!positions?.length) return;

      const affectedUsers = new Set<string>();

      for (const pos of positions) {
        const pnl = this.calculatePnL(pos, mid);
        const changed = this.pnlChanged(pos.id, pnl);
        // FIX (audit MEDIUM): pozisyon-başına-tick INFO spam → debug.
        this.logger.debug(`[ActiveMissionWorker] pnl calc: pos=${pos.id.slice(0,8)} pnl=${pnl.toFixed(2)} changed=${changed}`);

        if (changed) {
          const payload = {
            positionId: pos.id,
            userId: pos.userId,
            pcs: pnl.toFixed(2),
          };
          affectedUsers.add(pos.userId);

          const evt: PubSubEvent<typeof payload> = {
            version: 'v1',
            type: 'PNL_UPDATE',
            payload,
            meta: { ts: new Date().toISOString(), source: 'position-worker' },
          };

          const msg = JSON.stringify(evt);
          // FIX (audit MEDIUM): channel-mismatch debugging'inden kalan pub.isOpen/isReady
          // INFO log'u kaldırıldı (likidasyon fix landed); publish sayacı debug'a indirildi.
          try {
            const receivers = await this.pub.publish(this.PNL_UPDATE_CHANNEL, msg);
            this.logger.debug(`[ActiveMissionWorker] pnl published to ${receivers} subscribers`);
          } catch (err: any) {
            this.logger.error('pnl.update.publish_failed', { positionId: pos.id, err: String(err) });
          }
        }

        if (pnl.isNegative() && pnl.abs().gte(new Decimal(pos.baseEnergy))) {
          void this.safeClose(pos, mid, 'LIQUIDATION');
          continue;
        }

        // SL/TP removed — only liquidation remains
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
      this.logger.error('[ActiveMissionWorker] handlePriceMessage error', e);
    }
  }

  // --- Helpers ---
  private pnlChanged(id: string, pnl: Decimal) {
    const next = pnl.toFixed(2);
    const prev = this.lastPnlByMission.get(id);
    if (prev === next) return false;
    this.lastPnlByMission.set(id, next);
    return true;
  }

  private async safeClose(pos: ActiveMission, price: Decimal, reason: ActiveMissionCloseReason) {
    if (this.closingSet.has(pos.id)) return;
    this.closingSet.add(pos.id);
    try {
      await closeActiveMission({
        positionId: pos.id,
        userId: (pos as any).userId,
        closePrice: price.toString(),
        closeReason: reason,
      });
      if (reason === 'LIQUIDATION') {
        void sendNotificationEvent({
          userId: (pos as any).userId,
          topic: NotificationTopic.TRADE,
          templateKey: 'mission_failed',
          data: { symbol: pos.symbol, path: 'market' },
        });
      }
    } catch (e) {
      this.logger.error(`[ActiveMissionWorker] closeActiveMission failed ${pos.id}`, e);
    } finally {
      const timer = setTimeout(() => this.closingSet.delete(pos.id), 5000);
      timer.unref?.();
    }
  }

  private calculatePnL(pos: ActiveMission, mid: Decimal): Decimal {
    try {
      return calcPnL(pos, mid);
    } catch (e) {
      this.logger.error('[ActiveMissionWorker] calculatePnL failed', { id: pos.id, err: String(e) });
      return new Decimal(0);
    }
  }

  private decimalize(p: any) {
    return {
      ...p,
      symbol: String(p.symbol).toUpperCase(),
      deploymentIndex: new Decimal(p.deploymentIndex),
      baseEnergy: new Decimal(p.baseEnergy),
    };
  }

  private normalize(p: any) {
    return { ...p, symbol: String(p.symbol).toUpperCase() } as ActiveMission;
  }

  private async publishProjected(userId: string) {
    // collect all open positions for this user
    const userPositions: ActiveMission[] = [];
    for (const list of this.openMissions.values()) {
      for (const p of list) {
        if (p.userId === userId) userPositions.push(p);
      }
    }

    // fetch memoryCore
    const memoryCore = await this.prisma.memoryCore.findUnique({
      where: { userId },
      include: { poolBalances: true },
    });
    if (!memoryCore) return;

    let unrealized = new Decimal(0);
    let totalMargin = new Decimal(0);
    for (const pos of userPositions) {
      const price = this.lastPriceBySymbol.get(pos.symbol.toUpperCase());
      if (!price) continue;
      const pnl = this.calculatePnL(pos, price);
      unrealized = unrealized.plus(pnl);
      totalMargin = totalMargin.plus(new Decimal(pos.baseEnergy));
    }

    const balanceP1x = memoryCore.poolBalances.reduce(
      (sum: Decimal, pb: { p1xBalance: Decimal }) => sum.plus(pb.p1xBalance),
      new Decimal(0),
    );
    const reservedP1x = memoryCore.poolBalances.reduce(
      (sum: Decimal, pb: { p1xReserved: Decimal }) => sum.plus(pb.p1xReserved),
      new Decimal(0),
    );
    const projected = balanceP1x.plus(totalMargin).plus(unrealized);

    const next = projected.toFixed(2);
    const prev = this.lastProjectedByUser.get(userId);
    if (prev === next) return;
    this.lastProjectedByUser.set(userId, next);

    const payload = {
      userId,
      balanceP1x: balanceP1x.toFixed(2),
      reservedP1x: reservedP1x.toFixed(2),
      baseEnergy: totalMargin.toFixed(2),
      pendingCraftP1x: unrealized.toFixed(2),
      projectedP1x: next,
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
