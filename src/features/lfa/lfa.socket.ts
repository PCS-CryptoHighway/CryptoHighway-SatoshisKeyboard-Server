import { LFAService, formatHugeNumber } from './lfa.service';
import { LFActionPayloadSchema } from './lfa.types';
import { getLFAState } from './lfa.redis';
import { LFAWaterfallService } from './lfa.waterfall';
import { LFALeaderboardService } from './lfa.leaderboard';
import { LFA_CONFIG } from './lfa.config';
import logger from '../../core/config/logger';

/**
 * Validates and processes real-time LFA biological inputs
 * Invoked directly from the high-frequency WS loop
 */
export const handleLFAAction = async (
    userId: string, 
    payload: any, 
    sendToClient: (userId: string, message: object) => void
) => {
    try {
        // 1. Validate payload schema strictly
        const parsedAction = LFActionPayloadSchema.parse(payload);
        
        // 2. Delegate to the naked LFA Core Service Modulator
        const response = await LFAService.handleAction(userId, parsedAction);
        
        // 3. Immediately flush the display string back to the user's specific socket connection
        if (response) {
            sendToClient(userId, {
                type: 'lfa:state_update',
                payload: response
            });

            // 4. If Omegatsu was triggered, schedule the Drop Waterfall result delivery
            if (response.isOmegatsuTriggered) {
                setTimeout(async () => {
                    try {
                        const finalState = await getLFAState(userId);
                        if (!finalState) return;

                        const dropTier = LFAWaterfallService.calculateDrop(finalState.consumed_combo ?? "0");

                        logger.info(`🔥 LFA Boss Slain for ${userId}! \nPeak APS: ${finalState.peak_aps} \nBiological Score: ${finalState.score} \nDROP ROLLED: ${dropTier}`);

                        // Push biological purity performance to the Leaderboard
                        await LFALeaderboardService.updateRank(userId, finalState.score, finalState.peak_aps);

                        // Deliver the result to the client
                        sendToClient(userId, {
                            type: 'lfa:omegatsu_result',
                            payload: {
                                score: finalState.score,
                                displayScore: formatHugeNumber(finalState.score),
                                peakAPS: finalState.peak_aps,
                                dropTier,
                                drop: null // TODO: resolve actual item from inventory when drop system is wired
                            }
                        });
                    } catch (err) {
                        logger.error(`Omegatsu Drop Waterfall calculation failed for ${userId}`, err);
                    }
                }, LFA_CONFIG.OMEGATSU_PHASE_MS);
            }
        }
    } catch (error: any) {
        // Malformed clicks or rapid race aborts drop payload safely
        logger.warn(`LFA Action Dropped / Invalid payload for user ${userId}: ${error.message}`);
    }
}
