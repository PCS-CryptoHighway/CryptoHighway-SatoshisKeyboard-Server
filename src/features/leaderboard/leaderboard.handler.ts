import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import {
  LeaderboardJobPayload,
  MineriftLeaderboardJob,
  FightArenaLeaderboardJob,
  MergefallLeaderboardJob,
  MarketLeaderboardJob,
  LfaLeaderboardJob,
} from './leaderboard.queue';
import { getPeriodStartsForDate } from '../../utils/time';
import { yuksekSuIsaretiYaz } from '../user/user-record.service';
import redisClient from '../../core/config/redis';
import { LEADERBOARD_UPDATE_CHANNEL } from './leaderboard.channel';

/**
 * 🥇 ANINDA YAYIN — sıralama ölü bir tahta olamaz (2026-08-31).
 *
 * 🔴 The Reader, birebir: *"bir oyuncu bir skor elde ettiyse — realized PnL,
 * LFA skoru, günlük streak, ne yaparsa — leaderboards should **instantly**
 * record that, salise bile fazla. AUTHENTICITY is True power."*
 *
 * 🔬 VE ÖLÇÜM ONU DOĞRULADI, BENİ DÜZELTTİ. Önce *"her tap'te fanout olur,
 * 120Hz bütçesini yer"* diye geri çekilmiştim. **Yanlıştı:** LFA skoru
 * sıralamaya **her dokunuşta değil, KOŞU BİTİŞİNDE** yazılıyor
 * (`lfa.socket.ts` → *"LFA Boss Slain"*). Yayın seyrek ve ucuz.
 * Ve `feedback_lfa_locked` **mekaniği** dondurur (skorun nasıl hesaplandığını),
 * **görünürlüğü değil** — burada tek bir hesap satırına dokunulmuyor.
 *
 * ⚠ NEDEN BURASI: `handleLeaderboardJob` **beş tahtanın da TEK GEÇİDİ**
 * (MINERIFT · FIGHT_ARENA · MERGEFALL · MARKET · LFA). Yayını her çağıranın
 * yanına koymak beş kopya üretir ve biri bir gün unutulur
 * ([[feedback_muhur_kapsami_tiptir]]: kural GEÇTİĞİ yerde çivilenir).
 *
 * ⚠ YAYIN YAZIMDAN SONRA: sıra tersine çevrilirse istemci daha yazılmamış
 * bir sıralamayı çekmeye çalışır ve BAYAT veri görür — "anında" yanlış veri,
 * geç doğru veriden kötüdür.
 *
 * ⚠ FIRE-AND-FORGET: Redis düşerse SKOR GERİ ALINMAZ. Haber teslimin şartı
 * değil sonucudur (LFA ödül bildiriminin aynı kararı).
 */
async function yayinlaSiralamaDegisti(payload: LeaderboardJobPayload) {
  try {
    await redisClient.publish(
      LEADERBOARD_UPDATE_CHANNEL,
      JSON.stringify({
        payload: {
          kind: payload.kind,
          userId: payload.userId,
          scoredAt: new Date().toISOString(),
        },
      }),
    );
  } catch (e) {
    // Yayın düşse bile skor DURUYOR; yalnız iz bırakılır.
    logger.warn('[LeaderboardHandler] canlı yayın gitmedi (skor DURUYOR)', {
      kind: payload.kind,
      err: String(e).slice(0, 120),
    });
  }
}

export async function handleLeaderboardJob(payload: LeaderboardJobPayload) {
  switch (payload.kind) {
    case 'MINERIFT':
      await handleMineriftLeaderboard(payload);
      return yayinlaSiralamaDegisti(payload);
    case 'FIGHT_ARENA':
      await handleFightArenaLeaderboard(payload);
      return yayinlaSiralamaDegisti(payload);
    case 'MERGEFALL':
      await handleMergefallLeaderboard(payload);
      return yayinlaSiralamaDegisti(payload);
    case 'MARKET':
      await handleMarketLeaderboard(payload);
      return yayinlaSiralamaDegisti(payload);
    case 'LFA':
      await handleLfaLeaderboard(payload);
      return yayinlaSiralamaDegisti(payload);
    default: {
      const _exhaustive: never = payload;
      logger.warn('[LeaderboardHandler] unknown payload kind', payload);
    }
  }
}

