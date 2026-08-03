/**
 * SUALTI DENETİMİNİN SAF ÇEKİRDEĞİ — DB/Redis YOK, I/O YOK, yan etki YOK.
 *
 * Ayrı dosya olmasının tek sebebi TEST EDİLEBİLİRLİK: `audit-underwater-positions.ts`
 * çalıştırıldığı anda `main()`'i koşturur (DB + Redis bağlanır), dolayısıyla
 * bir testten import edilemez. Sınıflandırma kuralı burada durur ve hem script
 * hem test AYNI fonksiyonu çağırır — script'in davranışı hakkında yazılan test,
 * script'in gerçek davranışını pinler.
 *
 * BURADA MATEMATİK KOPYASI YOKTUR: eşik kararı üretimin tek karar noktasından
 * (`isPastLiquidationThreshold`) okunur.
 */
import { Decimal } from '@prisma/client/runtime/library';

import {
  LIQUIDATION_THRESHOLD_RATIO,
  PREVIOUS_WATCHER_THRESHOLD_RATIO,
  isPastLiquidationThreshold,
} from '../src/features/leverage/activeMission/liquidation.safety';

/**
 * Fiyat kapsaması bu oranın ALTINDAYSA rapor güvenilmezdir.
 * 3 coin'lik kapsamda (BTC/ETH/SOL) tek bir sembolün fiyatının düşmesi bile
 * pozisyonların büyük bir dilimini ölçülemez yapar; %90 eşiği "bir kaç yetim
 * pozisyon" ile "akış çökmüş" arasını ayırır.
 */
export const MIN_PRICE_COVERAGE = 0.9;

/** Rapor güvenilir (kapsama yeterli). */
export const EXIT_OK = 0;
/** Script hatası (DB/Redis erişilemedi vb.). */
export const EXIT_ERROR = 1;
/** Fiyat kapsaması yetersiz ⇒ RAPORA GÜVENME. */
export const EXIT_LOW_COVERAGE = 2;

export type Bucket = 'AT_RISK' | 'NEAR' | 'HEALTHY' | 'PRICE_MISSING';

/** Ölçülemeyen pozisyonun neden ölçülemediği — operatör kök nedeni görsün. */
export type UnmeasuredReason = 'NO_PRICE' | 'UNKNOWN_SYMBOL' | 'PNL_ERROR';

export type Row = {
  id: string;
  userId: string;
  symbol: string;
  side: string;
  margin: string;
  entry: string;
  /** Ölçülemediyse '-'. */
  price: string;
  /** Ölçülemediyse '-'. */
  pnl: string;
  /** Ölçülemediyse -1 (sıralamada en sona düşmesin diye ayrı raporlanır). */
  lossPct: number;
  bucket: Bucket;
  reason?: UnmeasuredReason;
};

/** `NEAR` sınırı: teminatının bu yüzdesini kaybetmiş ama eşiği aşmamış. */
export const NEAR_LOSS_PCT = 80;

/**
 * TEK sınıflandırma kuralı.
 *
 * KRİTİK: fiyatı olmayan / PnL'i hesaplanamayan pozisyon ASLA `HEALTHY`
 * dönmez. Bilinmeyen, "sorunsuz" değildir.
 */
export const classifyPosition = (input: {
  id: string;
  userId: string;
  symbol: string;
  side: string;
  baseEnergy: Decimal | string | number;
  deploymentIndex: Decimal | string | number;
  /** Fiyat yoksa `null` ⇒ PRICE_MISSING. */
  price: Decimal | null;
  /** Fiyat varsa PnL; hesaplama patladıysa `null` ⇒ PRICE_MISSING. */
  pnl: Decimal | null;
  reason?: UnmeasuredReason;
}): Row => {
  const margin = new Decimal(input.baseEnergy);
  const base = {
    id: input.id,
    userId: input.userId,
    symbol: input.symbol,
    side: input.side,
    margin: margin.toFixed(2),
    entry: new Decimal(input.deploymentIndex).toFixed(6),
  };

  if (!input.price || !input.pnl) {
    return {
      ...base,
      price: '-',
      pnl: '-',
      lossPct: -1,
      bucket: 'PRICE_MISSING',
      reason: input.reason ?? 'NO_PRICE',
    };
  }

  const pnl = input.pnl;
  const atRisk = isPastLiquidationThreshold(pnl, margin);
  const lossPct = margin.isZero()
    ? 0
    : Number(pnl.isNegative() ? pnl.abs().div(margin).mul(100).toFixed(2) : '0');

  return {
    ...base,
    price: input.price.toFixed(6),
    pnl: pnl.toFixed(2),
    lossPct,
    bucket: atRisk ? 'AT_RISK' : lossPct >= NEAR_LOSS_PCT ? 'NEAR' : 'HEALTHY',
  };
};

export type Summary = {
  readOnly: true;
  thresholdRatio: number;
  previousWatcherThresholdRatio: number;
  openPositions: number;
  /** Fiyatı olan ve PnL'i hesaplanabilen pozisyon sayısı. */
  measured: number;
  priceMissing: number;
  /** measured / openPositions (açık pozisyon yoksa 1). */
  priceCoverage: number;
  coverageOk: boolean;
  atRisk: number;
  near: number;
  healthy: number;
  /**
   * EŞİK BİRLEŞTİRMESİNİN CANLI ETKİSİ: eski watcher oranı (0,995) yürürlükte
   * olsaydı AT_RISK olacak pozisyon sayısı ve FARK. Fark > 0 ⇒ birleştirme
   * o kadar pozisyonu likidasyondan KURTARDI (eşik geç tarafa taşındı).
   */
  atRiskAtPreviousRatio: number;
  thresholdDelta: number;
  marginAtRisk: string;
  affectedUsers: number;
  missingPriceBases: string[];
  exitCode: number;
};

export const summarize = (params: {
  rows: Row[];
  openPositions: number;
  missingPriceBases: string[];
  /** Eski oranla ölçülen AT_RISK sayısı (yalnız raporlama). */
  atRiskAtPreviousRatio: number;
}): Summary => {
  const { rows, openPositions, missingPriceBases, atRiskAtPreviousRatio } = params;

  const atRisk = rows.filter(r => r.bucket === 'AT_RISK');
  const near = rows.filter(r => r.bucket === 'NEAR');
  const healthy = rows.filter(r => r.bucket === 'HEALTHY');
  const priceMissing = rows.filter(r => r.bucket === 'PRICE_MISSING');
  const measured = rows.length - priceMissing.length;

  const priceCoverage = openPositions === 0 ? 1 : measured / openPositions;
  const coverageOk = priceCoverage >= MIN_PRICE_COVERAGE;

  const marginAtRisk = atRisk.reduce((a, r) => a.plus(new Decimal(r.margin)), new Decimal(0));

  return {
    readOnly: true,
    thresholdRatio: LIQUIDATION_THRESHOLD_RATIO,
    previousWatcherThresholdRatio: PREVIOUS_WATCHER_THRESHOLD_RATIO,
    openPositions,
    measured,
    priceMissing: priceMissing.length,
    priceCoverage: Number(priceCoverage.toFixed(4)),
    coverageOk,
    atRisk: atRisk.length,
    near: near.length,
    healthy: healthy.length,
    atRiskAtPreviousRatio,
    thresholdDelta: atRiskAtPreviousRatio - atRisk.length,
    marginAtRisk: marginAtRisk.toFixed(2),
    affectedUsers: new Set(atRisk.map(r => r.userId)).size,
    missingPriceBases,
    exitCode: coverageOk ? EXIT_OK : EXIT_LOW_COVERAGE,
  };
};
