/**
 * Faz A (FightArena v2 "DŌJŌ") — servis katmanı.
 *
 * Kurallar:
 *  - FIGHTARENA_ENABLED kapalıyken HERKESE available:false (dark-launch);
 *    start/finish 404 — eski photon feature'ına SIFIR dokunuş.
 *  - Skor SERVER-AUTHORITATIVE: istemci yalnız input-tape yollar; sunucu
 *    kata chart'ına karşı deterministik re-sim yapar (kata.sim.ts).
 *  - Ödül YALNIZ Gold; sabit S/A/B/C tablosu ÖNDEN görünür; günlük slot
 *    şeması 1-3 tam / 4-6 yarım / 7+ sıfır (baskısız antrenman — cap
 *    sonrası oynanır ama basmaz). Yenilgi (D) slot YAKMAZ — "IT HURTS
 *    MORE — ATTACK AGAIN" bedava rematch sözü ekonomide de doğrudur.
 *  - Economy fasadı idempotencyKey `fightarena:<uid>:<runId>` — çifte
 *    finish yarışı status-PENDING koşullu update + per-user advisory
 *    lock ile serileşir.
 *  - Kata merdiveni sıralı: kata N, N-1 temizlenmeden başlatılamaz
 *    (DI Challenge Rift — numaralı, şeffaf, sürprizsiz).
 */

import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutationTx } from '../memoryCore/economy.service';
import { tickQuest } from '../quest/quest.service';
import { tickSeasonXp } from '../season/season.service';
import { tickEventScore } from '../events/events.service';
import { tickOrderContribution } from '../orders/orders.service';
import { toUtcMidnight } from '../../utils/time';
import { KATA_CATALOG, kataById, KataDefinition } from './kata.catalog';
import { simulateBout, validateTape, TapeInput, FightBand } from './kata.sim';

export const FIGHTARENA_FLAG = 'FIGHTARENA_ENABLED';

/** Sabit ödül tablosu — bout ÖNCESİ ekranda (FullPathCost şeffaflığı). */
export const BAND_REWARD_GOLD: Readonly<Record<FightBand, number>> = {
  S: 120,
  A: 80,
  B: 50,
  C: 20,
  D: 0,
};

export const FULL_REWARD_SLOTS = 3;
export const HALF_REWARD_SLOTS = 3; // slot 4-6

const dateKeyOf = (dayKeyUtc: Date): string => dayKeyUtc.toISOString().slice(0, 10);

function slotRewardPercent(slot: number): number {
  if (slot <= FULL_REWARD_SLOTS) return 100;
  if (slot <= FULL_REWARD_SLOTS + HALF_REWARD_SLOTS) return 50;
  return 0;
}

async function requireEnabled(userId: string): Promise<void> {
  const flags = await evaluateFlagsForUser(userId);
  if (!flags[FIGHTARENA_FLAG]?.enabled) throw new HttpError(404, 'Fight Arena not available');
}

export interface FightArenaHomeKata {
  id: string;
  index: number;
  title: string;
  line: string;
  eventCount: number;
  durationMs: number;
  locked: boolean;
  bestScore: number;
  bestBand: string | null;
  clears: number;
  firstClear: boolean;
}

export interface FightArenaHomeResult {
  available: boolean;
  serverNow: string;
  dayKey?: string;
  daily?: {
    fullSlotsUsed: number;
    fullSlots: number;
    halfSlots: number;
    nextRewardPercent: number;
  };
  rewardTable?: Record<string, number>;
  katas?: FightArenaHomeKata[];
}

