type Deps = {
  logger: any;
  processPushBatch: () => Promise<number>;
};

const IDLE_POLL_INTERVAL_MS = 5000;
const BUSY_POLL_INTERVAL_MS = 100;

export class PushWorker {
  private logger;
  private processPushBatch;
  private started = false;
  private pollTimeout: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(deps: Deps) {
    this.logger = deps.logger;
    this.processPushBatch = deps.processPushBatch;
  }

  public async start() {
    if (this.started) return;
    this.started = true;
    this.logger.info('[PushWorker] starting...');
    this.runPollLoop();

    process.once('SIGINT', () => this.stop());
    process.once('SIGTERM', () => this.stop());
  }

  public stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[PushWorker] stopping...');
    if (this.pollTimeout) {
      clearTimeout(this.pollTimeout);
      this.pollTimeout = null;
    }
  }

  private async runPollLoop() {
    if (!this.started) return;

    if (this.isProcessing) {
      this.logger.warn('[PushWorker] skipping poll, previous run not finished.');
      this.pollTimeout = setTimeout(() => this.runPollLoop(), IDLE_POLL_INTERVAL_MS);
      return;
    }

    let processedCount = 0;
    try {
      this.isProcessing = true;
      processedCount = await this.processPushBatch();
    } catch (error) {
      this.logger.error('[PushWorker] Unhandled error in poll loop', { error });
      processedCount = 0;
    } finally {
      this.isProcessing = false;
    }

    if (this.started) {
      const delay = processedCount > 0 ? BUSY_POLL_INTERVAL_MS : IDLE_POLL_INTERVAL_MS;
      if (processedCount > 0) {
        this.logger.debug(`[PushWorker] Queue busy, re-polling in ${delay}ms`);
      }
      this.pollTimeout = setTimeout(() => this.runPollLoop(), delay);
    }
  }
}
