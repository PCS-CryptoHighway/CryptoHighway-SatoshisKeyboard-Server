import { LFAService, formatHugeNumber } from './lfa.service';
import { LFActionPayloadSchema } from './lfa.types';
import { getLFAState } from './lfa.redis';
import { LFAWaterfallService } from './lfa.waterfall';
import { LFALeaderboardService } from './lfa.leaderboard';
import { resolveDrop } from './lfa.drop';
import { LFA_CONFIG } from './lfa.config';
import { leaderboardQueue } from '../leaderboard/leaderboard.queue';
import { recordActivity } from '../mission/mission.progress.service';
import redisClient from '../../core/config/redis';
import logger from '../../core/config/logger';

const PENDING_DROP_KEY = (userId: string) => `lfa:pending_drop:${userId}`;

/**
 * Per-userId serialization queue. Aynı user'ın tap'leri strict serial işlenir;
 * processBiologicalInput'taki WATCH/MULTI artık kendiyle yarışmaz → retry
 * stampede + sessiz drop kaybolur. Kuyruk boşalınca map'ten temizlenir.
 */
const userQueues = new Map<string, Promise<unknown>>();

/**
 * Per-user queue wrapper. WS'ten gelen her tap buradan geçer.
 */
export const handleLFAAction = async (
    userId: string,
    payload: any,
    sendToClient: (userId: string, message: object) => void
) => {
    const prev = userQueues.get(userId) ?? Promise.resolve();
    const next = prev
        .catch(() => {})
        .then(() => processLFAAction(userId, payload, sendToClient));
    userQueues.set(userId, next);
    try {
        await next;
    } finally {
        if (userQueues.get(userId) === next) {
            userQueues.delete(userId);
        }
    }
};

/**
 * Validates and processes real-time LFA biological inputs.
 * Invoked directly from the high-frequency WS loop (via per-user queue).
 */
