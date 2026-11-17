import { Queue } from 'bullmq';
import { bullmqConnection } from '../../core/config/bullmq';
import logger from '../../core/config/logger';
import { RewardEventPayload } from './reward.types';

export const REWARD_QUEUE_NAME = 'reward-event-queue';

/** Kuyruğun deneme ayarı — tek kaynak (yeniden deneme ufku buradan türer). */
export const REWARD_JOB_ATTEMPTS = 5;
export const REWARD_JOB_BACKOFF = { type: 'exponential', delay: 1000 } as const;

export const rewardQueue = new Queue<RewardEventPayload>(REWARD_QUEUE_NAME, {
  connection: bullmqConnection,
  defaultJobOptions: {
    attempts: REWARD_JOB_ATTEMPTS,
    backoff: REWARD_JOB_BACKOFF,
    removeOnComplete: true,
    removeOnFail: 1000,
  },
});

/**
 * X373 — bir ödül işinin ilk denemesinden son denemesine dek bekleyebileceği en
 * uzun süre + bir basamak pay (ms). BullMQ k. yeniden denemeden önce
 * `delay · 2^(k-1)` (exponential) ya da `delay` (fixed) bekler; k = 1 … n-1
 * beklemelerin toplamı, pay olarak n. basamak eklenir. 5 · 1000 ms → 31 000 ms.
 */
export const YENIDEN_DENEME_UFKU_MS = Array.from({ length: REWARD_JOB_ATTEMPTS }, (_, i) =>
  REWARD_JOB_BACKOFF.type === 'exponential' ? REWARD_JOB_BACKOFF.delay * 2 ** i : REWARD_JOB_BACKOFF.delay,
).reduce((a, b) => a + b, 0);

/**
 * X373 — USER_CREATED işinin sabit kimliği. Kampanya satırını açan iş bu;
 * öteki ödül olayları «satır henüz yok» dediğinde bu iş hâlâ kuyrukta mı diye
 * bakılır. BullMQ özel kimlikte `:` kabul etmez → kodlanır.
 */
export const userCreatedJobId = (userId: string) => `user-created-${encodeURIComponent(userId)}`;

export const sendRewardEvent = async (payload: RewardEventPayload) => {
  logger.info('reward.sendEvent', { payload });
  return payload.type === 'USER_CREATED'
    ? rewardQueue.add('reward-event', payload, { jobId: userCreatedJobId(payload.userId) })
    : rewardQueue.add('reward-event', payload);
};

/**
 * X373 — bu kullanıcının USER_CREATED işi hâlâ koşabilir mi (bekliyor · koşuyor
 * · yeniden deneme beklemesinde)? Tamamlanan iş kuyruktan silinir
 * (`removeOnComplete`), son denemesi düşen iş `failed`da kalır: ikisi de artık
 * satır açmaz.
 */
export const userCreatedIsiSuruyorMu = async (userId: string): Promise<boolean> => {
  const job = await rewardQueue.getJob(userCreatedJobId(userId));
  if (!job) return false;
  const state = await job.getState();
  return state !== 'completed' && state !== 'failed' && state !== 'unknown';
};
