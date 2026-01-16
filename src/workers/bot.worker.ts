import { Worker, Job } from 'bullmq';
import { bullmqConnection } from '../core/config/bullmq';
import logger from '../core/config/logger';
import { BOT_QUEUE_NAME, BotJobData } from '../features/bot/bot.queue';
import { runAllBotTrades, executeBotTrade, getActiveBots } from '../features/bot/bot.service';

/**
 * Trading Bot Worker
 * Processes bot trading jobs from the queue
 */
export class TradingBotWorker {
  private worker: Worker | null = null;

  async start(): Promise<void> {
    logger.info('[TradingBotWorker] starting...');

    this.worker = new Worker<BotJobData>(
      BOT_QUEUE_NAME,
      async (job: Job<BotJobData>) => {
        return this.processJob(job);
      },
      {
        connection: bullmqConnection,
        concurrency: 1, // Process one job at a time
      },
    );

    this.worker.on('completed', job => {
      logger.debug('[TradingBotWorker] job completed', { jobId: job.id });
    });

    this.worker.on('failed', (job, error) => {
      logger.error('[TradingBotWorker] job failed', {
        jobId: job?.id,
        error: error.message,
      });
    });

    this.worker.on('error', err => {
      logger.error('[TradingBotWorker] worker error', { error: err });
    });

    logger.info('[TradingBotWorker] started');
  }

  async stop(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
      logger.info('[TradingBotWorker] stopped');
    }
  }

  private async processJob(job: Job<BotJobData>): Promise<void> {
    logger.info('[TradingBotWorker] processing job', { type: job.data.type });

    switch (job.data.type) {
      case 'RUN_ALL_BOTS':
        await runAllBotTrades();
        break;

      case 'RUN_SINGLE_BOT':
        if (job.data.botId) {
          const bots = await getActiveBots();
          const bot = bots.find(b => b.id === job.data.botId);
          if (bot) {
            await executeBotTrade(bot);
          }
        }
        break;

      default:
        logger.warn('[TradingBotWorker] unknown job type', { type: job.data.type });
    }
  }
}
