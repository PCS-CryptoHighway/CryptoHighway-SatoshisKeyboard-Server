import {
  ActiveMission,
  ActiveMissionCloseReason,
  ActiveMissionStatus,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { publisher, PubSubEvent, subscriber } from '../../../core/config/redis';
import { calculatePnL } from '../../../utils/p1xelScore';
import { closeActiveMission } from './activeMission.service';

const POS_CHANGE_CHANNEL = 'activeMissions:change';
const PRICE_UPDATE_CHANNEL = 'market:price_update';

export const LIQUIDATION_WATCHER_HEARTBEAT_KEY =
  'health:heartbeat:liquidationWatcher';
const HEARTBEAT_TTL_SEC = 10;

const QUOTE_SUFFIXES = ['USDT', 'USD', 'P1X'] as const;

function baseOf(symbol: string): string | null {
  const sym = symbol.toUpperCase();
  for (const q of QUOTE_SUFFIXES) {
    if (sym.endsWith(q)) return sym.slice(0, -q.length);
  }
  return null;
}

class LiquidationWatcher {
  private started = false;
  private byBase = new Map<string, ActiveMission[]>();
  private closing = new Set<string>();

  async start() {
    if (this.started) return;
    this.started = true;

    await this.loadOpenMissions();

    await subscriber.subscribe(POS_CHANGE_CHANNEL, raw =>
      this.onMissionChange(raw),
    );
    await subscriber.subscribe(PRICE_UPDATE_CHANNEL, raw =>
      this.onPriceUpdate(raw),
    );

    logger.info(
      `[LiquidationWatcher] started — tracking ${this.totalCount()} open positions across ${this.byBase.size} base symbols`,
    );
  }

  private async loadOpenMissions() {
    const rows = await prisma.activeMission.findMany({
      where: { status: ActiveMissionStatus.OPEN },
    });
    this.byBase.clear();
    for (const pos of rows) {
      const base = baseOf(pos.symbol);
      if (!base) continue;
      const list = this.byBase.get(base) ?? [];
      list.push(pos);
      this.byBase.set(base, list);
    }
  }

  private onMissionChange(raw: string) {
    let evt: PubSubEvent<ActiveMission> | null = null;
    try {
      evt = JSON.parse(raw) as PubSubEvent<ActiveMission>;
    } catch {
      return;
    }
    if (!evt?.type || !evt?.payload) return;
    const pos = evt.payload;
    const base = baseOf(pos.symbol);
    if (!base) return;

    const cur = this.byBase.get(base) ?? [];
    const without = cur.filter(p => p.id !== pos.id);

    if (
      (evt.type === 'CREATED' || evt.type === 'UPDATED') &&
      pos.status === ActiveMissionStatus.OPEN
    ) {
      without.push(pos);
    }

    if (without.length) this.byBase.set(base, without);
    else this.byBase.delete(base);
  }

  private async onPriceUpdate(raw: string) {
    // Heartbeat first — proves watcher is consuming the price stream.
    publisher
      .setEx(
        LIQUIDATION_WATCHER_HEARTBEAT_KEY,
        HEARTBEAT_TTL_SEC,
        Date.now().toString(),
      )
      .catch(err =>
        logger.error('[LiquidationWatcher] heartbeat failed', {
          err: String(err),
        }),
      );

    let evt: PubSubEvent<{ prices: Record<string, number> }> | null = null;
    try {
      evt = JSON.parse(raw) as PubSubEvent<{ prices: Record<string, number> }>;
    } catch {
      return;
    }
    const prices = evt?.payload?.prices;
    if (!prices) return;

    for (const [baseRaw, priceNum] of Object.entries(prices)) {
      const base = baseRaw.toUpperCase();
      const positions = this.byBase.get(base);
      if (!positions?.length) continue;
      if (!Number.isFinite(priceNum) || priceNum <= 0) continue;
      const price = new Decimal(priceNum);

      for (const pos of positions) {
        if (this.closing.has(pos.id)) continue;
        let pnl: Decimal;
        try {
          pnl = calculatePnL(pos, price);
        } catch (err) {
          logger.error('[LiquidationWatcher] pnl calc failed', {
            positionId: pos.id,
            err: String(err),
          });
          continue;
        }
        if (!pnl.isNegative()) continue;
        // RDL §liquidation epsilon (2026-05-10) — Mevcut threshold pos.baseEnergy
        // ile tam eşit olduğunda tetikliyordu; -99.5% gibi sınır-ı bir tick
        // önce window'da liquidate ETMEDIĞI durumlar (off-by-one) gözlemlendi.
        // %0.5 buffer (margin call davranışı): -99.5%'ten itibaren liquidate.
        // Buffer çok küçük (gerçek user impact'i minimal), ama deterministic
        // window kapanması garantili.
        const liquidationThreshold = new Decimal(pos.baseEnergy).mul(0.995);
        if (pnl.abs().lt(liquidationThreshold)) continue;

        this.closing.add(pos.id);
        void this.safeClose(pos, price);
      }
    }
  }

  private async safeClose(pos: ActiveMission, price: Decimal) {
    try {
      await closeActiveMission({
        positionId: pos.id,
        userId: pos.userId,
        closePrice: price.toString(),
        closeReason: ActiveMissionCloseReason.LIQUIDATION,
      });
      logger.warn(
        `[LiquidationWatcher] LIQUIDATED ${pos.id.slice(0, 8)} ${pos.symbol} @ ${price.toFixed(2)}`,
      );
    } catch (err) {
      logger.error('[LiquidationWatcher] close failed', {
        positionId: pos.id,
        err: String(err),
      });
    } finally {
      const t = setTimeout(() => this.closing.delete(pos.id), 5000);
      t.unref?.();
    }
  }

  private totalCount() {
    let n = 0;
    this.byBase.forEach(list => {
      n += list.length;
    });
    return n;
  }
}

export const liquidationWatcher = new LiquidationWatcher();
export const startLiquidationWatcher = () => liquidationWatcher.start();