const processLFAAction = async (
    userId: string,
    payload: any,
    sendToClient: (userId: string, message: object) => void
) => {
    try {
        // 1. Validate payload schema strictly
        const parsedAction = LFActionPayloadSchema.parse(payload);

        // Plan §60 PASS 21 — action type telemetry. Test'te 4 tap server'a ulaştı
        // ama hiçbiri "Onegetsu" telemetry log'unu tetiklemedi. UI overlay'in
        // tap'leri Normal action olarak yakaladığı hipotezini doğrulamak için
        // her action'ın type'ı log'lanır. Bug netleşince kaldırılır.
        logger.info('lfa.action.received', {
            userId,
            action: parsedAction.action,
            ts: parsedAction.timestamp,
        });

        // 2. Timestamp validation — reject stale/future actions (replay attack protection)
        const serverNow = Date.now();
        const clientTs = parsedAction.timestamp;
        if (Math.abs(serverNow - clientTs) > 30000) {
            logger.warn(`LFA timestamp rejected: ${userId} diff=${serverNow - clientTs}ms`);
            return;
        }

        // 3. Delegate to the LFA Core Service Modulator
        const response = await LFAService.handleAction(userId, parsedAction);
        
        if (!response) return;

        // 3. Handle action rejection (e.g. insufficient P1X for Onegetsu)
        if (response.actionRejected) {
            sendToClient(userId, {
                type: 'lfa:action_rejected',
                payload: {
                    reason: response.rejectionReason,
                }
            });
            return;
        }

        // 4. Flush the display state back to the user's socket
        sendToClient(userId, {
            type: 'lfa:state_update',
            payload: response
        });

        // Plan §60 PASS 30 — state_update push counter. Tap loss diagnostic:
        // action.received sayısı vs state.pushed sayısı eşit mi? Eşitse backend
        // her tap'i işleyip push ediyor (iOS-side problem). Eşit değilse backend
        // WATCH/MULTI exhaust veya queue timeout — state_update gönderilmemiş.
        // Bug netleşince log kaldırılır.
        logger.info('lfa.state.pushed', {
            userId,
            action: parsedAction.action,
            combo: response.rawCombo,
            score: response.rawScore,
            isOmegatsuActive: response.isOmegatsuActive,
        });

        // 5. If Omegatsu was triggered, schedule the Drop Waterfall result delivery
        if (response.isOmegatsuTriggered) {
            setTimeout(async () => {
                try {
                    const finalState = await getLFAState(userId);
                    if (!finalState) return;

                    // Drop tier sadece consumed_combo'ya göre hesaplanır.
                    // Streak'in etkisi: Omegatsu fazı sırasında combo çarpanı zaten
                    // streakDays ile çarpılmıştı (lfa.redis.ts), yani consumed_combo'ya
                    // streak amplification yansımış halde. Burada ek streak parametresi yok.
                    const dropTier = LFAWaterfallService.calculateDrop(
                        finalState.consumed_combo ?? "0",
                    );

                    logger.info(`🔥 LFA Boss Slain for ${userId}! \nPeak APS: ${finalState.peak_aps} \nBiological Score: ${finalState.score} \nDROP ROLLED: ${dropTier}`);

                    // Biyolojik doğrulama: APS>35 veya sürekli flatline tespitiyle anti-cheat
                    // flagladıysa (lfa.redis.ts), sıralamaya skor eklenmez + streak ilerlemez.
                    // Drop ve gameplay sonucu devam eder — oyuncu ödülünü alır,
                    // sadece ranking/streak kesilir.
                    const isFlagged = await redisClient.sIsMember('lfa:flagged_users', userId);

                    // Streak/chain outcome — recordActivity sonrası set edilir, flagged kullanıcılar için undefined kalır.
                    let recordActivityOutcome: {
                        currentStreak: number;
                        currentChainCount: number;
                        dailyP1xReward: string;
                        isFirstChainOfDay: boolean;
                    } | undefined;

                    if (isFlagged) {
                        logger.warn('lfa.leaderboard.skipped.nonBiological', {
                            userId,
                            score: finalState.score,
                            peakAps: finalState.peak_aps,
                        });
                    } else {
                        // Push biological performance to the Redis Leaderboard
                        await LFALeaderboardService.updateRank(userId, finalState.score, finalState.peak_aps);

                        // Also push to PostgreSQL leaderboard via BullMQ queue (iOS reads from here)
                        const scoreNum = parseInt(finalState.score, 10) || 0;
                        const mrNum = parseFloat(finalState.peak_aps) || 0;
                        await leaderboardQueue.add('lfa-score', {
                            kind: 'LFA' as const,
                            userId,
                            score: scoreNum,
                            mr: mrNum,
                            scoredAt: new Date().toISOString(),
                        });

                        // Streak tetikleyicisi: günde en az 1 kez biyolojik LFA leaderboard katkısı
                        // = 1 streak. recordActivity idempotent (aynı gün tekrar çağırılırsa noop),
                        // ardışık gün +1, atlanan günde 1'e reset.
                        // İlk chain'de günlük P1X bonusu da grant eder (streak × 1000).
                        // peakAps geçilir → effort metric (bestPeakAps) güncellenir.
                        try {
                            const peakApsValue = parseFloat(finalState.peak_aps ?? "0") || 0;
                            const activityResult = await recordActivity(userId, 'EXECUTE', peakApsValue);
                            recordActivityOutcome = {
                                currentStreak: activityResult.progress.currentStreak,
                                currentChainCount: activityResult.progress.currentChainCount,
                                dailyP1xReward: activityResult.dailyP1xReward,
                                isFirstChainOfDay: activityResult.isFirstChainOfDay,
                            };
                        } catch (err) {
                            logger.error('streak.recordActivity.failed', { userId, err });
                        }
                    }

                    // Resolve the drop tier into an actual item and grant it
                    const dropResult = await resolveDrop(userId, dropTier);

                    const omegatsuPayload = {
                        score: finalState.score,
                        displayScore: formatHugeNumber(finalState.score),
                        peakAPS: finalState.peak_aps,
                        dropTier,
                        drop: dropResult,
                        // Streak/chain context (flagged user'lar için undefined kalır)
                        currentStreak: recordActivityOutcome?.currentStreak,
                        currentChainCount: recordActivityOutcome?.currentChainCount,
                        dailyP1xReward: recordActivityOutcome?.dailyP1xReward ?? '0',
                        isFirstChainOfDay: recordActivityOutcome?.isFirstChainOfDay ?? false,
                    };

                    // Store pending drop in Redis before sending (survives disconnects)
                    await redisClient.set(
                        PENDING_DROP_KEY(userId),
                        JSON.stringify(omegatsuPayload),
                        { EX: 300 } // 5 minute TTL
                    );

                    // Deliver the result to the client
                    sendToClient(userId, {
                        type: 'lfa:omegatsu_result',
                        payload: omegatsuPayload,
                    });

                    // Drop delivered successfully — remove pending key
                    await redisClient.del(PENDING_DROP_KEY(userId));
                } catch (err) {
                    logger.error(`Omegatsu Drop Waterfall calculation failed for ${userId}`, err);
                }
            }, LFA_CONFIG.OMEGATSU_PHASE_MS);
        }
    } catch (error: any) {
        // Malformed clicks or rapid race aborts drop payload safely
        logger.warn(`LFA Action Dropped / Invalid payload for user ${userId}: ${error.message}`);
    }
}

/**
 * Check for pending Omegatsu drops on reconnect and re-deliver them.
 * Called from wssOnline.ts pushCurrentLFAState.
 */
export const resendPendingDrop = async (
    userId: string,
    sendToClient: (userId: string, message: object) => void
) => {
    try {
        const pending = await redisClient.get(PENDING_DROP_KEY(userId));
        if (!pending) return;

        const payload = JSON.parse(pending);
        sendToClient(userId, {
            type: 'lfa:omegatsu_result',
            payload,
        });

        // Successfully re-delivered — remove pending key
        await redisClient.del(PENDING_DROP_KEY(userId));
        logger.info(`[LFA] Resent pending Omegatsu drop to ${userId} on reconnect`);
    } catch (err) {
        logger.error(`[LFA] Failed to resend pending drop for ${userId}`, err);
    }
};

