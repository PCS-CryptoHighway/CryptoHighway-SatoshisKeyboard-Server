import crypto from 'crypto';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { getCurrentPrice } from '../leverage/data-provider/grid-feed.service';
import { getMemoryCoreByUserId } from '../memoryCore/memoryCore.service';
import {
  DeploymentSource,
  ActiveMissionStatus,
  Prisma,
  Mission,
  MissionAsset,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { NAKIT_SEMBOLU } from './intel-panel.dogrula';

/**
 * #480 (2026-11-23) — NAKİT SATIRI POZİSYON DEĞİLDİR.
 *
 * Kusur (ölçüldü, yerel API günlüğü 11-23 03:07:34): panelin «Hepsini sat» biçimi
 * tek satır `USDT %100` yazar (`intel-panel.html.ts:169`: «sunucu bunu satış sinyali
 * sayar ve açık sinyal pozisyonlarını kapatır»), ama bu küme yalnız `P1X`/`CASH`
 * tanıyordu ve süzgeç `normalizeTradingSymbol`dan SONRA koşuyordu: `USDT` →
 * `USDTUSD`, `CASH` → `CASHUSD` — ikisi de süzgeçten geçip emir olarak açılmaya
 * çalışıldı (`createOrder` → «Unknown symbol: USDTUSD»). Satış sinyali hiç satış
 * sayılmadı. 1.3'te de aynı süzgeç vardı (`ch-repos/CryptoHighwayServer`
 * `mission.cycle.service.ts:16,48`); panelin nakit sembolü `NAKIT_SEMBOLU`
 * (`intel-panel.dogrula.ts:30`) kümeye ve ham/normalize iki ölçeğe bağlandı.
 */
const CASH_SYMBOLS = new Set(['P1X', 'CASH', NAKIT_SEMBOLU]);

/** Ham (`USDT`) ya da normalize (`USDTUSD`) — iki ölçekte de nakit mi? */
export const nakitSembolMu = (symbol: string): boolean => {
  const s = symbol.toUpperCase().trim();
  return CASH_SYMBOLS.has(s) || (s.endsWith('USD') && CASH_SYMBOLS.has(s.slice(0, -3)));
};

const toInteger = (num: number) => Math.floor(num);

export type NormalizedAsset = {
  symbol: string;
  percentage: number;
};

export type SignalCycleWithAssets = Prisma.MissionCycleGetPayload<{
  include: { assets: true };
}>;

export type OpenSignalSessionWithCycle = Prisma.UserMissionSessionGetPayload<{
  include: { cycle: { include: { assets: true } } };
}>;

type MemoryCoreWithPools = Awaited<ReturnType<typeof getMemoryCoreByUserId>>;

export const normalizeTradingSymbol = (symbol: string) => {
  const s = symbol.toUpperCase().trim();
  if (s.endsWith('USD') || s.endsWith('P1X')) return s;
  return `${s}USD`;
};

export const normalizeSignalAssets = (assets: { symbol: string; percentage: number }[]): NormalizedAsset[] => {
  return assets
    .filter(asset => asset.percentage > 0)
    .map(asset => ({
      symbol: normalizeTradingSymbol(asset.symbol),
      percentage: asset.percentage,
    }))
    .filter(asset => !nakitSembolMu(asset.symbol));
};

export const buildSignalHash = (assets: NormalizedAsset[]) => {
  const canonical = [...assets]
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .map(a => `${a.symbol}:${a.percentage.toFixed(6)}`)
    .join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
};

/**
 * #484 (2026-11-26, alfa kararı (a)) — NAKİT PAYI NAKİTTE KALIR.
 *
 * Eskiden faktör her zaman `100 / toplam` idi: BTC 60 · USDT 40 sinyalinde nakit
 * satırı `normalizeSignalAssets` ile atılınca BTC 60 × (100/60) = %100'e büyüyordu;
 * sinyalin %40 nakit sözü sessizce kayboluyor, oyuncu sinyalin istediği BTC
 * riskinin 1,67 katını alıyordu. Sinyal içeriğinin kendi dersi (Crypto Investing ·
 * Signal Execution Guides [150–180 sn]) pozisyon dışı payın nakitte durduğunu
 * söyler; KARAR 66 (a) veri sessizce kaybolmaz.
 *
 * Kural: toplam ≤ 100 → faktör 1 (yukarı büyütme YOK; aradaki pay havuzda P1X
 * olarak kalır). Toplam > 100 (eski/bozuk veri) → `100 / toplam` ile aşağı
 * indirilir. Barbell'in %10'u `usableBalance`ta zaten ayrılmıştır, aynen kalır.
 * Oyuncu dağıtımı (`uygulaOyuncuDagitimi`) aynı yoldan geçer: USDT kaydırıcısı
 * toplama sayılır, hedefe girmez → o pay da nakitte kalır.
 */
export const hedefOlcekFaktoru = (totalPercentage: number): number => {
  if (!(totalPercentage > 0)) return 0;
  return totalPercentage > 100 ? 100 / totalPercentage : 1;
};

export const buildTargetMargins = (usableBalance: number, assets: NormalizedAsset[]) => {
  const totalPercentage = assets.reduce((acc, curr) => acc + curr.percentage, 0);
  const normalizationFactor = hedefOlcekFaktoru(totalPercentage);

  const target = new Map<string, number>();
  for (const asset of assets) {
    const effectivePercentage = asset.percentage * normalizationFactor;
    const rawAllocation = usableBalance * (effectivePercentage / 100);
    const finalMarginUsd = toInteger(rawAllocation);
    if (finalMarginUsd >= 1) {
      target.set(asset.symbol, finalMarginUsd);
    }
  }

  return target;
};

export const sumMargins = (positions: { baseEnergy: Decimal }[]) => {
  return positions.reduce((sum, pos) => sum.plus(pos.baseEnergy), new Decimal(0));
};

export const getSignalPoolBalance = (memoryCore: MemoryCoreWithPools) => {
  return memoryCore.poolBalances.reduce((sum, pb) => sum.plus(pb.p1xBalance), new Decimal(0));
};

export const getPriceSafe = async (symbol: string) => {
  try {
    return await getCurrentPrice(symbol);
  } catch (error) {
    logger.warn('signal.price.snapshot.failed', { symbol, error });
    return new Decimal(0);
  }
};

export const fetchPriceMap = async (symbols: string[]) => {
  const unique = Array.from(new Set(symbols));
  const pairs = await Promise.all(
    unique.map(async symbol => {
      const price = await getPriceSafe(symbol);
      return [symbol, price] as const;
    }),
  );
  return new Map<string, Decimal>(pairs);
};

export const ensureSignalCycleForSignal = async (
  signal: Mission & { assets: MissionAsset[] },
): Promise<SignalCycleWithAssets> => {
  const normalizedAssets = normalizeSignalAssets(signal.assets);
  const signalHash = buildSignalHash(normalizedAssets);

  const openCycle = await prisma.missionCycle.findFirst({
    where: { status: 'OPEN' },
    include: { assets: true },
    orderBy: { startedAt: 'desc' },
  });

  if (openCycle && openCycle.signalHash === signalHash) {
    return openCycle;
  }

  const deploymentIndexMap = await fetchPriceMap(normalizedAssets.map(a => a.symbol));
  const exitPriceMap = openCycle
    ? await fetchPriceMap(openCycle.assets.map(asset => asset.symbol))
    : new Map<string, Decimal>();

  return prisma.$transaction(async tx => {
    if (openCycle) {
      await tx.missionCycle.update({
        where: { id: openCycle.id },
        data: {
          status: 'CLOSED',
          endedAt: signal.createdAt,
          endSignalId: signal.id,
        },
      });

      for (const asset of openCycle.assets) {
        const officialExitPrice = exitPriceMap.get(asset.symbol) ?? new Decimal(0);
        await tx.missionCycleAsset.update({
          where: { id: asset.id },
          data: { officialExitPrice },
        });
      }
    }

    return tx.missionCycle.create({
      data: {
        signalHash,
        missionId: signal.id,
        startSignalId: signal.id,
        startedAt: signal.createdAt,
        assets: {
          create: normalizedAssets.map(asset => ({
            symbol: asset.symbol,
            percentage: asset.percentage,
            officialEntryPrice: deploymentIndexMap.get(asset.symbol) ?? new Decimal(0),
          })),
        },
      },
      include: { assets: true },
    });
  });
};

export const ensureSignalCycleFromCurrentSignal = async (
  signal: Mission & { assets: MissionAsset[] },
): Promise<SignalCycleWithAssets> => {
  const openCycle = await prisma.missionCycle.findFirst({
    where: { status: 'OPEN' },
    include: { assets: true },
    orderBy: { startedAt: 'desc' },
  });
  if (openCycle) return openCycle;
  return ensureSignalCycleForSignal(signal);
};

export const addSnapshot = async (
  cycleId: string,
  signal: Mission & { assets: MissionAsset[] },
) => {
  const normalizedAssets = normalizeSignalAssets(signal.assets);
  return prisma.missionCycleSnapshot.create({
    data: {
      cycleId,
      assets: normalizedAssets.map(a => ({ symbol: a.symbol, percentage: a.percentage })),
      executeRules: signal.executeRules ?? undefined,
      warningLabel: signal.warningLabel,
      description: signal.description,
      marketTrend: signal.marketTrend,
      trendValue: signal.trendValue,
      mtpiValue: signal.mtpiValue,
      ltpiValue: signal.ltpiValue,
      executeCountAtSnapshot: signal.executeCount,
      reactionCountAtSnapshot: signal.reactionCount,
    },
  });
};

export const closeCycle = async (cycleId: string) => {
  const cycle = await prisma.missionCycle.findUnique({
    where: { id: cycleId },
    include: { assets: true },
  });
  if (!cycle || cycle.status === 'CLOSED') return cycle;

  const exitPriceMap = await fetchPriceMap(cycle.assets.map(a => a.symbol));

  const totalReturnPercent = cycle.assets.reduce((sum, asset) => {
    const exitPrice = exitPriceMap.get(asset.symbol);
    if (!exitPrice || asset.officialEntryPrice.lte(0)) return sum;
    const symbolPct = new Decimal(asset.percentage).div(100);
    const pctChange = exitPrice.minus(asset.officialEntryPrice).div(asset.officialEntryPrice);
    return sum.plus(symbolPct.mul(pctChange).mul(100));
  }, new Decimal(0));

  const durationMs = Date.now() - cycle.startedAt.getTime();
  const durationDays = Math.max(1, Math.ceil(durationMs / (1000 * 60 * 60 * 24)));

  return prisma.$transaction(async tx => {
    for (const asset of cycle.assets) {
      const officialExitPrice = exitPriceMap.get(asset.symbol) ?? new Decimal(0);
      await tx.missionCycleAsset.update({
        where: { id: asset.id },
        data: { officialExitPrice },
      });
    }

    return tx.missionCycle.update({
      where: { id: cycleId },
      data: {
        status: 'CLOSED',
        endedAt: new Date(),
        reasoning: cycle.reasoning,
        totalReturnPercent,
        durationDays,
      },
      include: { assets: true },
    });
  });
};

export const finalizeSession = async (session: OpenSignalSessionWithCycle) => {
  const closedMissions = await prisma.activeMission.findMany({
    where: {
      missionSessionId: session.id,
      status: ActiveMissionStatus.CLOSED,
      source: DeploymentSource.MISSION,
    },
  });

  const realizedCraftP1x = closedMissions.reduce((sum, pos) => sum.plus(pos.craftedP1x), new Decimal(0));

  const playerPnlPercent = session.contributionP1x.gt(0)
    ? realizedCraftP1x.div(session.contributionP1x).mul(100)
    : null;

  const officialPnlPercentValue = session.cycle.assets.reduce((sum, asset) => {
    if (!asset.officialExitPrice || asset.officialEntryPrice.lte(0)) return sum;
    const symbolPct = new Decimal(asset.percentage).div(100);
    const pctChange = asset.officialExitPrice.minus(asset.officialEntryPrice).div(asset.officialEntryPrice);
    return sum.plus(symbolPct.mul(pctChange).mul(100));
  }, new Decimal(0));

  return prisma.userMissionSession.update({
    where: { id: session.id },
    data: {
      status: 'CLOSED',
      playerExitAt: new Date(),
      officialExitAt: session.cycle.endedAt ?? new Date(),
      realizedCraftP1x,
      officialPnlPercent: session.cycle.endedAt ? officialPnlPercentValue : null,
      playerPnlPercent,
    },
  });
};

export const createSession = async (params: {
  userId: string;
  cycleId: string;
  cycleStartedAt: Date;
  signalId: string;
}) => {
  const now = new Date();
  return prisma.userMissionSession.create({
    data: {
      userId: params.userId,
      cycleId: params.cycleId,
      playerEntryAt: now,
      officialEntryAt: params.cycleStartedAt,
      lastSeenSignalId: params.signalId,
    },
  });
};

/**
 * BARBELL mode:  Signals use 90% of total capital (10% reserved for manual trading).
 * MISSION_FOLLOW: Signals use 100% of total capital (no manual trading allowed).
 */
const BARBELL_SIGNAL_RATIO = new Decimal(0.90);

/**
 * OYUNCU DAĞITIMI (2026-09-10) — cuzdan-havuz ① "boruyu bağla".
 *
 * Döngünün varlık listesini oyuncunun kaydırdığı yüzdelerle DEĞİŞTİRİR; sembol
 * kümesi ve toplam burada sınanır (şema yalnız biçime bakar):
 *   · sinyalde olmayan sembol      → 400 ALLOCATION_SYMBOL_UNKNOWN
 *   · aynı sembol iki kez          → 400 ALLOCATION_DUPLICATE
 *   · toplam 100 değil (±0.5)      → 400 ALLOCATION_TOTAL_NOT_100
 *   · dağıtımda anılmayan sembol   → %0 (oyuncu o varlığı BİLEREK dışarıda bıraktı)
 * Boş/undefined dağıtım = döngünün kendi yüzdeleri (eski davranış birebir).
 */
export type OyuncuDagitimi = { symbol: string; percentage: number }[];

export const uygulaOyuncuDagitimi = (
  cycleAssets: NormalizedAsset[],
  allocations: OyuncuDagitimi | undefined | null,
): NormalizedAsset[] => {
  if (!allocations || allocations.length === 0) return cycleAssets;
  // Sembol ölçeği: döngü `BTCUSD` saklar, istemci sinyalin ham `BTC`sini görür
  // (`getCurrentSignal` normalize etmez). İki taraf da aynı ölçeğe çekilir;
  // aksi hâlde her gerçek istek ALLOCATION_SYMBOL_UNKNOWN ile düşerdi.
  const olcek = (s: string) => normalizeTradingSymbol(s);
  const bilinen = new Set(cycleAssets.map(a => olcek(a.symbol)));
  const gorulen = new Set<string>();
  let toplam = 0;
  for (const a of allocations) {
    const sym = olcek(a.symbol);
    // #480: sinyalin nakit satırı (`USDT`) döngüde YOKTUR (normalize süzer) ama
    // istemci onu kaydırıcı olarak görür ve yollar. Nakit payı toplama sayılır,
    // pozisyona dönüşmez; tekrar kapısı ona da uygulanır.
    // #484: o pay `buildTargetMargins`ta yukarı ölçeklenmez — havuzda nakit kalır.
    if (!bilinen.has(sym) && !nakitSembolMu(a.symbol)) {
      throw new HttpError(400, `Allocation symbol is not in this signal: ${sym}`, undefined, 'ALLOCATION_SYMBOL_UNKNOWN');
    }
    if (gorulen.has(sym)) {
      throw new HttpError(400, `Allocation symbol repeated: ${sym}`, undefined, 'ALLOCATION_DUPLICATE');
    }
    gorulen.add(sym);
    toplam += a.percentage;
  }
  if (Math.abs(toplam - 100) > 0.5) {
    throw new HttpError(400, `Allocations must total 100% (got ${toplam})`, undefined, 'ALLOCATION_TOTAL_NOT_100');
  }
  const pay = new Map(allocations.map(a => [olcek(a.symbol), a.percentage] as const));
  return cycleAssets.map(a => ({ ...a, percentage: pay.get(olcek(a.symbol)) ?? 0 }));
};

export const computeTargetForUser = async (
  userId: string,
  cycle: SignalCycleWithAssets,
  allocations?: OyuncuDagitimi | null,
) => {
  const memoryCore = await getMemoryCoreByUserId(userId);
  const openMissionPositions = await prisma.activeMission.findMany({
    where: {
      userId,
      status: ActiveMissionStatus.OPEN,
      source: DeploymentSource.MISSION,
    },
  });

  const openMargin = sumMargins(openMissionPositions);
  const totalCapital = getSignalPoolBalance(memoryCore).plus(openMargin);

  // Apply Barbell ratio: if BARBELL, only allocate 90% of total capital to signals
  const signalCapital = memoryCore.strategyMode === 'BARBELL'
    ? totalCapital.mul(BARBELL_SIGNAL_RATIO)
    : totalCapital;

  const usableBalance = toInteger(Number(signalCapital));
  // Oyuncu dağıtımı varsa döngü yüzdelerini EZER; yoksa eski davranış birebir.
  // #480: #480 öncesi doğan döngü nakit satırını (`USDTUSD`) varlık olarak saklıyor
  // olabilir (dev DB 11-23); o satır hedefe girmez — emir açılmaz.
  const cycleAssets = uygulaOyuncuDagitimi(
    cycle.assets
      .filter(asset => !nakitSembolMu(asset.symbol))
      .map(asset => ({
        symbol: asset.symbol,
        percentage: asset.percentage,
      })),
    allocations,
  );

  const targetMargins = buildTargetMargins(usableBalance, cycleAssets);
  // #484: karma sinyalde `targetTotal` artık `usableBalance`tan AZ olabilir (BTC 60 ·
  // USDT 40 → %60); fark havuzda nakittir. `lastTargetAppliedUsd` bu sayıyı yazar.
  const targetTotal = Array.from(targetMargins.values()).reduce((sum, val) => sum + val, 0);

  logger.info('signal.computeTarget', {
    userId,
    strategyMode: memoryCore.strategyMode,
    totalCapital: totalCapital.toFixed(0),
    signalCapital: signalCapital.toFixed(0),
    usableBalance,
    targetTotal,
    openMargin: openMargin.toFixed(0),
  });

  return {
    memoryCore,
    openMissionPositions,
    targetMargins,
    usableBalance,
    targetTotal,
    currentAppliedTotal: Number(openMargin.toFixed(0, Decimal.ROUND_DOWN)),
  };
};
