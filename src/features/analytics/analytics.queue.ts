/**
 * Analytics ingest kuyruğu — FAZ-0. API process'i batch'i kuyruğa atar,
 * worker toplu insert eder (sıcak istek yolunda DB yazımı yok).
 */

import { Queue } from 'bullmq';
import { bullmqConnection } from '../../core/config/bullmq';

export const ANALYTICS_QUEUE_NAME = 'analytics_events';

export interface AnalyticsEventJob {
  userId: string | null;
  name: string;
  props?: Record<string, unknown>;
  sessionId?: string;
  /** N-17 — cihazda kalıcı kurulum kimliği (oran hesabı). */
  installId?: string;
  platform?: string;
  appVersion?: string;
  /** İstemci zaman damgası (ms epoch) — yoksa worker insert anını kullanır. */
  clientTs?: number;
}

export interface AnalyticsBatchJob {
  events: AnalyticsEventJob[];
}

export const analyticsQueue = new Queue<AnalyticsBatchJob>(ANALYTICS_QUEUE_NAME, {
  connection: bullmqConnection,
  defaultJobOptions: {
    removeOnComplete: 500,
    removeOnFail: 200,
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
  },
});
