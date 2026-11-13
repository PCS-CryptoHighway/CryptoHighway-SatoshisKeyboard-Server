/**
 * AnalyticsWorker — FAZ-0. Kuyruktaki event batch'lerini toplu insert eder.
 * Desen: MarketDeploymentWorker (class + BullMQ Worker + run-worker.ts start).
 */

import { Worker, Job } from 'bullmq';
import { Prisma } from '@prisma/client';
import { bullmqUrlConnection } from '../core/config/bullmq';
import logger from '../core/config/logger';
import prisma from '../core/config/db';
import {
  ANALYTICS_QUEUE_NAME,
  AnalyticsBatchJob,
} from '../features/analytics/analytics.queue';

/**
 * `props` → Prisma `Json` DÖNÜŞÜMÜ (2026-08-22 · PK-guvenlik-05)
 *
 * KUSUR NEYDİ: burada `props: (e.props ?? undefined) as never` yazıyordu.
 * `as` DENETLEMEZ, SUSTURUR — derleyiciye "bu her şeydir" demenin kısa yolu.
 * Kuyruktaki tip `Record<string, unknown>`; yani worker, içeriği hakkında
 * HİÇBİR ŞEY bilmediği bir değeri doğrudan `createMany`ye veriyordu ve tip
 * hatası çıkmıyordu çünkü iddia hatayı bastırıyordu.
 *
 * ÇÖZÜM İDDİA DEĞİL DÖNÜŞÜM: değerler tek tek okunur, kapalı ilkel kümeye
 * (string · sayı · boolean) uyanlar yeni bir düz nesneye KOPYALANIR. Uymayan
 * çift SESSİZCE DÜŞÜRÜLÜR — `AnalyticsManager`ın kendi props kapısıyla aynı
 * doktrin: kapı TEMİZLEMEZ, kabul eder ya da reddeder.
 *
 * Bu ikinci kapı bir tekrar değildir: route şeması bu deploy'da sıkılaştı ama
 * kuyrukta ESKİ şemayla doğrulanmış (iç içe nesne taşıyabilen) job'lar
 * bekliyor olabilir. Onlar da bu dönüşümden geçer.
 */
function toPropsJson(
  props: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  if (!props) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

export class AnalyticsWorker {
  private worker: Worker<AnalyticsBatchJob>;

  constructor() {
    this.worker = new Worker<AnalyticsBatchJob>(
      ANALYTICS_QUEUE_NAME,
      async (job: Job<AnalyticsBatchJob>) => {
        await this.processJob(job);
      },
      {
        connection: bullmqUrlConnection,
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
        props: toPropsJson(e.props),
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

  /** X207: ortak kapanış — yeni iş almaz, etkin işi bitirir (BullMQ `close()`). */
  async stop(): Promise<void> {
    await this.worker.close();
  }
}
