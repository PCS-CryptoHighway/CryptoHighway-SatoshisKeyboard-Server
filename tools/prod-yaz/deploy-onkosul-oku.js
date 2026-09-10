// SALT-OKUR — deploy ÖN KOŞUL sayıları (scripts/audit-underwater-positions.ts + audit-harvested-open-positions.ts'in
// prod dist modülleriyle aynası). Hiçbir satır değişmez; publish yok; yalnız findMany + fiyat okuması.
const R = '/home/ubuntu/CryptoHighwayServer/dist/';
const prisma = require(R + 'core/config/db').default;
const { calculatePnL } = require(R + 'utils/p1xelScore');
const { getQuotedPrice } = require(R + 'features/leverage/data-provider/grid-feed.service');
const L = require(R + 'features/leverage/activeMission/liquidation.safety');
const { initRedis } = require(R + 'core/config/redis');
const { Decimal } = require('/home/ubuntu/CryptoHighwayServer/node_modules/@prisma/client/runtime/library');
(async () => {
  await initRedis();
  const open = await prisma.activeMission.findMany({ where: { status: 'OPEN' } });
  const syms = [...new Set(open.map(p => p.symbol))];
  const prices = new Map(); const src = {};
  for (const s of syms) { try { const q = await getQuotedPrice(s); prices.set(s, q.price); src[q.source] = (src[q.source] || 0) + 1; } catch (e) { src.HATA = (src.HATA || 0) + 1; } }
  let measured = 0, pastNow = 0, pastPrev = 0, noPrice = 0; const worst = [];
  for (const p of open) {
    const price = prices.get(p.symbol); if (!price) { noPrice++; continue; }
    let pnl; try { pnl = calculatePnL(p, price); } catch (e) { noPrice++; continue; }
    measured++; const be = new Decimal(p.baseEnergy);
    if (L.isPastLiquidationThreshold(pnl, be, L.LIQUIDATION_THRESHOLD_RATIO)) pastNow++;
    if (L.isPastLiquidationThreshold(pnl, be, L.PREVIOUS_WATCHER_THRESHOLD_RATIO)) pastPrev++;
    worst.push(be.isZero() ? 0 : pnl.neg().div(be).times(100).toNumber());
  }
  worst.sort((a, b) => b - a);
  console.log('SUALTI', JSON.stringify({ open: open.length, measured, noPrice, pastNow, pastPrev, ratioNow: L.LIQUIDATION_THRESHOLD_RATIO, ratioPrev: L.PREVIOUS_WATCHER_THRESHOLD_RATIO, priceSources: src, worstLossPct: worst.slice(0, 5).map(x => x.toFixed(1)) }));
  const harv = await prisma.activeMission.findMany({ where: { status: 'OPEN', actioned: true, settledP1x: new Decimal(0) } });
  let ceiling = new Decimal(0), miss = 0; const users = new Set();
  for (const p of harv) {
    users.add(p.userId);
    let price = prices.get(p.symbol) || null;
    if (!price) { try { price = (await getQuotedPrice(p.symbol)).price; } catch (e) { price = null; } }
    if (!price) { miss++; continue; }
    ceiling = ceiling.plus(Decimal.max(new Decimal(0), calculatePnL(p, price)));
  }
  console.log('HARVEST', JSON.stringify({ legacyHarvested: harv.length, affectedUsers: users.size, priceMissing: miss, estimatedCeiling: ceiling.toFixed(2) }));
  await prisma.$disconnect(); process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
