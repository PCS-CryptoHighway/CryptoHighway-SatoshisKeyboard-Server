"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CampaignWorker = void 0;
class CampaignWorker {
    logger;
    executeCampaign;
    getDueCampaignsIds;
    started = false;
    pollInterval = null;
    isProcessing = false;
    constructor(deps) {
        this.logger = deps.logger;
        this.executeCampaign = deps.executeCampaign;
        this.getDueCampaignsIds = deps.getDueCampaignsIds;
    }
    async start() {
        if (this.started)
            return;
        this.started = true;
        this.logger.info('[CampaignWorker] starting...');
        this.pollInterval = setInterval(() => this.runScheduledCampaigns(), 60000);
        this.runScheduledCampaigns();
        process.once('SIGINT', () => this.stop());
        process.once('SIGTERM', () => this.stop());
    }
    stop() {
        if (!this.started)
            return;
        this.started = false;
        this.logger.info('[CampaignWorker] stopping...');
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        this.logger.info('[CampaignWorker] stopped.');
    }
    async runScheduledCampaigns() {
        if (this.isProcessing) {
            this.logger.warn('[CampaignWorker] skipping poll, previous run not finished.');
            return;
        }
        this.isProcessing = true;
        this.logger.debug('[CampaignWorker] polling for due campaigns...');
        let campaignsToRunIds = []; // Tipi string[] olarak güncellendi
        try {
            campaignsToRunIds = await this.getDueCampaignsIds();
        }
        catch (dbError) {
            this.logger.error('[CampaignWorker] failed to query campaigns', { error: dbError });
            this.isProcessing = false;
            return;
        }
        if (campaignsToRunIds.length === 0) {
            this.logger.debug('[CampaignWorker] no campaigns due.');
            this.isProcessing = false;
            return;
        }
        this.logger.info(`[CampaignWorker] found ${campaignsToRunIds.length} due campaigns. Executing...`);
        const promises = campaignsToRunIds.map(campaignId => this.executeCampaign(campaignId).catch(err => {
            this.logger.warn(`[CampaignWorker] execution failed for ${campaignId}`, {
                error: err.message,
            });
        }));
        await Promise.allSettled(promises);
        this.logger.info(`[CampaignWorker] finished processing batch of ${campaignsToRunIds.length}.`);
        this.isProcessing = false;
    }
}
exports.CampaignWorker = CampaignWorker;
//# sourceMappingURL=campaign.worker.js.map