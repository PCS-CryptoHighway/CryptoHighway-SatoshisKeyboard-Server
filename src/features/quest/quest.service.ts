/**
 * Quest Engine v1 — Dalga 11 (FAZ-2): günlük deterministik görevler.
 *
 * Kurallar:
 *  - QUESTS_ENABLED kapalıyken HERKESE available:false (dark-launch);
 *    tanımlar ayrıca active:false doğar — çifte karanlık.
 *  - Günün seti DETERMİNİSTİK ve HERKESE AYNI (dayNumber rotasyonu) —
 *    kişiye özel zorluk/baskı yok; takvim şeffaf.
 *  - Gün sınırı YALNIZ server UTC (toUtcMidnight) — tz-shopping imkânsız.
 *  - Ödül YALNIZ Gold + item; economy fasadı üzerinden idempotent
 *    (idempotencyKey `quest:<userId>:<code>:<dayKey>`).
 *  - tick FIRE-AND-FORGET: oyun yollarına sıfır etki — hata asla yukarı
 *    taşmaz (identity-mastery tick emsali).
 */

import { Prisma } from '@prisma/client';
import { assertLinkedAccount } from '../user/account-link.guard';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutationTx, EconomyItemGrant } from '../memoryCore/economy.service';
import { toUtcMidnight, DAY_MS } from '../../utils/time';

export type QuestMetric =
  | 'OMEGATSU_COMPLETE'
  | 'LFA_DROP'
  | 'TRADE_COMPLETE'
  | 'FIGHTARENA_BOUT'
  | 'REFORGE_TRIAL_USE';

const DAILY_SET_SIZE = 3;

const dateKeyOf = (dayKeyUtc: Date): string => dayKeyUtc.toISOString().slice(0, 10);

const rewardItems = (itemsJson: Prisma.JsonValue | null): EconomyItemGrant[] =>
  Array.isArray(itemsJson) ? (itemsJson as unknown as EconomyItemGrant[]) : [];

export interface QuestHomeEntry {
  code: string;
  title: string;
  line: string | null;
  metric: string;
  target: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  rewardGold: number;
  rewardItems: EconomyItemGrant[];
}

export interface QuestHomeResult {
  available: boolean;
  serverNow: string;
  dayKey?: string;
  quests?: QuestHomeEntry[];
}

/** Günün deterministik seti: aktif DAILY havuzu code-sıralı, dayNumber
 *  offset'iyle DAILY_SET_SIZE görev (havuz küçükse hepsi). */
async function todaysDefinitions(now: Date) {
  const pool = await prisma.questDefinition.findMany({
    where: { active: true, cadence: 'DAILY' },
    orderBy: { code: 'asc' },
  });
  if (pool.length <= DAILY_SET_SIZE) return pool;
  const dayNumber = Math.floor(toUtcMidnight(now).getTime() / DAY_MS);
  const offset = dayNumber % pool.length;
  return Array.from({ length: DAILY_SET_SIZE }, (_, i) => pool[(offset + i) % pool.length]);
}

/** Günün atamalarını garanti eder (idempotent — unique'e dayanır). */
async function ensureAssignments(userId: string, now: Date) {
  const defs = await todaysDefinitions(now);
  if (defs.length === 0) return { defs, dayKey: toUtcMidnight(now) };
  const dayKey = toUtcMidnight(now);
  await prisma.userQuestAssignment.createMany({
    data: defs.map(d => ({
      userId,
      questId: d.id,
      dayKeyUtc: dayKey,
      target: d.target,
    })),
    skipDuplicates: true,
  });
  return { defs, dayKey };
}

export async function getQuestHome(
  userId: string,
  now: Date = new Date(),
): Promise<QuestHomeResult> {
  const serverNow = now.toISOString();
  const flags = await evaluateFlagsForUser(userId);
  if (!flags.QUESTS_ENABLED?.enabled) return { available: false, serverNow };

  const { defs, dayKey } = await ensureAssignments(userId, now);
  if (defs.length === 0) return { available: false, serverNow };

  const assignments = await prisma.userQuestAssignment.findMany({
    where: { userId, dayKeyUtc: dayKey, questId: { in: defs.map(d => d.id) } },
  });
  const byQuest = new Map(assignments.map(a => [a.questId, a]));

  return {
    available: true,
    serverNow,
    dayKey: dateKeyOf(dayKey),
    quests: defs.map(d => {
      const a = byQuest.get(d.id);
      return {
        code: d.code,
        title: d.title,
        line: d.line,
        metric: d.metric,
        target: d.target,
        progress: Math.min(a?.progress ?? 0, d.target),
        completed: Boolean(a?.completedAt) || (a?.progress ?? 0) >= d.target,
        claimed: Boolean(a?.claimedAt),
        rewardGold: d.rewardGold,
        rewardItems: rewardItems(d.rewardItemsJson),
      };
    }),
  };
}

