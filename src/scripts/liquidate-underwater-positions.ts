/**
 * One-time / on-demand script: scan every OPEN position and liquidate
 * those whose unrealized PnL has already exhausted the deposited margin
 * (|PnL| >= baseEnergy). Uses the same `closeActiveMission` service as the
 * worker, with closeReason = LIQUIDATION — the service floors PnL at
 * -baseEnergy so user balances cannot go negative.
 *
 * Usage:
 *   npx ts-node src/scripts/liquidate-underwater-positions.ts          # dry-run
 *   npx ts-node src/scripts/liquidate-underwater-positions.ts --apply  # execute
 */
import prisma from '../core/config/db';
import { ActiveMissionStatus, ActiveMissionCloseReason } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { getCurrentPrice } from '../features/leverage/data-provider/grid-feed.service';
import { calculatePnL } from '../utils/p1xelScore';
import { closeActiveMission } from '../features/leverage/activeMission/activeMission.service';

const apply = process.argv.includes('--apply');

async function main() {
  console.log(`\n🔎 Scanning OPEN positions for margin exhaustion (mode: ${apply ? 'APPLY' : 'DRY-RUN'})\n`);

  const open = await prisma.activeMission.findMany({
    where: { status: ActiveMissionStatus.OPEN },
  });
  console.log(`Found ${open.length} open position(s).\n`);
  if (!open.length) return;

  const symbols = Array.from(new Set(open.map(p => p.symbol.toUpperCase())));
  const priceBySymbol = new Map<string, Decimal>();
  for (const sym of symbols) {
    try {
      const px = await getCurrentPrice(sym);
      priceBySymbol.set(sym, px);
      console.log(`  📊 ${sym}: $${px.toFixed(2)}`);
    } catch (err: any) {
      console.log(`  ⚠️  ${sym}: price unavailable — positions on this symbol will be skipped (${err?.message ?? err})`);
    }
  }
  console.log('');

  const underwater: Array<{
    id: string;
    userId: string;
    symbol: string;
    side: string;
    powerMultiplier: number;
    baseEnergy: Decimal;
    deploymentIndex: Decimal;
    currentPrice: Decimal;
    pnl: Decimal;
    pnlPct: Decimal;
  }> = [];

  for (const pos of open) {
    const sym = pos.symbol.toUpperCase();
    const px = priceBySymbol.get(sym);
    if (!px) continue;
    const pnl = calculatePnL(pos, px);
    if (!pnl.isNegative()) continue;
    if (pnl.abs().lt(pos.baseEnergy)) continue;
    const pnlPct = pos.baseEnergy.gt(0) ? pnl.div(pos.baseEnergy).mul(100) : new Decimal(0);
    underwater.push({
      id: pos.id,
      userId: pos.userId,
      symbol: sym,
      side: pos.side,
      powerMultiplier: pos.powerMultiplier,
      baseEnergy: pos.baseEnergy,
      deploymentIndex: pos.deploymentIndex,
      currentPrice: px,
      pnl,
      pnlPct,
    });
  }

  if (!underwater.length) {
    console.log('✅ No underwater positions found.\n');
    return;
  }

  console.log(`🚨 ${underwater.length} underwater position(s) (|PnL| >= baseEnergy):\n`);
  for (const u of underwater) {
    console.log(
      `  • ${u.id.slice(0, 8)}  user=${u.userId.slice(0, 8)}  ${u.symbol} ${u.side} ${u.powerMultiplier}x  ` +
      `entry=$${u.deploymentIndex.toFixed(2)} now=$${u.currentPrice.toFixed(2)}  ` +
      `margin=${u.baseEnergy.toFixed(2)}  pnl=${u.pnl.toFixed(2)} (${u.pnlPct.toFixed(1)}%)`,
    );
  }
  console.log('');

  if (!apply) {
    console.log('ℹ️  Dry-run only. Re-run with --apply to liquidate.\n');
    return;
  }

  let ok = 0;
  let fail = 0;
  for (const u of underwater) {
    try {
      await closeActiveMission({
        positionId: u.id,
        userId: u.userId,
        closePrice: u.currentPrice.toString(),
        closeReason: ActiveMissionCloseReason.LIQUIDATION,
      });
      ok++;
      console.log(`  ✅ liquidated ${u.id.slice(0, 8)} (${u.symbol} ${u.pnlPct.toFixed(1)}%)`);
    } catch (err: any) {
      fail++;
      console.log(`  ❌ ${u.id.slice(0, 8)} failed: ${err?.message ?? err}`);
    }
  }

  console.log(`\n📋 Done: ${ok} liquidated, ${fail} failed.\n`);
}

main()
  .catch(err => {
    console.error('Script failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
