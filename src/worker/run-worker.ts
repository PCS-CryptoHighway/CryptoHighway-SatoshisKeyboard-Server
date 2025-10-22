import { startPriceWorker } from './position.worker';
import { initRedis } from '../core/config/redis';
import logger from '../core/config/logger';

const run = async () => {
  logger.info('[WorkerRunner] Starting Price Worker process...');
  await initRedis();
  startPriceWorker().catch(err => {
    logger.error('[WorkerRunner] Worker process failed critically', err);
    process.exit(1);
  });
};

run();
