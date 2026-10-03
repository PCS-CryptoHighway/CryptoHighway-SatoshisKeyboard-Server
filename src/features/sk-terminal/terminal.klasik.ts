/**
 * Classic/Pro açılışı SK_1 kuralıyla — para yolu (S1-h30, 2026-10-01; kural
 * `terminal.klasik.rules.ts`, sözleşme `M1D-MIMARI-NOTU.md` §3.2 · §3.4 · §3.5)
 * ══════════════════════════════════════════════════════════════════════════
 *
 *  · TEK DEFTER: satır `ActiveMission`, `rulesVersion SK_1`, kaynak
 *    MARKETPLACE (Classic'in kendi kaynağı), `skMode` null. Kapanış, tetik ve
 *    imza terminalin TEK yolundan (`pozisyonuKapat`, gözcü) — bu dosya
 *    yalnız AÇAR.
 *  · TEK HAVUZ (h.34): teminat MAIN'den `applyMutationTx` ile düşer, anahtar
 *    `sk-pos-open:<id>` (terminalle aynı; kapanış `sk-pos-close:<id>`) —
 *    şeffaflık defteri açılışı ve kapanışı aynı önekle görür. Yetersiz
 *    bakiye Classic'in bugünkü cevabıdır: 409 `INSUFFICIENT_USD`.
 *  · ÇAĞIRANIN transaction'ı: emir satırı (`Deployment`) ile pozisyon satırı
 *    aynı transaction'da doğar ya da ikisi de doğmaz.
 */
import { randomUUID } from 'crypto';

import { DeploymentSide, DeploymentSource, MemoryCoreTransactionType, Prisma, type ActiveMission, type Deployment } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import type { TxOnly } from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { kesinJsonYaz } from '../../utils/kesinJson';
import { applyMutationTx } from '../memoryCore/economy.service';
import { releaseFunds } from '../memoryCore/memoryCore.service';
import { getPoolByDeploymentSource } from '../memoryCore/memoryCore.pool-map';
import type { Market } from '../sk-cekirdek/sk.config';
import type { Position } from '../sk-piyasa/perps.rules';
import { dbdenYon } from './terminal.adapter';
import { klasikAcilis, klasikSatiri } from './terminal.klasik.rules';

export type KlasikSk1Girdisi = {
  userId: string;
  orderId: string;
  side: DeploymentSide;
  /** Classic klavyesinin `keyboardLevel + 1`'i (ya da deneme hakkı). */
  leverage: number;
  keyboardLevel: number | null;
  /** Teminat, P1X (Classic `baseEnergy`). TAMSAYI olmak zorunda. */
  baseEnergyP1x: Decimal;
  trailPct: number | null;
  market: Market;
  /** Canlı tik (≤ 5 s, `terminal.fiyat`). Yedek fiyat YOK. */
  markPrice: number;
  now: Date;
};

const tetikGecersiz = () =>
  new HttpError(422, 'Trigger trailPct is not valid for this side and price', { field: 'trailPct' }, 'TRIGGER_INVALID');

function acilisiKur(a: Omit<KlasikSk1Girdisi, 'userId' | 'orderId' | 'keyboardLevel' | 'now'>, id: string, now: number): Position {
  if (!a.baseEnergyP1x.isInteger()) {
    throw new HttpError(
      400,
      `Virtual $ amounts must be whole cents (open received ${a.baseEnergyP1x.toString()})`,
      undefined,
      'P1X_AMOUNT_NOT_INTEGER',
    );
  }
  const sonuc = klasikAcilis({
    id,
    market: a.market,
    side: dbdenYon(a.side),
    margin: a.baseEnergyP1x.toNumber() / 100,
    leverage: a.leverage,
    markPrice: a.markPrice,
    now,
    trailPct: a.trailPct,
  });
  if (sonuc.ok) return sonuc.pos;
  if (sonuc.kod === 'TRIGGER_INVALID') throw tetikGecersiz();
  throw new HttpError(
    422,
    `At ${a.leverage}x the 0.1% fees and costs leave this margin no room — the position would be liquidated on open`,
    { field: 'margin', leverage: a.leverage, maxLeverage: sonuc.azamiKaldirac },
    'MARGIN_TOO_SMALL',
  );
}

