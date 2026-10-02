/**
 * BTC Fall v2 — başlat · bitir (M4 · S5-d, 2026-09-29).
 *
 * Kaynak: `M4-MIMARI-NOTU.md` §2.4 · §3.2 · §4.4 · §4.5 · §9 D2. 1.3 uçları
 * (`/photon/mergefall`, `/:id/score`, `/:id/finish`, `mergefall.service.ts`)
 * AYNEN kalır ve yalnız `rulesVersion = UNITY_13` satırlarında çalışır; v2
 * satırı `SK_2` doğar ve eski uçlar ona 409 döner (`v2.route.ts`).
 *
 * Ne değişti (1.3'e göre):
 *   · Tohum SUNUCUDAN (`seed`); düşen toplar `dropTier(seed, i)`.
 *   · Skoru istemci göndermez. Sunucu olay defterini denetler (`v2.denetim.ts`)
 *     ve skoru kendisi sayar (`serverScore`); tutmayan koşu VOID: ödül yok,
 *     sıralamaya yazılmaz, kayıt (`eventsJson` + `voidReason`) kalır.
 *   · Güç stoğu SUNUCUDA düşer (1.3'te yalnız cihazdaki sayaç düşüyordu —
 *     Unity `UserInventorySO.ConsumePowerUp`; sunucu stoğu hiç azalmıyordu).
 *
 * ÖDEME ANAHTARI `sk-btc-fall:<id>` (1.3'ün `mergefall:<id>`i DEĞİL) — karar
 * ve ders dayanağı `Server-btcfall/DURUM.md` 2026-09-29 S5-d › "Anahtar öneki".
 * Çift ödemeyi anahtar değil satır durumu keser: bitiş transaction'ın İLK
 * yazısı koşullu `ACTIVE → FINISHED` geçişidir (K-15 emsali); eski uçlar SK_2
 * satırına dokunamadığı için tek satırı iki yol ödeyemez.
 */
import crypto from 'crypto';
import {
  MarketItemReservationStatus,
  MergefallRules,
  MergefallStatus,
  Prisma,
  UserItemReservationStatus,
} from '@prisma/client';

import prisma, { type TxOnly } from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { getGameBySlug } from '../../game/game.service';
import { leaderboardQueue } from '../../leaderboard/leaderboard.queue';
import { applyMutationTx } from '../../memoryCore/economy.service';
import { BTC_FALL_POWERS, type BtcFallPower } from '../../sk-arena/btc-fall.rules';
import { seriIlerlet } from '../../sk-arena/m4.seri';
import { btcFallDenetle, type BtcFallDenetimSonucu, type BtcFallEvent } from './v2.denetim';
import {
  finishBtcFallCommandSchema,
  startBtcFallCommandSchema,
  type FinishBtcFallCommand,
  type StartBtcFallCommand,
} from './v2.schema';

/** Ödeme anahtarı — şeffaflık rollup'ının `sk-` kapsamına girer (§ DURUM S5-d). */
export const BTC_FALL_ODEME_ANAHTARI = (id: string) => `sk-btc-fall:${id}`;

/** Güç ↔ CH eşya kodu (Unity `ScriptableObjects/PowerUps/*PowerUpSO.asset` › `id`). */
export const BTC_FALL_GUC_ESYASI: Record<BtcFallPower, string> = {
  TOKEN_BURN: 'ITEM_TOKEN_BURN',
  PUMP_IT: 'ITEM_PUMP_IT',
  P2P_SWAP: 'ITEM_P2P_SWAP',
  DUST_SWEEP: 'ITEM_DUST_SWEEP',
};

/**
 * Kullanılabilir güç stoğu: `quantity` − etkin rezervler (mağaza + pazar),
 * `getUserGameItems` ile aynı hesap. Seviye 0 satırı (güçlerin seviyesi yok;
 * Unity envanteri güç başına TEK sayı tutar — `UserInventorySO.AddPowerUp`).
 */