/**
 * Oyun olayı tick'i — FIRE-AND-FORGET. Oyun yoluna sıfır etki: hata
 * yutulur, yalnız loglanır. Atama yoksa (kullanıcı bugün hiç açmadıysa)
 * önce atamayı garanti eder — olay boşa gitmez.
 */
export async function tickQuest(
  userId: string,
  metric: QuestMetric,
  amount = 1,
  now: Date = new Date(),
): Promise<void> {
  try {
    const flags = await evaluateFlagsForUser(userId);
    if (!flags.QUESTS_ENABLED?.enabled) return;

    const { dayKey } = await ensureAssignments(userId, now);

    await prisma.userQuestAssignment.updateMany({
      where: {
        userId,
        dayKeyUtc: dayKey,
        claimedAt: null,
        quest: { metric, active: true },
      },
      data: { progress: { increment: amount } },
    });

    // Hedefi yeni aşanları tamamlandı işaretle (idempotent — null guard).
    await prisma.$executeRaw`
      UPDATE "UserQuestAssignment" SET "completedAt" = ${now}
      WHERE "userId" = ${userId}
        AND "dayKeyUtc" = ${dayKey}
        AND "completedAt" IS NULL
        AND "progress" >= "target"
    `;
  } catch (err) {
    logger.warn('quest.tick_failed', { userId, metric, err: String(err) });
  }
}

export interface QuestClaimResult {
  claimed: boolean;
  alreadyClaimed?: boolean;
  reward?: { gold: number; items: EconomyItemGrant[] };
}

export async function claimQuest(
  userId: string,
  questCode: string,
  now: Date = new Date(),
): Promise<QuestClaimResult> {
  const flags = await evaluateFlagsForUser(userId);
  if (!flags.QUESTS_ENABLED?.enabled) throw new HttpError(404, 'Quests not available');
  // MİSAFİR S2 — ÇEKEN ödül kapısı (bugün no-op).
  await assertLinkedAccount(userId);

  const def = await prisma.questDefinition.findUnique({ where: { code: questCode } });
  if (!def || !def.active) throw new HttpError(404, 'Quest not found');

  const dayKey = toUtcMidnight(now);
  const dayKeyStr = dateKeyOf(dayKey);

  return prisma.$transaction(async tx => {
    const assignment = await tx.userQuestAssignment.findUnique({
      where: {
        userId_questId_dayKeyUtc: { userId, questId: def.id, dayKeyUtc: dayKey },
      },
    });
    if (!assignment) throw new HttpError(400, 'Quest not assigned today');
    if (assignment.claimedAt) {
      return {
        claimed: false,
        alreadyClaimed: true,
        reward: { gold: def.rewardGold, items: rewardItems(def.rewardItemsJson) },
      };
    }
    if (assignment.progress < assignment.target) {
      throw new HttpError(400, 'Quest not completed yet');
    }

    // Çifte-claim yarışının serileştiği nokta: claimedAt-null koşullu update.
    const marked = await tx.userQuestAssignment.updateMany({
      where: { id: assignment.id, claimedAt: null },
      data: { claimedAt: now, completedAt: assignment.completedAt ?? now },
    });
    if (marked.count === 0) {
      return { claimed: false, alreadyClaimed: true };
    }

    const items = rewardItems(def.rewardItemsJson);
    const { mutationId, replayed } = await applyMutationTx(tx, {
      userId,
      kind: 'QUEST_REWARD',
      source: 'GAMEPLAY',
      deltaGold: def.rewardGold,
      items,
      idempotencyKey: `quest:${userId}:${def.code}:${dayKeyStr}`,
      refId: assignment.id,
      description: `Daily quest ${def.code} (${dayKeyStr})`,
    });
    if (replayed) {
      logger.warn('quest.claim.replayed_anomaly', { userId, quest: def.code, dayKeyStr, mutationId });
    }

    await tx.userQuestAssignment.update({
      where: { id: assignment.id },
      data: { mutationId },
    });

    logger.info('quest.claimed', { userId, quest: def.code, gold: def.rewardGold });
    return { claimed: true, reward: { gold: def.rewardGold, items } };
  });
}
