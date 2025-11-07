import { CampaignStatus } from '@prisma/client';

type Deps = {
  prisma: any;
  logger: any;
  executeCampaign: (id: string) => Promise<void>;
};

export class CampaignWorker {
  private prisma;
  private logger;
  private executeCampaign;

  private started = false;
  private pollInterval: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(deps: Deps) {
    this.prisma = deps.prisma;
    this.logger = deps.logger;
    this.executeCampaign = deps.executeCampaign;
  }

  public start() {
    if (this.started) return;
    this.started = true;
    this.logger.info('[CampaignWorker] starting...');

    this.pollInterval = setInterval(() => this.runScheduledCampaigns(), 30000);
    this.runScheduledCampaigns();

    process.once('SIGINT', () => this.stop());
    process.once('SIGTERM', () => this.stop());
  }

  public stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[CampaignWorker] stopping...');

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.logger.info('[CampaignWorker] stopped.');
  }

  private async runScheduledCampaigns() {
    if (this.isProcessing) {
      this.logger.warn('[CampaignWorker] skipping poll, previous run not finished.');
      return;
    }

    this.isProcessing = true;
    this.logger.debug('[CampaignWorker] polling for due campaigns...');

    let campaignsToRun: { id: string }[] = [];
    try {
      campaignsToRun = await this.prisma.notificationCampaign.findMany({
        where: {
          status: CampaignStatus.SCHEDULED,
          scheduledAt: { lte: new Date() },
        },
        select: { id: true },
        take: 100,
      });
    } catch (dbError) {
      this.logger.error('[CampaignWorker] failed to query campaigns', { error: dbError });
      this.isProcessing = false;
      return;
    }

    if (campaignsToRun.length === 0) {
      this.logger.debug('[CampaignWorker] no campaigns due.');
      this.isProcessing = false;
      return;
    }

    this.logger.info(`[CampaignWorker] found ${campaignsToRun.length} due campaigns. Executing...`);

    const promises = campaignsToRun.map(campaign =>
      this.executeCampaign(campaign.id).catch(err => {
        this.logger.warn(`[CampaignWorker] execution failed for ${campaign.id}`, {
          error: (err as Error).message,
        });
      }),
    );

    await Promise.allSettled(promises);

    this.logger.info(`[CampaignWorker] finished processing batch of ${campaignsToRun.length}.`);
    this.isProcessing = false;
  }
}