async function gucStogu(db: TxOnly, userId: string) {
  const satirlar = await db.userItem.findMany({
    where: { userId, level: 0, item: { itemCode: { in: Object.values(BTC_FALL_GUC_ESYASI) } } },
    select: {
      id: true,
      quantity: true,
      item: { select: { itemCode: true } },
      userItemReservations: { where: { status: UserItemReservationStatus.ACTIVE }, select: { quantity: true, consumedQuantity: true } },
      marketItemReservations: { where: { status: MarketItemReservationStatus.ACTIVE }, select: { quantity: true, consumedQuantity: true } },
    },
  });
  const stok = Object.fromEntries(BTC_FALL_POWERS.map(p => [p, 0])) as Record<BtcFallPower, number>;
  const satirKimligi: Partial<Record<BtcFallPower, { id: string; ayrilan: number }>> = {};
  for (const s of satirlar) {
    const guc = BTC_FALL_POWERS.find(p => BTC_FALL_GUC_ESYASI[p] === s.item.itemCode)!;
    const ayrilan = [...s.userItemReservations, ...s.marketItemReservations].reduce(
      (n, r) => n + Math.max((r.quantity ?? 0) - (r.consumedQuantity ?? 0), 0),
      0,
    );
    stok[guc] = Math.max(s.quantity - ayrilan, 0);
    satirKimligi[guc] = { id: s.id, ayrilan };
  }
  return { stok, satirKimligi };
}

export type BtcFallStartDto = {
  id: string;
  seed: string;
  rulesVersion: 'SK_2';
  startedAt: string;
  stock: Record<BtcFallPower, number>;
};

/**
 * `POST /photon/mergefall/v2/start` — yeni koşu, sunucu tohumuyla. Oyuncunun
 * yarım kalmış SK_2 koşusu (uygulama kapandı, fizik durumu kayboldu) sürdürülemez:
 * `CANCELLED` + `voidReason = ABANDONED` olur, ödül yok; yenisi açılır.
 */