export async function getFightArenaHome(
  userId: string,
  now: Date = new Date(),
): Promise<FightArenaHomeResult> {
  const serverNow = now.toISOString();
  const flags = await evaluateFlagsForUser(userId);
  if (!flags[FIGHTARENA_FLAG]?.enabled) return { available: false, serverNow };

  const dayKey = toUtcMidnight(now);
  const [progressRows, usedSlots] = await Promise.all([
    prisma.fightKataProgress.findMany({ where: { userId } }),
    prisma.fightArenaRun.count({
      where: { userId, dayKeyUtc: dayKey, status: 'SCORED', rewardSlot: { not: null } },
    }),
  ]);
  const progressByKata = new Map(progressRows.map(p => [p.kataId, p]));

  let previousCleared = true; // kata_01 daima açık
  const katas: FightArenaHomeKata[] = KATA_CATALOG.map(kata => {
    const progress = progressByKata.get(kata.id);
    const locked = !previousCleared;
    previousCleared = (progress?.clears ?? 0) > 0;
    return {
      id: kata.id,
      index: kata.index,
      title: kata.title,
      line: kata.line,
      eventCount: kata.events.length,
      durationMs: kata.durationMs,
      locked,
      bestScore: progress?.bestScore ?? 0,
      bestBand: progress?.bestBand ?? null,
      clears: progress?.clears ?? 0,
      firstClear: Boolean(progress?.firstClearAt),
    };
  });

  return {
    available: true,
    serverNow,
    dayKey: dateKeyOf(dayKey),
    daily: {
      fullSlotsUsed: usedSlots,
      fullSlots: FULL_REWARD_SLOTS,
      halfSlots: HALF_REWARD_SLOTS,
      nextRewardPercent: slotRewardPercent(usedSlots + 1),
    },
    rewardTable: { S: BAND_REWARD_GOLD.S, A: BAND_REWARD_GOLD.A, B: BAND_REWARD_GOLD.B, C: BAND_REWARD_GOLD.C },
    katas,
  };
}

export interface FightArenaStartResult {
  runId: string;
  serverNow: string;
  kata: KataDefinition;
  /** Self-ghost: kendi en iyi koşunun tape'i (yarı saydam dövüşçü). */
  bestTape: TapeInput[] | null;
  nextRewardPercent: number;
}

export async function startFightArenaRun(
  userId: string,
  kataId: string,
  now: Date = new Date(),
): Promise<FightArenaStartResult> {
  await requireEnabled(userId);

  const kata = kataById(kataId);
  if (!kata) throw new HttpError(404, 'Kata not found');

  // Merdiven kilidi: önceki kata en az bir kez temizlenmiş olmalı.
  if (kata.index > 1) {
    const prevKata = KATA_CATALOG[kata.index - 2];
    const prevProgress = await prisma.fightKataProgress.findUnique({
      where: { userId_kataId: { userId, kataId: prevKata.id } },
    });
    if ((prevProgress?.clears ?? 0) < 1) {
      throw new HttpError(400, 'Previous kata not cleared yet', undefined, 'KATA_LOCKED');
    }
  }

  const dayKey = toUtcMidnight(now);
  const [run, progress, usedSlots] = await Promise.all([
    prisma.fightArenaRun.create({
      data: {
        userId,
        kataId: kata.id,
        chartVersion: kata.chartVersion,
        dayKeyUtc: dayKey,
      },
      select: { id: true },
    }),
    prisma.fightKataProgress.findUnique({
      where: { userId_kataId: { userId, kataId: kata.id } },
      select: { bestTapeJson: true },
    }),
    prisma.fightArenaRun.count({
      where: { userId, dayKeyUtc: dayKey, status: 'SCORED', rewardSlot: { not: null } },
    }),
  ]);

  return {
    runId: run.id,
    serverNow: now.toISOString(),
    kata,
    bestTape: Array.isArray(progress?.bestTapeJson)
      ? (progress?.bestTapeJson as unknown as TapeInput[])
      : null,
    nextRewardPercent: slotRewardPercent(usedSlots + 1),
  };
}

/** Bu bout'un AÇTIĞI merdiven düğümü — tören ekranı onu ADIYLA gösterir. */
export interface FightUnlockedKata {
  id: string;
  index: number;
  title: string;
}

export interface FightArenaFinishResult {
  scored: boolean;
  alreadyScored?: boolean;
  score: number;
  scorePercent: number;
  band: FightBand;
  perfects: number;
  hits: number;
  misses: number;
  rewardGold: number;
  rewardSlot: number | null;
  rewardPercent: number;
  defeated: boolean;
  firstClear: boolean;
  newBest: boolean;
  bestScore: number;
  /**
   * MERDİVEN YASASI — non-null YALNIZ bu bout kapıyı AÇTIYSA:
   *   temizlendi (D değil) · bu kata'nın İLK temizlenişi (clears 0→1) ·
   *   katalogda bir SONRAKİ kata var.
   * Tekrar temizleyiş, yenilgi, replay (alreadyScored) ve merdivenin
   * tepesi → null. Kazanım BİR KEZ ilan edilir; sahte tören yoktur.
   * Bedeli YALNIZ beceridir — hiçbir yerde satılmaz.
   */
  unlockedKata: FightUnlockedKata | null;
}