/* ---------------- MINERIFT ---------------- */

async function handleMineriftLeaderboard(job: MineriftLeaderboardJob) {
  const scoredAt = new Date(job.scoredAt);
  const periods = getPeriodStartsForDate(scoredAt);

  logger.debug('[LeaderboardHandler] MINERIFT start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.mineriftLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      const playCountInc = 1;

      if (!existing) {
        await tx.mineriftLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            bestScoreMs: job.scoreMs,
            bestScoredAt: scoredAt,
            bestRankInRoom: job.rankInRoom,
            bestRoomId: job.roomId,
            playCount: playCountInc,
          },
        });
        return;
      }

      // Daha iyi mi? (daha düşük ms, sonra daha erken scoredAt, sonra daha düşük rankInRoom)
      const isBetter =
        job.scoreMs < existing.bestScoreMs ||
        (job.scoreMs === existing.bestScoreMs &&
          (scoredAt < existing.bestScoredAt ||
            (scoredAt.getTime() === existing.bestScoredAt.getTime() &&
              job.rankInRoom < existing.bestRankInRoom)));

      await tx.mineriftLeaderboard.update({
        where: { id: existing.id },
        data: isBetter
          ? {
              bestScoreMs: job.scoreMs,
              bestScoredAt: scoredAt,
              bestRankInRoom: job.rankInRoom,
              bestRoomId: job.roomId,
              playCount: existing.playCount + playCountInc,
            }
          : {
              playCount: existing.playCount + playCountInc,
            },
      });
    });
  }

  logger.debug('[LeaderboardHandler] MINERIFT done', { userId: job.userId });
}

/* ---------------- FIGHT ARENA ---------------- */

async function handleFightArenaLeaderboard(job: FightArenaLeaderboardJob) {
  const finishedAt = new Date(job.finishedAt);
  const periods = getPeriodStartsForDate(finishedAt);
  const winInc = job.didWin ? 1 : 0;
  const lossInc = job.didWin ? 0 : 1;

  logger.debug('[LeaderboardHandler] FIGHT_ARENA start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.fightArenaLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        const matches = 1;
        const wins = winInc;
        const losses = lossInc;
        const winRate = matches > 0 ? new Decimal((wins * 100) / matches) : new Decimal(0);

        await tx.fightArenaLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            wins,
            losses,
            matches,
            winRate,
            lastMatchAt: finishedAt,
          },
        });
        return;
      }

      const wins = existing.wins + winInc;
      const losses = existing.losses + lossInc;
      const matches = existing.matches + 1;
      const winRate = matches > 0 ? new Decimal((wins * 100) / matches) : new Decimal(0);

      await tx.fightArenaLeaderboard.update({
        where: { id: existing.id },
        data: {
          wins,
          losses,
          matches,
          winRate,
          lastMatchAt: finishedAt,
        },
      });
    });
  }

  logger.debug('[LeaderboardHandler] FIGHT_ARENA done', { userId: job.userId });
}

/* ---------------- MERGEFALL ---------------- */

async function handleMergefallLeaderboard(job: MergefallLeaderboardJob) {
  const finishedAt = new Date(job.finishedAt);
  const periods = getPeriodStartsForDate(finishedAt);

  logger.debug('[LeaderboardHandler] MERGEFALL start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.mergefallLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        await tx.mergefallLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
            bestRunId: job.runId,
            bestFinishedAt: finishedAt,
            playCount: 1,
          },
        });
        return;
      }

      const isBetter = job.score > existing.bestScore;

      await tx.mergefallLeaderboard.update({
        where: { id: existing.id },
        data: isBetter
          ? {
              bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
              bestRunId: job.runId,
              bestFinishedAt: finishedAt,
              playCount: existing.playCount + 1,
            }
          : {
              playCount: existing.playCount + 1,
            },
      });
    });
  }

  logger.debug('[LeaderboardHandler] MERGEFALL done', { userId: job.userId });
}