export async function startBtcFall(cmd: StartBtcFallCommand, now: Date = new Date()): Promise<BtcFallStartDto> {
  try {
    const { userId } = validate(startBtcFallCommandSchema, cmd);
    const game = await getGameBySlug('mergefall');
    return await prisma.$transaction(async tx => {
      await tx.mergefall.updateMany({
        where: { userId, status: MergefallStatus.ACTIVE, rulesVersion: MergefallRules.SK_2 },
        data: { status: MergefallStatus.CANCELLED, cancelledAt: now, voidReason: 'ABANDONED#-' },
      });
      const satir = await tx.mergefall.create({
        data: {
          gameId: game.id,
          userId,
          rulesVersion: MergefallRules.SK_2,
          seed: crypto.randomBytes(16).toString('hex'),
          createdAt: now,
        },
      });
      const { stok } = await gucStogu(tx, userId);
      return {
        id: satir.id,
        seed: satir.seed!,
        rulesVersion: 'SK_2' as const,
        startedAt: satir.createdAt.toISOString(),
        stock: stok,
      };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
}

export type BtcFallFinishDto = {
  id: string;
  status: 'FINISHED';
  rulesVersion: 'SK_2';
  valid: boolean;
  serverScore: number | null;
  voidReason: string | null;
  payoutP1x: number;
  powersUsed: Record<BtcFallPower, number>;
  summary: { drops: number; merges: number; powers: number; tierMax: number };
  finishedAt: string;
};

/**
 * `POST /photon/mergefall/v2/:id/finish` — olay defteri → denetim → skor → ödeme.
 * `deltaP1x = serverScore` (1.3 kuralı aynen: 100 P1X = 1 $ ⇒ 256 puan = 2,56 $).
 */
export async function finishBtcFall(cmd: FinishBtcFallCommand, now: Date = new Date()): Promise<BtcFallFinishDto> {
  try {
    const { userId, mergefallId, events } = validate(finishBtcFallCommandSchema, cmd);
    const sonuc = await prisma.$transaction(async tx => {
      // ① Sahiplenme İLK yazı ve koşullu: iki eşzamanlı bitişten yalnız biri geçer.
      const sahiplenme = await tx.mergefall.updateMany({
        where: { id: mergefallId, userId, status: MergefallStatus.ACTIVE, rulesVersion: MergefallRules.SK_2 },
        data: { status: MergefallStatus.FINISHED, finishedAt: now },
      });
      if (sahiplenme.count === 0) {
        const mevcut = await tx.mergefall.findUnique({ where: { id: mergefallId } });
        if (!mevcut) throw new HttpError(404, 'Mergefall not found');
        if (mevcut.userId !== userId) throw new HttpError(403, 'Forbidden: You are not the owner of this mergefall');
        if (mevcut.rulesVersion !== MergefallRules.SK_2) {
          throw new HttpError(409, 'This run uses the 1.3 rules; finish it on the 1.3 endpoint', undefined, 'MERGEFALL_RULES');
        }
        throw new HttpError(409, 'Mergefall already finished', undefined, 'MERGEFALL_RACE');
      }
      const satir = await tx.mergefall.findUniqueOrThrow({ where: { id: mergefallId } });

      // ② Denetim — skor yalnız buradan doğar.
      const { stok, satirKimligi } = await gucStogu(tx, userId);
      let d: BtcFallDenetimSonucu = btcFallDenetle({
        seed: satir.seed!,
        events: events as BtcFallEvent[],
        serverDurationMs: now.getTime() - satir.createdAt.getTime(),
        stock: stok,
      });

      // ③ Güç stoğu düşer — koşullu: bu arada stok azaldıysa (başka cihaz,
      //    yeni rezerv) koşu VOID olur, eksiye düşmez.
      //    VOID koşuda hiçbir güç düşmez: koşu sayılmadı, stok da oynamaz.
      if (d.gecerli) {
        const dusulen: Array<{ id: string; n: number }> = [];
        for (const guc of BTC_FALL_POWERS) {
          const n = d.gucKullanimi[guc];
          if (n === 0) continue;
          const s = satirKimligi[guc]!;
          const dus = await tx.userItem.updateMany({
            where: { id: s.id, quantity: { gte: n + s.ayrilan } },
            data: { quantity: { decrement: n } },
          });
          if (dus.count === 0) {
            for (const g of dusulen) await tx.userItem.update({ where: { id: g.id }, data: { quantity: { increment: g.n } } });
            d = { ...d, gecerli: false, serverScore: null, voidReason: 'POWER_STOCK#-' };
            break;
          }
          dusulen.push({ id: s.id, n });
        }
      }

      const guncel = await tx.mergefall.update({
        where: { id: satir.id },
        data: {
          eventsJson: events as unknown as Prisma.InputJsonValue,
          serverScore: d.serverScore,
          score: d.serverScore ?? 0,
          voidReason: d.voidReason,
        },
      });

      // ④ Ödeme yalnız geçerli koşuda; 0 puan da yazılır (Daily Streak tetiği
      //    bu satırdır — §3.6; 1.3 bitişi de 0'ı yazıyordu).
      if (d.gecerli) {
        await applyMutationTx(tx, {
          userId,
          kind: 'SK_BTC_FALL_PAYOUT',
          source: 'GAMEPLAY',
          deltaP1x: d.serverScore,
          pool: 'MAIN',
          idempotencyKey: BTC_FALL_ODEME_ANAHTARI(guncel.id),
          refId: guncel.id,
          description: `BTC Fall run finished — server score ${d.serverScore} paid out`,
        });
      }
      return { guncel, d };
    });

    const { guncel, d } = sonuc;
    if (d.gecerli) {
      // S5-c' (2026-10-02): kabul edilen skor tek Daily Streak'i ilerletir (DERSLER KARAR 3;
      // transaction sonrası, hatası bitişi düşürmez). VOID koşu ilerletmez.
      await seriIlerlet(guncel.userId, BTC_FALL_ODEME_ANAHTARI(guncel.id));
      // Sıralama 1.3 ile AYNI tablo (`MergefallLeaderboard`, §2.4 "Korunan").
      await leaderboardQueue.add('entry', {
        kind: 'MERGEFALL',
        userId: guncel.userId,
        runId: guncel.id,
        finishedAt: guncel.finishedAt!.toISOString(),
        score: d.serverScore,
      });
    }
    return {
      id: guncel.id,
      status: 'FINISHED',
      rulesVersion: 'SK_2',
      valid: d.gecerli,
      serverScore: d.serverScore,
      voidReason: d.voidReason,
      payoutP1x: d.serverScore ?? 0,
      powersUsed: d.gecerli ? d.gucKullanimi : (Object.fromEntries(BTC_FALL_POWERS.map(p => [p, 0])) as Record<BtcFallPower, number>),
      summary: d.ozet,
      finishedAt: guncel.finishedAt!.toISOString(),
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Mergefall');
  }
}

/** Eski (1.3) uçların koruması için: satırın kural sürümü; satır yoksa null. */
export async function kosuKuralSurumu(id: string): Promise<MergefallRules | null> {
  const r = await prisma.mergefall.findUnique({ where: { id }, select: { rulesVersion: true } });
  return r?.rulesVersion ?? null;
}
