/**
 * AnalyticsWorker — FAZ-0. Kuyruktaki event batch'lerini toplu insert eder.
 * Desen: MarketDeploymentWorker (class + BullMQ Worker + run-worker.ts start).
 */

import { Worker, Job } from 'bullmq';
import { redisOptions } from '../core/config/redis';
import logger from '../core/config/logger';
import prisma from '../core/config/db';
import {
  ANALYTICS_QUEUE_NAME,
  AnalyticsBatchJob,
} from '../features/analytics/analytics.queue';

export class AnalyticsWorker {
  private worker: Worker<AnalyticsBatchJob>;

  constructor() {
    this.worker = new Worker<AnalyticsBatchJob>(
      ANALYTICS_QUEUE_NAME,
      async (job: Job<AnalyticsBatchJob>) => {
        await this.processJob(job);
      },
      {
        connection: redisOptions,
        concurrency: 2,
      },
    );

    this.worker.on('failed', (job, err) => {
      logger.error('[AnalyticsWorker] job failed', {
        jobId: job?.id,
        err: err.message,
      });
    });
  }

  private async processJob(job: Job<AnalyticsBatchJob>): Promise<void> {
    const { events } = job.data;
    if (!events?.length) return;

    await prisma.analyticsEvent.createMany({
      data: events.map(e => ({
        userId: e.userId,
        name: e.name,
        props: (e.props ?? undefined) as never,
        sessionId: e.sessionId,
        installId: e.installId,
        platform: e.platform,
        appVersion: e.appVersion,
        createdAt: e.clientTs ? new Date(e.clientTs) : undefined,
      })),
    });

    logger.debug('[AnalyticsWorker] inserted', { count: events.length });
  }

  async start(): Promise<void> {
    logger.info('[AnalyticsWorker] started');
  }
}
