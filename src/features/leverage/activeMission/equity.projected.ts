/**
 * Projected bakiye yayını — `equity:update` (X165 · KARAR 153 K2, 2026-11-13)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Eskiden yalnız `ActiveMissionWorker.publishProjected` içindeydi (CH_13). SK_1
 * gözcüsü de aynı yayını yapacağı için gövde buraya taşındı: hesap TEK yerde,
 * iki yayıncı (worker CH_13 · gözcü SK_1) aynı fonksiyonu çağırır.
 *
 *  · Bakiye: `memoryCore.poolBalances` toplamı (DB okuması). Çağıran kendi
 *    sıklığını sınırlar (gözcü kullanıcı başına ≤ 1/2 sn).
 *  · `projectedP1x = bakiye + Σ teminat + Σ PnL` — parçaları çağıran verir
 *    (worker CH_13 ödenecek tutarı, gözcü SK_1 net'i). İstemci toplamaz.
 *  · Aynı projected (2 hane) art arda yayınlanmaz (`sonYayin` haritası çağıranın).
 *    İstisna kalp atışı (X165-S3 · KARAR 153 Ek 2 (i)): `kalp` verilirse aynı
 *    değer son yayından ≥ `kalp.ms` sonra yeniden yayınlanır (yeni `asOf`).
 *    Gözcü `kalp.ms` = `KALP_MS` = 2 sn verir (X165-S3c; S3'te 4 sn): kalp
 *    yalnız tik gelince sınandığından istemci yaşı ≈ 2 sn + tik boşluğu (canlıda
 *    en uzun 2,51 sn) < 5 sn. Değişen değerde gözcünün ≤ 1/2 sn tavanı aynen.
 *    Worker `kalp` vermez — davranışı ve payload'ı birebir aynı kalır.
 *  · Worker'ın payload'ı birebir aynı kalır: `asOf`/`rulesVersion` yalnız
 *    verildiğinde eklenir (add-only, KARAR 149).
 */
import { Decimal } from '@prisma/client/runtime/library';

import type { PubSubEvent } from '../../../core/config/redis';

export const EQUITY_UPDATE_CHANNEL = 'equity:update';

export type ProjectedParca = { marginP1x: Decimal; pnlP1x: Decimal };

export type EquityPayload = {
  userId: string;
  balanceP1x: string;
  reservedP1x: string;
  baseEnergy: string;
  pendingCraftP1x: string;
  projectedP1x: string;
  /** Fiyatın anı (ISO) — yalnız gözcü yayınında (K1). */
  asOf?: string;
  /** Parçaların kural sürümü — yalnız gözcü yayınında ('SK_1'). */
  rulesVersion?: string;
};

type MemoryCoreOkuyucu = {
  memoryCore: {
    findUnique(args: {
      where: { userId: string };
      include: { poolBalances: true };
    }): Promise<{ poolBalances: { p1xBalance: Decimal; p1xReserved: Decimal }[] } | null>;
  };
};
type Yayinci = { publish(channel: string, message: string): Promise<unknown> };

export type ProjectedSecenek = {
  source: string;
  sonYayin: Map<string, string>;
  asOf?: string;
  rulesVersion?: string;
  /** Kalp atışı: son yayın anları (çağıranın), aralık ve şimdiki an (ms). */
  kalp?: { sonAn: Map<string, number>; ms: number; simdi: number };
};

/** Yayınlanan payload'ı döner; memoryCore yoksa ya da projected değişmediyse null. */
export async function publishProjected(
  deps: { prisma: MemoryCoreOkuyucu; publisher: Yayinci },
  userId: string,
  parcalar: ProjectedParca[],
  secenek: ProjectedSecenek,
): Promise<EquityPayload | null> {
  const memoryCore = await deps.prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) return null;

  let unrealized = new Decimal(0);
  let totalMargin = new Decimal(0);
  for (const p of parcalar) {
    unrealized = unrealized.plus(p.pnlP1x);
    totalMargin = totalMargin.plus(p.marginP1x);
  }

  const balanceP1x = memoryCore.poolBalances.reduce((sum, pb) => sum.plus(pb.p1xBalance), new Decimal(0));
  const reservedP1x = memoryCore.poolBalances.reduce((sum, pb) => sum.plus(pb.p1xReserved), new Decimal(0));
  const projected = balanceP1x.plus(totalMargin).plus(unrealized);

  const next = projected.toFixed(2);
  const kalp = secenek.kalp;
  if (secenek.sonYayin.get(userId) === next) {
    const sonAn = kalp?.sonAn.get(userId);
    if (!kalp || sonAn === undefined || kalp.simdi - sonAn < kalp.ms) return null;
  }
  secenek.sonYayin.set(userId, next);
  kalp?.sonAn.set(userId, kalp.simdi);

  const payload: EquityPayload = {
    userId,
    balanceP1x: balanceP1x.toFixed(2),
    reservedP1x: reservedP1x.toFixed(2),
    baseEnergy: totalMargin.toFixed(2),
    pendingCraftP1x: unrealized.toFixed(2),
    projectedP1x: next,
    ...(secenek.asOf ? { asOf: secenek.asOf } : {}),
    ...(secenek.rulesVersion ? { rulesVersion: secenek.rulesVersion } : {}),
  };

  const evt: PubSubEvent<EquityPayload> = {
    version: 'v1',
    type: 'EQUITY_UPDATE',
    payload,
    meta: { ts: new Date().toISOString(), source: secenek.source },
  };

  await deps.publisher.publish(EQUITY_UPDATE_CHANNEL, JSON.stringify(evt));
  return payload;
}
