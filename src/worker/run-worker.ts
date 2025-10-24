// src/workers/run-worker.ts
import { PositionWorker } from './position.worker';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { initRedis, publisher, subscriber } from '../core/config/redis';
import { OrderWorker } from './order.worker';
import { createPositionWithEvent } from '../features/leverage/position/position.service';

(async () => {
  logger.info('[WorkerRunner] bootstrap');
  await initRedis();

  const positionWorker = new PositionWorker({ prisma, logger, publisher, subscriber });
  const orderWorker = new OrderWorker({
    prisma,
    logger,
    publisher,
    subscriber,
    createPositionWithEvent,
  });

  await positionWorker.start();
  await orderWorker.start();
})();