/**
 * Fiyattan bağımsız açılış kapısı (P1X tamsayı · trailing aralığı ·
 * taşınabilirlik). LIMIT emri oluşturulurken limit fiyatıyla çağrılır:
 * dolumda reddedilecek emir rezerv kilitlemez.
 */
export function klasikSk1OnKontrol(a: Omit<KlasikSk1Girdisi, 'userId' | 'orderId' | 'keyboardLevel' | 'now'>): Position {
  return acilisiKur(a, randomUUID(), Date.now());
}

/**
 * Classic açılışı: teminat MAIN'den düşer, SK_1 satırı yazılır. Emir satırı
 * (`orderId`) çağıranın transaction'ında ÖNCE yazılmış olmalı (FK).
 */
export async function klasikSk1Ac(
  tx: TxOnly,
  a: KlasikSk1Girdisi,
): Promise<{ satir: ActiveMission; pos: Position }> {
  const id = randomUUID();
  const pos = acilisiKur(a, id, a.now.getTime());

  await applyMutationTx(tx, {
    userId: a.userId,
    kind: 'SK_POSITION_OPEN',
    source: 'GAMEPLAY',
    deltaP1x: a.baseEnergyP1x.negated(),
    idempotencyKey: `sk-pos-open:${id}`,
    refId: id,
    pool: 'MAIN',
    description: `Classic open ${a.market.id} ${pos.side} $${pos.margin} ${a.leverage}x (SK_1)`,
  });
  const alanlar = klasikSatiri(pos, a.market);
  await tx.activeMission.create({
    data: {
      id,
      userId: a.userId,
      orderId: a.orderId,
      source: DeploymentSource.MARKETPLACE,
      mode: 'MARKET',
      keyboardLevel: a.keyboardLevel,
      ...alanlar,
      feeSnapshot: Prisma.DbNull,
    },
  });
  // `feeSnapshot` kapanış imzasına ve PnL'e girer → HAM `::jsonb` (DENETIM-PRISMA-JSON-2026-10-02 › C).
  await kesinJsonYaz(tx, 'ActiveMission', id, { feeSnapshot: alanlar.feeSnapshot });
  const satir = await tx.activeMission.findUniqueOrThrow({ where: { id } });
  return { satir, pos };
}

/**
 * LIMIT dolumu: emir oluşturulurken ayrılan rezerv serbest bırakılır, sonra
 * aynı transaction'da SK_1 açılır (net etki: teminat bir kez düşer).
 */
export async function klasikSk1Doldur(
  tx: TxOnly,
  ord: Pick<Deployment, 'id' | 'userId' | 'side' | 'baseEnergy' | 'source' | 'trailPct'>,
  a: { leverage: number; keyboardLevel: number | null; market: Market; markPrice: number; now: Date },
): Promise<{ satir: ActiveMission; pos: Position }> {
  await releaseFunds(
    tx,
    { userId: ord.userId, amount: ord.baseEnergy, pool: getPoolByDeploymentSource(ord.source) },
    {
      type: MemoryCoreTransactionType.RELEASE,
      referenceType: 'LEVERAGE_ORDER_FILL_SK1',
      referenceId: ord.id,
      description: 'Limit filled — reservation released, SK_1 open debits the margin',
    },
  );
  return klasikSk1Ac(tx, {
    userId: ord.userId,
    orderId: ord.id,
    side: ord.side,
    leverage: a.leverage,
    keyboardLevel: a.keyboardLevel,
    baseEnergyP1x: new Decimal(ord.baseEnergy.toString()),
    trailPct: ord.trailPct == null ? null : Number(ord.trailPct.toString()),
    market: a.market,
    markPrice: a.markPrice,
    now: a.now,
  });
}
