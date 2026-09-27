/**
 * OPERATÖR ARACI — teminatı tükenmiş OPEN pozisyonları TOPLU likide eder.
 *
 *   npx ts-node src/scripts/liquidate-underwater-positions.ts          # dry-run
 *   npx ts-node src/scripts/liquidate-underwater-positions.ts --apply  # uygular
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * ⚠  BU ARAÇ GÖZLEM PENCERESİNİ (LIQUIDATION_OBSERVE_ONLY_MS) ATLAR.
 *    ÖNCE ÇALIŞTIR:  npx tsx scripts/audit-underwater-positions.ts
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ÜÇÜNCÜ LİKİDASYON YOLU (denetim bulgusu 2026-08-03, M1)
 *
 * Bu script `closeReason = LIQUIDATION` üretir, yani `liquidation.watcher` ve
 * `activeMission.worker` ile AYNI sonucu doğuran ÜÇÜNCÜ bir yoldur. Eskiden
 * eşiği KENDİ ham karşılaştırmasıyla belirliyordu:
 *     if (!pnl.isNegative()) continue;
 *     if (pnl.abs().lt(pos.baseEnergy)) continue;   // ham eşik — TERS BİÇİM
 * Bu, `liquidation.safety.isPastLiquidationThreshold`'dan geçmiyordu; eşik
 * ileride değişse bu dosya sessizce ESKİ eşikte kalırdı. Artık karar TEK karar
 * noktasından okunur (aşağıda `isPastLiquidationThreshold`), yani eşik üç yolda
 * da aynıdır.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * PENCERE KARARI: BU YOL GÖZLEM PENCERESİNE TABİ DEĞİLDİR — GEREKÇE
 *
 * 1) PENCERE, TEK SEFERLİK BİR SÜREÇTE ANLAMSIZDIR. Pencere "süreç boot'undan
 *    sonraki ilk N ms" demektir ve sürekli çalışan (watcher/worker) süreçlerde
 *    ilk fiyat tick'inin yığın likidasyonunu önlemek için vardır. Bu script
 *    saniyeler içinde başlayıp biter: `beginObserveWindow()` çağırsaydı pencere
 *    HER ÇALIŞTIRMADA açık olurdu ⇒ `--apply` hiçbir zaman hiçbir şey kapatmaz,
 *    araç sessizce ölü olurdu. Sessizce hiçbir şey yapmayan bir likidasyon
 *    aracı, açıkça pencereyi atlayandan DAHA tehlikelidir.
 * 2) PENCERENİN KORUDUĞU ŞEY BURADA ZATEN YOK. Pencere, OTOMATİK bir yolun
 *    operatör farkında olmadan yığın kapatmasını önler. Burada tetikleyen
 *    operatörün kendisidir; varsayılan mod dry-run'dır ve `--apply` bilinçli
 *    bir karardır.
 * 3) BUNUN KARŞILIĞINDA ZORUNLU AKIŞ: önce salt-okunur denetim
 *    (`scripts/audit-underwater-positions.ts`) — kaç pozisyon, kaç kullanıcı,
 *    ne kadar teminat. Bu script çalışırken de aynı uyarıyı EKRANA basar.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * FİYAT KAYNAĞI (denetim bulgusu 2026-08-03, M3)
 *
 * Eskiden fiyat `grid-feed.getCurrentPrice` ile okunuyordu. O fonksiyon Redis
 * boşsa SABİT FALLBACK_PRICES döner (BTC = 50000): grafik için tolere edilebilir,
 * likidasyon için ölümcül — uydurma fiyatla gerçek pozisyon kapatılırdı.
 * Ayrıca script Redis'e HİÇ bağlanmıyordu, bu yüzden pratikte her sembol için
 * "price unavailable" deyip hiçbir şey yapmıyordu (sessiz ölü araç).
 * Artık fiyat, canlı likidasyonun kaynağından okunur
 * (`liquidation-price-source`: önce `market:price_update` akışı — watcher'ın
 * gördüğü kanal — yoksa `proxy:price:*` cache) ve kaynak künyesi ekrana basılır.
 * Fiyatı olmayan sembol ATLANIR; uydurma fiyat YOK.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * GÜVENLİK: kapatma `closeActiveMission` üzerinden yapılır — servis LIQUIDATION
 * kapanışında `finalPnl = max(finalPnl, -baseEnergy)` ve
 * `refund = max(0, baseEnergy + finalPnl)` uygular; kullanıcı bakiyesi negatife
 * düşmez.
 */