/* ---------------- MARKET ---------------- */

async function handleMarketLeaderboard(job: MarketLeaderboardJob) {
  const closedAt = new Date(job.closedAt);
  const periods = getPeriodStartsForDate(closedAt);
  const pnlPercent = new Decimal(job.pnlPercent);

  logger.debug('[LeaderboardHandler] MARKET start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.marketLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        await tx.marketLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            positionsCount: 1,
            sumPnlPercent: pnlPercent,
            avgPnlPercent: pnlPercent,
            lastPositionClosedAt: closedAt,
          },
        });
        return;
      }

      const positionsCount = existing.positionsCount + 1;
      const sumPnlPercent = existing.sumPnlPercent.plus(pnlPercent);
      const avgPnlPercent = sumPnlPercent.div(positionsCount);

      await tx.marketLeaderboard.update({
        where: { id: existing.id },
        data: {
          positionsCount,
          sumPnlPercent,
          avgPnlPercent,
          lastPositionClosedAt: closedAt,
        },
      });
    });
  }

  logger.debug('[LeaderboardHandler] MARKET done', { userId: job.userId });
}

/* ---------------- LFA ---------------- */

async function handleLfaLeaderboard(job: LfaLeaderboardJob) {
  const scoredAt = new Date(job.scoredAt);
  const periods = getPeriodStartsForDate(scoredAt);

  logger.debug('[LeaderboardHandler] LFA start', { job });

  for (const { periodType, periodStart } of periods) {
    await prisma.$transaction(async tx => {
      const existing = await tx.lfaLeaderboard.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: job.userId,
            periodType,
            periodStart,
          },
        },
      });

      if (!existing) {
        await tx.lfaLeaderboard.create({
          data: {
            userId: job.userId,
            periodType,
            periodStart,
            bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
            mr: job.mr,
            bestScoredAt: scoredAt,
            playCount: 1,
          },
        });
        return;
      }

      const isBetter =
        job.score > existing.bestScore ||
        (job.score === existing.bestScore && job.mr > (existing.mr ?? 0));

      await tx.lfaLeaderboard.update({
        where: { id: existing.id },
        data: isBetter
          ? {
              bestScore: Math.min(Math.max(0, job.score), 2147483647), // Int4 overflow guard (audit HIGH)
              mr: job.mr,
              bestScoredAt: scoredAt,
              playCount: existing.playCount + 1,
            }
          : {
              playCount: existing.playCount + 1,
            },
      });
    });
  }

  // ═══ 20.46 — TÜM-ZAMANLAR REKOR DEFTERİ ═══════════════════════════════
  // Dönem tahtaları (DAILY/WEEKLY/MONTHLY) dönem başında sıfırlanır; oyuncunun
  // TÜM-ZAMANLAR rekoru hiçbir yerde durmuyordu (yalnız telefonunda). Burası
  // doğal yer: bu iş YALNIZ bayraklanmamış koşuda kuyruğa girer, yani hileli
  // koşu rekor yazamaz. Yazım monotoniktir (GREATEST) — rekor DÜŞMEZ.
  // Düşerse tahtalar etkilenmez: bu defter ekonomi/sıralama üretmez.
  try {
    if (job.peakCombo) {
      await yuksekSuIsaretiYaz(job.userId, 'lfa.peakCombo', job.peakCombo, 'server');
    }
    if (job.score > 0) {
      await yuksekSuIsaretiYaz(job.userId, 'lfa.bestScore', String(Math.floor(job.score)), 'server');
    }
  } catch (e) {
    // Non-fatal ama SAYILIR: rekor yazımı düşerse tahta yine doğru kalır.
    logger.warn('lfa.rekor.yazilamadi', {
      userId: job.userId,
      sebep: e instanceof Error ? e.message : String(e),
    });
  }

  logger.debug('[LeaderboardHandler] LFA done', { userId: job.userId });
}