/** Kata N temizlendiğinde açılan düğüm (yoksa merdivenin tepesi). */
function nextLadderGate(currentIndex: number): FightUnlockedKata | null {
  const next = KATA_CATALOG.find(k => k.index === currentIndex + 1);
  if (!next) return null;
  return { id: next.id, index: next.index, title: next.title };
}

const BAND_ORDER: Readonly<Record<string, number>> = { D: 0, C: 1, B: 2, A: 3, S: 4 };

export async function finishFightArenaRun(
  userId: string,
  runId: string,
  rawTape: unknown,
  now: Date = new Date(),
): Promise<FightArenaFinishResult> {
  await requireEnabled(userId);

  const run = await prisma.fightArenaRun.findUnique({ where: { id: runId } });
  if (!run || run.userId !== userId) throw new HttpError(404, 'Run not found');

  const kata = kataById(run.kataId);
  if (!kata) throw new HttpError(500, 'Kata catalog drift');

  if (run.status === 'SCORED') {
    return {
      scored: false,
      alreadyScored: true,
      score: run.score,
      scorePercent: run.scorePercent,
      band: (run.band ?? 'D') as FightBand,
      perfects: run.perfects,
      hits: run.hits,
      misses: run.misses,
      rewardGold: run.rewardGold,
      rewardSlot: run.rewardSlot,
      rewardPercent: run.rewardSlot ? slotRewardPercent(run.rewardSlot) : 0,
      defeated: run.band === 'D',
      firstClear: false,
      newBest: false,
      bestScore: run.score,
      // Replay kapıyı YENİDEN açmaz — tören bir kez yapılır.
      unlockedKata: null,
    };
  }

  const tapeError = validateTape(rawTape, kata);
  if (tapeError) throw new HttpError(400, `Invalid tape: ${tapeError}`);
  const tape = rawTape as TapeInput[];

  const sim = simulateBout(kata, tape);
  const dayKey = toUtcMidnight(now);
  const dayKeyStr = dateKeyOf(dayKey);
  const defeated = sim.band === 'D';

  return prisma.$transaction(async tx => {
    // Günlük slot sayımı per-user serileşir — paralel finish'le slot
    // çiftlenmesi (iki bout'un aynı %100 slotunu alması) imkânsızlaşır.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fightarena:${userId}`}))`;

    // Çifte-finish yarışının serileştiği nokta: PENDING koşullu update.
    const claimed = await tx.fightArenaRun.updateMany({
      where: { id: runId, status: 'PENDING' },
      data: { status: 'SCORED' },
    });
    if (claimed.count === 0) {
      const already = await tx.fightArenaRun.findUnique({ where: { id: runId } });
      return {
        scored: false,
        alreadyScored: true,
        score: already?.score ?? 0,
        scorePercent: already?.scorePercent ?? 0,
        band: (already?.band ?? 'D') as FightBand,
        perfects: already?.perfects ?? 0,
        hits: already?.hits ?? 0,
        misses: already?.misses ?? 0,
        rewardGold: already?.rewardGold ?? 0,
        rewardSlot: already?.rewardSlot ?? null,
        rewardPercent: already?.rewardSlot ? slotRewardPercent(already.rewardSlot) : 0,
        defeated: already?.band === 'D',
        firstClear: false,
        newBest: false,
        bestScore: already?.score ?? 0,
        // Yarışı kaybeden finish de kapıyı ilan ETMEZ (çift tören yok).
        unlockedKata: null,
      };
    }

    // Slot yalnız temizlenen (D olmayan) bout'larda yakılır.
    let rewardSlot: number | null = null;
    let rewardPercent = 0;
    let rewardGold = 0;
    if (!defeated) {
      const usedSlots = await tx.fightArenaRun.count({
        where: {
          userId,
          dayKeyUtc: dayKey,
          status: 'SCORED',
          rewardSlot: { not: null },
          id: { not: runId },
        },
      });
      rewardSlot = usedSlots + 1;
      rewardPercent = slotRewardPercent(rewardSlot);
      rewardGold = Math.floor((BAND_REWARD_GOLD[sim.band] * rewardPercent) / 100);
    }

    let mutationId: string | null = null;
    if (rewardGold > 0) {
      const result = await applyMutationTx(tx, {
        userId,
        kind: 'MINIGAME_REWARD',
        source: 'GAMEPLAY',
        deltaGold: rewardGold,
        idempotencyKey: `fightarena:${userId}:${runId}`,
        refId: runId,
        description: `Fight Arena ${kata.id} band ${sim.band} (${dayKeyStr})`,
      });
      mutationId = result.mutationId;
      if (result.replayed) {
        logger.warn('fightarena.finish.replayed_anomaly', { userId, runId, mutationId });
      }
    }

    await tx.fightArenaRun.update({
      where: { id: runId },
      data: {
        dayKeyUtc: dayKey,
        tapeJson: tape as unknown as Prisma.InputJsonValue,
        score: sim.score,
        scorePercent: sim.scorePercent,
        band: sim.band,
        perfects: sim.perfects,
        hits: sim.hits,
        misses: sim.misses,
        rewardGold,
        rewardSlot,
        mutationId,
        finishedAt: now,
      },
    });

    const progress = await tx.fightKataProgress.findUnique({
      where: { userId_kataId: { userId, kataId: kata.id } },
    });
    const newBest = sim.score > (progress?.bestScore ?? 0);
    const firstClear = !defeated && !progress?.firstClearAt;
    // MERDİVEN YASASI — kapı, kilidin okuduğu ALANDAN türetilir (`clears`);
    // başka bir alandan türetilse ilan ile gerçek ayrışabilirdi.
    const ladderWasShut = (progress?.clears ?? 0) === 0;
    const unlockedKata = !defeated && ladderWasShut ? nextLadderGate(kata.index) : null;
    const bestBand =
      (BAND_ORDER[sim.band] ?? 0) > (BAND_ORDER[progress?.bestBand ?? 'D'] ?? 0)
        ? sim.band
        : progress?.bestBand ?? (defeated ? null : sim.band);

    await tx.fightKataProgress.upsert({
      where: { userId_kataId: { userId, kataId: kata.id } },
      create: {
        userId,
        kataId: kata.id,
        bestScore: sim.score,
        bestBand: defeated ? null : sim.band,
        bestTapeJson: newBest ? (tape as unknown as Prisma.InputJsonValue) : undefined,
        clears: defeated ? 0 : 1,
        firstClearAt: defeated ? null : now,
        playCount: 1,
      },
      update: {
        playCount: { increment: 1 },
        ...(defeated ? {} : { clears: { increment: 1 } }),
        ...(firstClear ? { firstClearAt: now } : {}),
        ...(newBest
          ? {
              bestScore: sim.score,
              bestTapeJson: tape as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(bestBand && bestBand !== progress?.bestBand ? { bestBand } : {}),
      },
    });

    logger.info('fightarena.scored', {
      userId,
      runId,
      kataId: kata.id,
      band: sim.band,
      score: sim.score,
      rewardGold,
      rewardSlot,
      unlockedKata: unlockedKata?.id ?? null,
    });

    return {
      scored: true,
      score: sim.score,
      scorePercent: sim.scorePercent,
      band: sim.band,
      perfects: sim.perfects,
      hits: sim.hits,
      misses: sim.misses,
      rewardGold,
      rewardSlot,
      rewardPercent,
      defeated,
      firstClear,
      newBest,
      bestScore: Math.max(sim.score, progress?.bestScore ?? 0),
      unlockedKata,
    };
  }).then(result => {
    // Quest tick — FIRE-AND-FORGET, tx dışı (oyun yoluna sıfır etki).
    if (result.scored && !result.defeated) {
      void tickQuest(userId, 'FIGHTARENA_BOUT', 1, now);
      void tickSeasonXp(userId, 'FIGHTARENA_BOUT', 1, now); // FAZ-3 HXP (no-op if off)
      void tickEventScore(userId, 'FIGHTARENA_BOUT', 1, now); // FAZ-4 tournament (no-op if off)
      void tickOrderContribution(userId, 'FIGHTARENA_BOUT', now); // Orders katkı (no-op if off)
    }
    return result;
  });
}