import '../core/config/env'; // ORTAM İLK — redis.ts REDIS_URL'i .env'den görsün (2026-09-27)
import prisma from '../core/config/db';
import { ActiveMissionStatus, ActiveMissionCloseReason } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import redisClient, { initRedis, subscriber } from '../core/config/redis';
import { calculatePnL } from '../utils/p1xelScore';
import { closeActiveMission } from '../features/leverage/activeMission/activeMission.service';
import { isPastLiquidationThreshold } from '../features/leverage/activeMission/liquidation.safety';
import {
  ResolvedPrice,
  baseOf,
  collectLiveStreamPrices,
  readProxyCachePrices,
  resolvePrice,
  summarizePriceSources,
} from '../features/leverage/activeMission/liquidation-price-source';

const apply = process.argv.includes('--apply');

/** Canlı akışı dinleme süresi (ms). Binance flush cadence'i 500 ms. */
const listenArg = process.argv.indexOf('--listen');
const LISTEN_MS =
  listenArg > -1 ? Math.max(0, parseInt(process.argv[listenArg + 1] ?? '3000', 10)) : 3000;

function printWindowBypassWarning() {
  console.log('┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
  console.log('┃ ⚠  BU ARAÇ GÖZLEM PENCERESİNİ ATLAR                             ┃');
  console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛');
  console.log(' LIQUIDATION_OBSERVE_ONLY_MS penceresi yalnız sürekli çalışan yollara');
  console.log(' (liquidation.watcher + activeMission.worker) uygulanır. Tek seferlik');
  console.log(' bu süreçte pencere HER ÇALIŞTIRMADA açık olurdu ⇒ araç sessizce ölü');
  console.log(' kalırdı. Gerekçe: dosya başlığı "PENCERE KARARI".');
  console.log(' ÖNCE ÇALIŞTIR: npx tsx scripts/audit-underwater-positions.ts');
  console.log(' (eşik AYNIDIR: karar liquidation.safety.isPastLiquidationThreshold)');
  console.log('');
}

async function main() {
  printWindowBypassWarning();
  console.log(`🔎 OPEN pozisyon taraması (mod: ${apply ? 'APPLY' : 'DRY-RUN'})\n`);

  await initRedis();

  const open = await prisma.activeMission.findMany({
    where: { status: ActiveMissionStatus.OPEN },
  });
  console.log(`Found ${open.length} open position(s).\n`);
  if (!open.length) return;

  // Fiyat: ÖNCE canlı likidasyon kaynağı (watcher'ın kanalı), yoksa cache.
  const bases = Array.from(
    new Set(open.map(p => baseOf(p.symbol)).filter((b): b is string => !!b)),
  );
  const live = await collectLiveStreamPrices({ subscriber, listenMs: LISTEN_MS });
  const cache = await readProxyCachePrices({ client: redisClient, bases });

  const resolved: ResolvedPrice[] = [];
  const missingBases: string[] = [];
  for (const base of bases) {
    const r = resolvePrice(base, live.prices.get(base) ?? null, cache.get(base) ?? null);
    if (r) resolved.push(r);
    else missingBases.push(base);
  }
  const priceReport = summarizePriceSources({ resolved, missingBases });
  const priceByBase = new Map(resolved.map(r => [r.base, r.price]));

  console.log(` FİYAT KAYNAĞI (canlı akış dinleme: ${LISTEN_MS} ms, ${live.ticks} tick)`);
  for (const r of resolved) {
    const dev = r.deviationPct === null ? 'ölçülemedi' : `${r.deviationPct.toFixed(4)}%`;
    console.log(
      `  📊 ${r.base.padEnd(4)} $${r.price.toFixed(2).padStart(12)}  kaynak=${r.source.padEnd(12)}` +
        `  cache↔live sapma=${dev}`,
    );
  }
  if (missingBases.length) {
    console.log(`  ⚠️  fiyatı YOK (atlanacak): ${missingBases.join(', ')}`);
  }
  // Uyarı yalnız GERÇEKTEN cache'e düşüldüyse; fiyatı hiç olmayan tabanlar
  // zaten yukarıda ayrıca listelendi.
  if (priceReport.cacheBases > 0) {
    console.log('  ⚠️  ÖLÇÜM CANLI LİKİDASYON KAYNAĞIYLA BİREBİR AYNI DEĞİL —');
    console.log('      bazı fiyatlar `proxy:price:*` cache\'inden okundu (watcher');
    console.log('      `market:price_update` akışını kullanır). Rakamlar YAKLAŞIKTIR.');
  }
  if (!priceReport.deviationOk) {
    console.log(
      `  ⚠️  İKİ KAYNAK ARASINDA SAPMA: |%${priceReport.maxAbsDeviationPct}| — kapatma fiyatı tartışmalı, DURDUR.`,
    );
  }
  console.log('');

  const underwater: Array<{
    id: string;
    userId: string;
    symbol: string;
    side: string;
    powerMultiplier: string;
    baseEnergy: Decimal;
    deploymentIndex: Decimal;
    currentPrice: Decimal;
    pnl: Decimal;
    pnlPct: Decimal;
  }> = [];

  let unmeasured = 0;
  for (const pos of open) {
    const base = baseOf(pos.symbol);
    const px = base ? priceByBase.get(base) : undefined;
    if (!px) {
      unmeasured++;
      continue;
    }
    const pnl = calculatePnL(pos, px);
    // TEK KARAR NOKTASI — ham eşik karşılaştırması YASAK (bkz. liquidation.safety).
    if (!isPastLiquidationThreshold(pnl, new Decimal(pos.baseEnergy))) continue;
    const pnlPct = pos.baseEnergy.gt(0) ? pnl.div(pos.baseEnergy).mul(100) : new Decimal(0);
    underwater.push({
      id: pos.id,
      userId: pos.userId,
      symbol: pos.symbol.toUpperCase(),
      side: String(pos.side),
      powerMultiplier: String(pos.powerMultiplier),
      baseEnergy: pos.baseEnergy,
      deploymentIndex: pos.deploymentIndex,
      currentPrice: px,
      pnl,
      pnlPct,
    });
  }

  if (unmeasured) {
    console.log(`ℹ️  ${unmeasured} pozisyon ÖLÇÜLEMEDİ (fiyat yok) — sağlıklı SAYILMADI, atlandı.\n`);
  }

  if (!underwater.length) {
    console.log('✅ Eşiği aşan pozisyon yok.\n');
    return;
  }

  console.log(`🚨 ${underwater.length} pozisyon eşiği aştı (|PnL| >= baseEnergy × 1,0):\n`);
  for (const u of underwater) {
    console.log(
      `  • ${u.id.slice(0, 8)}  user=${u.userId.slice(0, 8)}  ${u.symbol} ${u.side} ${u.powerMultiplier}x  ` +
        `entry=$${u.deploymentIndex.toFixed(2)} now=$${u.currentPrice.toFixed(2)}  ` +
        `margin=${u.baseEnergy.toFixed(2)}  pnl=${u.pnl.toFixed(2)} (${u.pnlPct.toFixed(1)}%)`,
    );
  }
  console.log('');

  if (!apply) {
    console.log('ℹ️  Dry-run. Uygulamak için --apply.\n');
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
    } catch (err) {
      fail++;
      console.log(`  ❌ ${u.id.slice(0, 8)} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  console.log(`\n📋 Done: ${ok} liquidated, ${fail} failed.\n`);
}

main()
  .catch(err => {
    console.error('Script failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    for (const client of [subscriber, redisClient]) {
      try {
        await client.quit();
      } catch {
        /* zaten kapalı */
      }
    }
    process.exit();
  });
